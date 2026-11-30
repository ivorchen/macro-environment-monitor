import { describe, expect, it, vi } from "vitest";

import type { DailyInsightStore } from "./cache";
import {
  isMarketNewsFresh,
  loadMarketNews,
  MARKET_NEWS_ACTIVE_CACHE_KEY,
  MARKET_NEWS_LATEST_CACHE_KEY,
  MARKET_NEWS_TTL_SECONDS,
  marketNewsExpiresAt,
  MarketNewsError,
  type MarketNewsFeed,
} from "./market-news";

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

const feed: MarketNewsFeed = {
  generatedAt: "2026-09-04T13:00:00.000Z",
  model: "gemini-2.5-flash",
  items: [
    {
      id: "abc",
      source: "Reuters",
      headline: "Markets rise",
      summary: "Stocks advanced.",
      publishedAt: "2026-09-04T12:00:00.000Z",
      url: "https://example.com/story",
      category: "AI",
      translations: {
        "zh-CN": { headline: "市场上涨", summary: "股市走高。", category: "人工智能" },
        "zh-TW": { headline: "市場上漲", summary: "股市走高。", category: "人工智慧" },
      },
      originatingReports: [{ id: "one", name: "Daily brief" }],
    },
  ],
};

describe("market-news loader", () => {
  it("loads and validates a fresh Redis feed without regenerating", async () => {
    const now = new Date("2026-09-04T16:00:00.000Z");
    const { store } = createStore({ [MARKET_NEWS_ACTIVE_CACHE_KEY]: feed });
    const generate = vi.fn(async () => feed);

    const result = await loadMarketNews({ store, now, generate });

    expect(generate).not.toHaveBeenCalled();
    expect(result.feed.items[0].headline).toBe("Markets rise");
    expect(result.feed.items[0].translations["zh-TW"].headline).toBe("市場上漲");
    expect(result.cache).toEqual({
      backend: "redis",
      status: "hit",
      expiresAt: marketNewsExpiresAt(feed.generatedAt),
    });
  });

  it("regenerates once the cached feed is at least 6 hours old and stores active + latest keys", async () => {
    const expiredNow = new Date("2026-09-04T19:00:00.000Z");
    const freshFeed: MarketNewsFeed = {
      ...feed,
      generatedAt: expiredNow.toISOString(),
    };
    const { store, values, ttls } = createStore({ [MARKET_NEWS_ACTIVE_CACHE_KEY]: feed });
    const generate = vi.fn(async () => freshFeed);

    expect(isMarketNewsFresh(feed, expiredNow)).toBe(false);

    const result = await loadMarketNews({ store, now: expiredNow, generate });

    expect(generate).toHaveBeenCalledTimes(1);
    expect(result.cache).toEqual({
      backend: "redis",
      status: "generated",
      expiresAt: marketNewsExpiresAt(freshFeed.generatedAt),
    });
    expect(values.get(MARKET_NEWS_ACTIVE_CACHE_KEY)).toEqual(freshFeed);
    expect(ttls.get(MARKET_NEWS_ACTIVE_CACHE_KEY)).toBe(MARKET_NEWS_TTL_SECONDS);
    expect(values.get(MARKET_NEWS_LATEST_CACHE_KEY)).toEqual(freshFeed);
  });

  it("falls back to the stale feed when regeneration fails", async () => {
    const expiredNow = new Date("2026-09-04T21:00:00.000Z");
    const { store } = createStore({ [MARKET_NEWS_LATEST_CACHE_KEY]: feed });
    const generate = vi.fn(async () => {
      throw new MarketNewsError("Gemini unavailable", "generation-failed");
    });

    const result = await loadMarketNews({ store, now: expiredNow, generate });

    expect(result.feed).toEqual(feed);
    expect(result.cache).toEqual({ backend: "redis", status: "stale" });
  });

  it("reports unavailable configuration and content", async () => {
    await expect(loadMarketNews({})).rejects.toMatchObject({ code: "configuration-required" });
    await expect(
      loadMarketNews({ store: createStore().store }),
    ).rejects.toBeInstanceOf(MarketNewsError);
  });
});
