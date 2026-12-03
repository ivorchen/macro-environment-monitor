import { createServer } from "node:http";
import { once } from "node:events";
import { describe, expect, it, vi } from "vitest";

import { createFreshnessMonitor, needsRetry, pollMacroData, retryDelayMs } from "./refresh-macro-data.mjs";

const indicators = "/api/indicators";
const nfci = "/api/financial-conditions/nfci";
const path = indicators;
const reading = (status) => ({ id: "daily", status, observationDate: "2026-11-27" });
const poll = (status) => [{ path, readings: [reading(status)] }];

describe("macro refresh worker", () => {
  it("runs both normal app routes, observes an outage and sees newly published data", async () => {
    let failed = true;
    const server = createServer((req, res) => {
      if (req.url === indicators && failed) return res.writeHead(503).end();
      res.setHeader("Content-Type", "application/json");
      if (req.url === indicators) {
        return res.end(JSON.stringify({ readings: [{
          id: "daily",
          observationDate: "2026-12-02",
          freshness: "fresh",
        }] }));
      }
      if (req.url === nfci) {
        return res.end(JSON.stringify({
          seriesId: "NFCI",
          observationDate: "2026-11-27",
          freshness: "fresh",
        }));
      }
      res.writeHead(404).end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const base = "http://127.0.0.1:" + server.address().port;
      const first = await pollMacroData(base);
      expect(first).toMatchObject([
        { path: indicators, error: "http-503" },
        { path: nfci, readings: [{ id: "NFCI", status: "fresh" }] },
      ]);
      const monitor = createFreshnessMonitor();
      expect(monitor(first)).toEqual([]);
      expect(needsRetry(first)).toBe(true);
      expect(monitor(await pollMacroData(base))).toMatchObject([
        { path: indicators, status: "endpoint-failed", event: "macro_refresh_alert" },
      ]);
      failed = false;
      const recovered = await pollMacroData(base);
      expect(recovered[0].readings[0].observationDate).toBe("2026-12-02");
      expect(monitor(recovered)).toMatchObject([
        { path: indicators, event: "macro_refresh_recovered" },
      ]);
      expect(needsRetry(recovered)).toBe(false);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("warns once per persistent issue and never mistakes a failed read for recovery", () => {
    const monitor = createFreshnessMonitor();
    expect(monitor(poll("overdue"))).toEqual([]);
    expect(monitor(poll("overdue"))).toMatchObject([{ status: "overdue", id: "daily", event: "macro_refresh_alert" }]);
    expect(monitor(poll("overdue"))).toEqual([]);
    expect(monitor([{ path, error: "http-503" }])).toEqual([]);
    expect(monitor(poll("fresh"))).toMatchObject([{ id: "daily", event: "macro_refresh_recovered" }]);
    expect(monitor(poll("fresh"))).toEqual([]);
  });

  it("backs off repeated failures and returns to the normal interval after recovery", () => {
    expect([0, 1, 2, 3, 4, 5, 100].map((n) => retryDelayMs(n) / 60_000))
      .toEqual([15, 1, 15, 30, 60, 120, 120]);
  });

  it("distinguishes cadence, configuration and retryable failures", async () => {
    const fetcher = vi.fn(async (url) => Response.json(url.pathname === indicators
      ? { readings: [
          { id: "monthly", freshness: "fresh", observationDate: "2026-10-01" },
          { id: "daily", freshness: "stale", observationDate: "2026-11-20" },
          { id: "fred", freshness: "unavailable", errorCode: "configuration-required" },
        ] }
      : { seriesId: "NFCI", freshness: "stale", lastKnown: true }));
    const [registry, history] = await pollMacroData("http://app:3000", { fetcher });
    expect(registry.readings.map(({ status }) => status)).toEqual(["fresh", "overdue", "configuration-required"]);
    expect(history.readings[0].status).toBe("last-known");
    expect(needsRetry([registry])).toBe(false);
    expect(needsRetry([history])).toBe(true);
  });
});
