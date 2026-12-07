import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const download = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("../lib/data/options-scan-drive", () => ({ downloadOptionsScanFromDrive: download }));

import { GET } from "../app/api/options-scan/route";
import { runWithWorkerStorage } from "../lib/data/platform-storage";
import { refreshOptionsScanFromDrive } from "./options-scan-refresh";
import { RequestGate } from "./request-gate";

const scheduledAt = Date.parse("2026-12-07T13:45:00Z");
const report = {
  version: 1,
  reportDate: "2026-12-07",
  sessionDate: "2026-12-07",
  generatedAt: "2026-12-07T13:32:00Z",
  kind: "premarket",
  macro: null,
  summary: "Sourced watchlist fixture.",
  calls: [],
  puts: [],
  horizons: { oneMonth: { calls: [], puts: [] }, oneYear: { calls: [], puts: [] } },
  sources: [{ label: "Example", url: "https://example.com/market" }],
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(scheduledAt);
  download.mockReset().mockResolvedValue(report);
});
afterEach(() => vi.useRealTimers());

it("starts at 8:45 Toronto time in winter and summer", async () => {
  await expect(refreshOptionsScanFromDrive({}, Date.parse("2026-12-07T13:30:00Z"))).resolves.toBe("outside-window");
  await expect(refreshOptionsScanFromDrive({}, scheduledAt)).resolves.toBe("disabled");
  await expect(refreshOptionsScanFromDrive({}, Date.parse("2026-07-08T12:45:00Z"))).resolves.toBe("disabled");
});

it("skips missing configuration and rejects a partial configuration before downloading", async () => {
  await expect(refreshOptionsScanFromDrive({}, scheduledAt)).resolves.toBe("disabled");
  await expect(refreshOptionsScanFromDrive({ OPTIONS_SCAN_DRIVE_FILE_ID: "example" }, scheduledAt)).rejects.toThrow("service account");
  expect(download).not.toHaveBeenCalled();
});

it("publishes today's Drive report through the real Worker store and preserves it on retries and bad inputs", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const gate = new RequestGate({ storage: { sql: {
      exec(query, ...bindings) {
        const rows = db.prepare(query).all(...bindings as SQLInputValue[]);
        return { toArray: () => rows };
      },
    } } });
    const env = {
      OPTIONS_SCAN_DRIVE_FILE_ID: "example",
      OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON: "fixture",
      REQUEST_GATE: {
        idFromName: (name: string) => name,
        get: () => ({
          fetch: (input: RequestInfo | URL, init?: RequestInit) => gate.fetch(new Request(input, init)),
        }),
      },
    };

    await runWithWorkerStorage(env, async () => {
      const lateTick = Date.parse("2026-12-07T15:00:00Z");
      expect(await refreshOptionsScanFromDrive(env, lateTick)).toBe("created");
      download.mockClear();
      expect(await refreshOptionsScanFromDrive(env, lateTick)).toBe("already-current");
      expect(download).not.toHaveBeenCalled();
      expect(await refreshOptionsScanFromDrive(env, scheduledAt)).toBe("unchanged");
      download.mockResolvedValueOnce({ ...report, generatedAt: "2026-12-07T13:31:00Z" });
      expect(await refreshOptionsScanFromDrive(env, scheduledAt)).toBe("conflict");
      download.mockResolvedValueOnce({ ...report, reportDate: "2026-12-06", generatedAt: "2026-12-06T13:32:00Z", kind: "next-session" });
      expect(await refreshOptionsScanFromDrive(env, scheduledAt)).toBe("waiting-for-today");
      download.mockResolvedValueOnce({ ...report, sources: [] });
      await expect(refreshOptionsScanFromDrive(env, scheduledAt)).rejects.toThrow("sources");
      expect(await (await GET()).json()).toMatchObject({
        source: "published",
        stale: false,
        publicationAvailable: true,
        report: { generatedAt: "2026-12-07T13:32:00.000Z", horizons: report.horizons },
      });
    });
  } finally {
    db.close();
  }
});
