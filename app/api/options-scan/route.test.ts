import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({ value: null as { generatedAt: string } | null }));

vi.mock("../../../lib/data/options-scan-store", () => ({
  OPTIONS_SCAN_RETENTION_SECONDS: 691_200,
  createOptionsScanStore: () => ({
    get: vi.fn(async () => storage.value),
    publish: vi.fn(async (report: { generatedAt: string }) => {
      if (JSON.stringify(storage.value) === JSON.stringify(report)) return "unchanged";
      if (storage.value && storage.value.generatedAt >= report.generatedAt) return "conflict";
      storage.value = report;
      return "created";
    }),
  }),
}));

import { GET, POST } from "./route";

const report = {
  version: 1,
  reportDate: "2026-12-07",
  sessionDate: "2026-12-07",
  generatedAt: "2026-12-07T13:30:00Z",
  kind: "premarket",
  macro: null,
  summary: "No candidates met the criteria.",
  calls: [],
  puts: [],
  sources: [{ label: "Example source", url: "https://example.com/market" }],
};

function post(value: unknown, token = "test-token") {
  return POST(new Request("https://example.com/api/options-scan", {
    method: "POST",
    body: JSON.stringify(value),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  }));
}

describe("Options Scan publication", () => {
  beforeEach(() => {
    storage.value = null;
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T13:40:00Z"));
    vi.stubEnv("OPTIONS_SCAN_PUBLISH_TOKEN", "test-token");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("publishes an empty-but-complete scan, then accepts an identical retry", async () => {
    expect(await (await GET()).json()).toMatchObject({ source: "unavailable", stale: false, report: null });
    expect((await post(report)).status).toBe(201);
    expect(await (await GET()).json()).toMatchObject({
      source: "published", stale: false, publicationAvailable: true, report: { calls: [], puts: [] },
    });
    expect((await post(report)).status).toBe(200);
    vi.setSystemTime(new Date("2026-12-08T13:40:00Z"));
    expect(await (await GET()).json()).toMatchObject({ source: "published", stale: true });
  });

  it("keeps the latest report when a write is unauthorized, invalid, or older", async () => {
    expect((await post(report, "bad-token")).status).toBe(401);
    expect((await post({ ...report, generatedAt: null })).status).toBe(400);
    expect((await post(report)).status).toBe(201);
    expect((await post({ ...report, generatedAt: "2026-12-07T13:20:00Z" })).status).toBe(409);
    expect(await (await GET()).json()).toMatchObject({
      source: "published", report: { generatedAt: "2026-12-07T13:30:00.000Z" },
    });
  });
});
