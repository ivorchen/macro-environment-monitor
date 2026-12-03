import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IndicatorDataCache } from "../lib/data/cache";
import type { IndicatorReading } from "../lib/data/types";
import { loadIndicatorReadings } from "../lib/data/load-readings";
import { loadNfciYtd } from "../lib/data/nfci";
import { refreshMacroData, REFRESH_KEY } from "./macro-refresh";

vi.mock("../lib/data/load-readings", () => ({ loadIndicatorReadings: vi.fn() }));
vi.mock("../lib/data/nfci", () => ({ loadNfciYtd: vi.fn() }));

const start = Date.parse("2026-12-02T14:00:00Z");
const tickMs = 15 * 60_000;
const observationDate = "2026-12-01";
const core = (freshness: IndicatorReading["freshness"]) => ({
  id: "rates-10y", observationDate, freshness,
}) as IndicatorReading;

function fixture() {
  const data = new Map<string, unknown>();
  const cache: IndicatorDataCache = {
    backend: "kv",
    async get<T>(key: string) { return (data.get(key) ?? null) as T | null; },
    async set<T>(key: string, value: T) { data.set(key, structuredClone(value)); },
  };
  const log = vi.fn();
  const run = (tick: number) => refreshMacroData({
    cache, log, scheduledAt: start + tick * tickMs,
    keys: { FRED_API_KEY: "test-key", BEA_API_KEY: "test-bea" },
  });
  return { cache, log, run };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(loadNfciYtd).mockResolvedValue({
    observationDate, freshness: "fresh",
  } as Awaited<ReturnType<typeof loadNfciYtd>>);
});

describe("Cloudflare macro refresh", () => {
  it("passes bindings into the same loaders and remembers overdue incidents across cron ticks", async () => {
    vi.mocked(loadIndicatorReadings).mockResolvedValue({ readings: [core("stale")] } as Awaited<ReturnType<typeof loadIndicatorReadings>>);
    const { cache, log, run } = fixture();
    await run(0);
    expect(loadIndicatorReadings).toHaveBeenCalledWith(expect.objectContaining({
      cache, fredApiKey: "test-key", beaApiKey: "test-bea", now: new Date(start),
    }));
    expect(log).not.toHaveBeenCalled();
    expect(await cache.get(REFRESH_KEY)).not.toBeNull();
    await run(1);
    await run(1);
    await run(2);
    expect(loadIndicatorReadings).toHaveBeenCalledTimes(3);
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      event: "macro_refresh_alert", id: "rates-10y", status: "overdue",
    }));
    vi.mocked(loadIndicatorReadings).mockResolvedValue({ readings: [core("fresh")] } as Awaited<ReturnType<typeof loadIndicatorReadings>>);
    await run(3);
    expect(log).toHaveBeenLastCalledWith(expect.objectContaining({
      event: "macro_refresh_recovered", id: "rates-10y",
    }));
  });

  it("backs off a failed endpoint without interrupting the healthy endpoint", async () => {
    vi.mocked(loadIndicatorReadings).mockRejectedValue(new Error("private error details"));
    const { log, run } = fixture();
    for (const tick of [0, 1, 2, 3, 4, 5]) await run(tick);
    expect(loadIndicatorReadings).toHaveBeenCalledTimes(4);
    expect(loadNfciYtd).toHaveBeenCalledTimes(6);
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      event: "macro_refresh_alert", path: "/api/indicators", error: "loader-failed",
    }));
    expect(JSON.stringify(log.mock.calls)).not.toContain("private error details");
  });
});
