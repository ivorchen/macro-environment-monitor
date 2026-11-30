import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  loadMarketNews,
  MarketNewsError,
} from "../../../lib/data/market-news";

const createGate = vi.fn();

vi.mock("@/lib/data/redis-cache", () => ({
  createRedisDailyInsightStore: vi.fn(() => undefined),
  createRedisDailyRequestGate: (...args: unknown[]) => createGate(...args),
}));
vi.mock("@/lib/data/gemini-insight", () => ({
  DEFAULT_GEMINI_MODEL: "gemini-2.5-flash",
}));
vi.mock("@/lib/data/gemini-news", () => ({
  generateMarketNewsWithGemini: vi.fn(),
}));
vi.mock("@/lib/data/market-news", () => ({
  loadMarketNews,
  MarketNewsError,
}));

describe("market-news route quota", () => {
  beforeEach(() => {
    vi.resetModules();
    createGate.mockReset();
    vi.stubEnv("GEMINI_API_KEY", "test-key");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("fails closed with 503 when Redis quota gate is unavailable", async () => {
    createGate.mockReturnValue(undefined);
    const { GET } = await import("./route");

    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "configuration-required" });
  });

  it("enforces the shared gemini-news daily quota gate", async () => {
    const gate = vi.fn().mockResolvedValue({ allowed: false, used: 21, limit: 20 });
    createGate.mockReturnValue(gate);
    const { GET } = await import("./route");

    const response = await GET();
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ code: "rate-limited" });
    expect(createGate).toHaveBeenCalledWith("gemini-news", 20);
    expect(gate).toHaveBeenCalledTimes(1);
  });
});
