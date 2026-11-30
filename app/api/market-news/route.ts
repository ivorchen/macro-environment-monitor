import { NextResponse } from "next/server";

import type { DailyInsightStore, RequestGate } from "@/lib/data/cache";
import { DEFAULT_GEMINI_MODEL } from "@/lib/data/gemini-insight";
import { generateMarketNewsWithGemini } from "@/lib/data/gemini-news";
import {
  loadMarketNews,
  MarketNewsError,
  type MarketNewsFeed,
} from "@/lib/data/market-news";
import {
  createRedisDailyInsightStore,
  createRedisDailyRequestGate,
} from "@/lib/data/redis-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const globalForNews = globalThis as typeof globalThis & {
  __macroNewsMemoryStore?: Map<string, { value: unknown; expiresAt: number }>;
  __macroGeminiNewsInFlight?: Map<string, Promise<MarketNewsFeed>>;
};

function createFallbackMemoryStore(): DailyInsightStore {
  if (!globalForNews.__macroNewsMemoryStore) {
    globalForNews.__macroNewsMemoryStore = new Map();
  }
  const map = globalForNews.__macroNewsMemoryStore;
  return {
    backend: "none" as unknown as "redis",
    async get<T>(key: string) {
      const entry = map.get(key);
      if (!entry) return null;
      if (Date.now() >= entry.expiresAt) {
        map.delete(key);
        return null;
      }
      return entry.value as T;
    },
    async set<T>(key: string, value: T, ttlSeconds: number) {
      map.set(key, {
        value,
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
    },
  };
}

function getGeminiConfig() {
  const apiKey =
    process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || "";
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return { apiKey, model };
}

function createGeminiNewsGenerator(
  now: Date,
  apiKey: string,
  model: string,
  gate?: RequestGate,
) {
  return async () => {
    const inFlightKey = `active:${model}`;
    if (!globalForNews.__macroGeminiNewsInFlight) {
      globalForNews.__macroGeminiNewsInFlight = new Map();
    }
    const existing = globalForNews.__macroGeminiNewsInFlight.get(inFlightKey);
    if (existing) return existing;

    const job = (async () => {
      if (gate) {
        const budget = await gate();
        if (!budget.allowed) {
          throw new MarketNewsError(
            `Daily Gemini market-news quota reached (${budget.limit}/day). Try again tomorrow.`,
            "rate-limited",
          );
        }
      }

      return generateMarketNewsWithGemini({
        apiKey,
        model,
        now,
      });
    })();

    globalForNews.__macroGeminiNewsInFlight.set(inFlightKey, job);
    try {
      return await job;
    } finally {
      globalForNews.__macroGeminiNewsInFlight.delete(inFlightKey);
    }
  };
}

export async function GET() {
  const now = new Date();
  const { apiKey, model } = getGeminiConfig();
  const redisStore = createRedisDailyInsightStore();
  const store = redisStore ?? (apiKey ? createFallbackMemoryStore() : undefined);
  const gate = createRedisDailyRequestGate("gemini-news", 20);

  try {
    const payload = await loadMarketNews({
      store,
      now,
      generate: apiKey ? createGeminiNewsGenerator(now, apiKey, model, gate) : undefined,
    });
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "private, no-store",
        "X-Market-News-Cache": payload.cache.status,
      },
    });
  } catch (error) {
    const known = error instanceof MarketNewsError ? error : null;
    const status =
      known?.code === "configuration-required"
        ? 503
        : known?.code === "rate-limited"
          ? 429
          : known?.code === "feed-unavailable"
            ? 404
            : known?.code === "generation-failed"
              ? 502
              : 500;
    return NextResponse.json(
      {
        error: known?.message ?? "The market-news feed could not be loaded.",
        code: known?.code ?? "invalid-feed",
      },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
