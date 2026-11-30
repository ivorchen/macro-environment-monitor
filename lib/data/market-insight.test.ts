import { describe, expect, it, vi } from "vitest";

import type { DailyInsightStore } from "./cache";
import {
  isMarketInsightFresh,
  loadDailyMarketInsight,
  MARKET_INSIGHT_ACTIVE_CACHE_KEY,
  MARKET_INSIGHT_LATEST_CACHE_KEY,
  MARKET_INSIGHT_TTL_SECONDS,
  marketInsightCacheKey,
  marketInsightExpiresAt,
  MarketInsightError,
  type DailyMarketInsight,
} from "./market-insight";

function createStore(initial: Record<string, unknown> = {}) {
  const values = new Map(Object.entries(initial));
  const ttls = new Map<string, number>();
  const store: DailyInsightStore = {
    backend: "redis",
    async get<T>(key: string) {
      return (values.get(key) as T | undefined) ?? null;
    },
    async set<T>(key: string, value: T, ttlSeconds: number) {
      values.set(key, value);
      ttls.set(key, ttlSeconds);
    },
  };
  return { store, values, ttls };
}

const report: DailyMarketInsight = {
  reportDate: "2026-08-20",
  generatedAt: "2026-08-20T11:30:00.000Z",
  model: "codex-scheduled-task",
  brief: "Credit remains calm, but real yields keep the macro signal from becoming fully supportive.",
  detailed: {
    headline: "Cross-asset signals remain mixed",
    overview: "The latest available readings show constructive credit and restrictive real yields.",
    keySignals: ["Credit is calm.", "Real yields are restrictive.", "Breadth is mixed."],
    risks: ["Releases can be revised.", "Volatility could break higher."],
    watchNext: ["Watch the next credit close.", "Compare breadth with SPX."],
  },
};

const geminiReport: DailyMarketInsight = {
  ...report,
  reportDate: "2026-08-21",
  generatedAt: "2026-08-21T14:00:00.000Z",
  model: "gemini-2.5-flash",
};

describe("published daily market insight", () => {
  it("loads a fresh report from the active Redis key without invoking generate", async () => {
    const now = new Date("2026-08-20T15:00:00.000Z");
    const { store } = createStore({ [MARKET_INSIGHT_ACTIVE_CACHE_KEY]: report });
    const generate = vi.fn(async () => geminiReport);

    const result = await loadDailyMarketInsight({
      store,
      now,
      throwOnGenerateError: true,
      generate,
    });

    expect(generate).not.toHaveBeenCalled();
    expect(result).toEqual({
      insight: report,
      cache: {
        backend: "redis",
        status: "hit",
        expiresAt: marketInsightExpiresAt(report.generatedAt),
      },
    });
  });

  it("backfills the active Redis key when a fresh report exists only under the daily key", async () => {
    const now = new Date("2026-08-20T15:00:00.000Z");
    const { store, values, ttls } = createStore({ [marketInsightCacheKey(now)]: report });

    const result = await loadDailyMarketInsight({ store, now });

    expect(result).toEqual({
      insight: report,
      cache: {
        backend: "redis",
        status: "hit",
        expiresAt: marketInsightExpiresAt(report.generatedAt),
      },
    });
    expect(values.get(MARKET_INSIGHT_ACTIVE_CACHE_KEY)).toEqual(report);
    expect(ttls.get(MARKET_INSIGHT_ACTIVE_CACHE_KEY)).toBe(9000);
  });

  it("uses the New York calendar date for the daily key", () => {
    expect(marketInsightCacheKey(new Date("2026-08-20T03:30:00.000Z"))).toBe(
      "ai-market-insight:v1:2026-08-19",
    );
  });

  it("falls back to the latest published report before today's task runs", async () => {
    const { store } = createStore({ [MARKET_INSIGHT_LATEST_CACHE_KEY]: report });

    const result = await loadDailyMarketInsight({
      store,
      now: new Date("2026-08-21T12:00:00.000Z"),
    });

    expect(result.insight).toEqual(report);
    expect(result.cache.status).toBe("previous-day");
  });

  it("returns an actionable error when no report has been published", async () => {
    const { store } = createStore();

    await expect(loadDailyMarketInsight({ store }))
      .rejects.toMatchObject({ code: "report-unavailable" });
  });

  it("generates via callback on cache miss and stores active, daily, and latest keys for 6 hours", async () => {
    const now = new Date("2026-08-21T14:00:00.000Z");
    const { store, values, ttls } = createStore();
    const generate = vi.fn(async () => geminiReport);

    const result = await loadDailyMarketInsight({
      store,
      now,
      generate,
      geminiConfigured: true,
    });

    expect(generate).toHaveBeenCalledTimes(1);
    expect(result.cache).toEqual({
      backend: "redis",
      status: "generated",
      expiresAt: marketInsightExpiresAt(geminiReport.generatedAt),
    });
    expect(result.provider).toEqual({ geminiConfigured: true, model: "gemini-2.5-flash" });
    expect(values.get(MARKET_INSIGHT_ACTIVE_CACHE_KEY)).toEqual(geminiReport);
    expect(ttls.get(MARKET_INSIGHT_ACTIVE_CACHE_KEY)).toBe(MARKET_INSIGHT_TTL_SECONDS);
    expect(values.get(marketInsightCacheKey(now))).toEqual(geminiReport);
    expect(ttls.get(marketInsightCacheKey(now))).toBe(MARKET_INSIGHT_TTL_SECONDS);
    expect(values.get(MARKET_INSIGHT_LATEST_CACHE_KEY)).toEqual(geminiReport);
  });

  it("returns the cached insight across repeated calls and New York midnight while under 6 hours", async () => {
    const firstNow = new Date("2026-08-21T02:00:00.000Z");
    const freshInsight: DailyMarketInsight = {
      ...geminiReport,
      reportDate: "2026-08-20",
      generatedAt: firstNow.toISOString(),
    };
    const { store } = createStore({ [MARKET_INSIGHT_ACTIVE_CACHE_KEY]: freshInsight });
    const generate = vi.fn(async () => geminiReport);

    const fiveHoursLater = new Date("2026-08-21T07:00:00.000Z");
    expect(isMarketInsightFresh(freshInsight, fiveHoursLater)).toBe(true);

    const firstHit = await loadDailyMarketInsight({
      store,
      now: fiveHoursLater,
      throwOnGenerateError: true,
      generate,
      geminiConfigured: true,
    });
    const secondHit = await loadDailyMarketInsight({
      store,
      now: fiveHoursLater,
      throwOnGenerateError: true,
      generate,
      geminiConfigured: true,
    });

    expect(generate).not.toHaveBeenCalled();
    expect(firstHit.insight).toEqual(freshInsight);
    expect(firstHit.cache.status).toBe("hit");
    expect(secondHit.insight).toEqual(freshInsight);
    expect(secondHit.cache.status).toBe("hit");
  });

  it("regenerates once the cached insight is at least 6 hours old", async () => {
    const expiredNow = new Date("2026-08-21T20:00:00.000Z");
    const refreshedReport: DailyMarketInsight = {
      ...geminiReport,
      generatedAt: expiredNow.toISOString(),
    };
    const { store, values } = createStore({ [MARKET_INSIGHT_ACTIVE_CACHE_KEY]: geminiReport });
    const generate = vi.fn(async () => refreshedReport);

    const result = await loadDailyMarketInsight({
      store,
      now: expiredNow,
      throwOnGenerateError: true,
      generate,
      geminiConfigured: true,
    });

    expect(generate).toHaveBeenCalledTimes(1);
    expect(result.insight).toEqual(refreshedReport);
    expect(result.cache.status).toBe("generated");
    expect(values.get(MARKET_INSIGHT_ACTIVE_CACHE_KEY)).toEqual(refreshedReport);
  });

  it("rethrows generation errors on expired cache when throwOnGenerateError is true", async () => {
    const now = new Date("2026-08-21T20:00:00.000Z");
    const { store } = createStore({ [MARKET_INSIGHT_ACTIVE_CACHE_KEY]: geminiReport });
    const generate = vi.fn(async () => {
      throw new MarketInsightError("Gemini unavailable", "generation-failed");
    });

    await expect(
      loadDailyMarketInsight({
        store,
        now,
        throwOnGenerateError: true,
        generate,
        geminiConfigured: true,
      }),
    ).rejects.toMatchObject({ code: "generation-failed" });
  });

  it("falls back to previous-day report when auto-generation fails on GET", async () => {
    const now = new Date("2026-08-21T20:00:00.000Z");
    const { store } = createStore({ [MARKET_INSIGHT_LATEST_CACHE_KEY]: report });
    const generate = vi.fn(async () => {
      throw new MarketInsightError("Gemini unavailable", "generation-failed");
    });

    const result = await loadDailyMarketInsight({
      store,
      now,
      generate,
      geminiConfigured: true,
    });

    expect(result.insight).toEqual(report);
    expect(result.cache.status).toBe("previous-day");
  });
});
