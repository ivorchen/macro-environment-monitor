import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const gate = vi.fn();

vi.mock("@/lib/data/redis-cache", () => ({
  createRedisDailyInsightStore: vi.fn(() => undefined),
  createRedisDailyRequestGate: vi.fn(() => gate),
  createRedisIndicatorCache: vi.fn(() => undefined),
}));
vi.mock("@/lib/data/market-insight", () => ({
  MarketInsightError: class MarketInsightError extends Error {
    code: string;
    constructor(message: string, code: string) {
      super(message);
      this.code = code;
    }
  },
  loadDailyMarketInsight: vi.fn(async ({ generate }: { generate?: () => Promise<unknown> }) => {
    await generate?.();
    return {
      insight: {},
      cache: { backend: "none", status: "generated" },
    };
  }),
  reportDateInNewYork: vi.fn(() => "2026-11-29"),
}));
vi.mock("@/lib/data/load-readings", () => ({ loadIndicatorReadings: vi.fn() }));
vi.mock("@/lib/data/nfci", () => ({ loadNfciYtd: vi.fn() }));
vi.mock("@/lib/risk-score", () => ({ calculateRiskScore: vi.fn() }));
vi.mock("@/lib/data/gemini-insight", () => ({
  DEFAULT_GEMINI_MODEL: "gemini-2.5-flash",
  generateMarketInsightWithGemini: vi.fn(),
}));

describe("market-insight route quota", () => {
  beforeEach(() => {
    vi.resetModules();
    gate.mockReset();
    vi.stubEnv("GEMINI_API_KEY", "test-key");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("applies the shared Gemini gate to GET generation", async () => {
    gate.mockResolvedValue({ allowed: false, used: 21, limit: 20 });
    const { GET, POST } = await import("./route");

    const getResponse = await GET();
    expect(getResponse.status).toBe(429);
    expect(gate).toHaveBeenCalledTimes(1);


    const postResponse = await POST();
    expect(postResponse.status).toBe(429);
    const { createRedisDailyRequestGate } = await import("@/lib/data/redis-cache");
    expect(vi.mocked(createRedisDailyRequestGate).mock.calls).toEqual([["gemini-insight", 20], ["gemini-insight", 20]]);
    expect(gate).toHaveBeenCalledTimes(2);
  });
});
