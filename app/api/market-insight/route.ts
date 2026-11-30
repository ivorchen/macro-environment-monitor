import { NextResponse } from "next/server";

import type { DailyInsightStore, RequestGate } from "@/lib/data/cache";
import {
  DEFAULT_GEMINI_MODEL,
  generateMarketInsightWithGemini,
} from "@/lib/data/gemini-insight";
import { loadIndicatorReadings } from "@/lib/data/load-readings";
import {
  loadDailyMarketInsight,
  MarketInsightError,
  reportDateInNewYork,
  type DailyMarketInsight,
} from "@/lib/data/market-insight";
import { loadNfciYtd } from "@/lib/data/nfci";
import {
  createRedisDailyInsightStore,
  createRedisDailyRequestGate,
  createRedisIndicatorCache,
} from "@/lib/data/redis-cache";
import { calculateRiskScore } from "@/lib/risk-score";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const globalForInsight = globalThis as typeof globalThis & {
  __macroInsightMemoryStore?: Map<string, { value: unknown; expiresAt: number }>;
  __macroGeminiInFlight?: Map<string, Promise<DailyMarketInsight>>;
};

function createFallbackMemoryStore(): DailyInsightStore {
  if (!globalForInsight.__macroInsightMemoryStore) {
    globalForInsight.__macroInsightMemoryStore = new Map();
  }
  const map = globalForInsight.__macroInsightMemoryStore;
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

function createGeminiGenerator(
  now: Date,
  apiKey: string,
  model: string,
  gate?: RequestGate,
) {
  return async () => {
    const reportDate = reportDateInNewYork(now);
    const inFlightKey = `active:${model}`;
    if (!globalForInsight.__macroGeminiInFlight) {
      globalForInsight.__macroGeminiInFlight = new Map();
    }
    const existing = globalForInsight.__macroGeminiInFlight.get(inFlightKey);
    if (existing) return existing;

    const job = (async () => {
      if (gate) {
        const budget = await gate();
        if (!budget.allowed) {
          throw new MarketInsightError(
            `Daily Gemini insight quota reached (${budget.limit}/day). Try again tomorrow.`,
            "rate-limited",
          );
        }
      }

      const indicatorCache = createRedisIndicatorCache();
      const [indicators, nfci] = await Promise.all([
        loadIndicatorReadings({
          fredApiKey: process.env.FRED_API_KEY,
          blsApiKey: process.env.BLS_API_KEY,
          beaApiKey: process.env.BEA_API_KEY,
          censusApiKey: process.env.CENSUS_API_KEY,
          cache: indicatorCache,
          now,
        }),
        loadNfciYtd({ fredApiKey: process.env.FRED_API_KEY, cache: indicatorCache, now }),
      ]);
      const riskScore = calculateRiskScore({
        readings: indicators.readings,
        nfci,
        generatedAt: now.toISOString(),
      });

      return generateMarketInsightWithGemini({
        apiKey,
        model,
        context: {
          reportDate,
          generatedAt: now.toISOString(),
          riskScore,
          readings: indicators.readings,
          nfci,
        },
      });
    })();

    globalForInsight.__macroGeminiInFlight.set(inFlightKey, job);
    try {
      return await job;
    } finally {
      globalForInsight.__macroGeminiInFlight.delete(inFlightKey);
    }
  };
}

function errorResponse(error: unknown) {
  const knownError = error instanceof MarketInsightError ? error : null;
  const status =
    knownError?.code === "configuration-required"
      ? 503
      : knownError?.code === "rate-limited"
        ? 429
        : knownError?.code === "report-unavailable"
          ? 404
          : knownError?.code === "generation-failed"
            ? 502
            : 500;
  return NextResponse.json(
    {
      error: knownError?.message ?? "The daily market insight could not be loaded.",
      code: knownError?.code ?? "invalid-report",
    },
    {
      status,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}

export async function GET() {
  const now = new Date();
  const { apiKey, model } = getGeminiConfig();
  const redisStore = createRedisDailyInsightStore();
  const store = redisStore ?? (apiKey ? createFallbackMemoryStore() : undefined);

  try {
    const payload = await loadDailyMarketInsight({
      store,
      now,
      generate: apiKey ? createGeminiGenerator(now, apiKey, model) : undefined,
      geminiConfigured: Boolean(apiKey),
    });

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "private, no-store",
        "X-AI-Insight-Cache": payload.cache.status,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST() {
  const now = new Date();
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) {
    return errorResponse(
      new MarketInsightError(
        "GEMINI_API_KEY is not configured in .env.local.",
        "configuration-required",
      ),
    );
  }

  const gate = createRedisDailyRequestGate("gemini-insight", 20);
  const store = createRedisDailyInsightStore() ?? createFallbackMemoryStore();

  try {
    const payload = await loadDailyMarketInsight({
      store,
      now,
      throwOnGenerateError: true,
      generate: createGeminiGenerator(now, apiKey, model, gate),
      geminiConfigured: true,
    });

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "private, no-store",
        "X-AI-Insight-Cache": payload.cache.status,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
