import type { DailyInsightStore } from "./cache";

export type MarketInsightContent = {
  brief: string;
  detailed: {
    headline: string;
    overview: string;
    keySignals: string[];
    risks: string[];
    watchNext: string[];
  };
};

export type DailyMarketInsight = MarketInsightContent & {
  reportDate: string;
  generatedAt: string;
  model: string;
  translations?: Partial<Record<"zh-CN" | "zh-TW", MarketInsightContent>>;
};

export type DailyMarketInsightResponse = {
  insight: DailyMarketInsight;
  cache: {
    backend: "redis" | "none";
    status: "hit" | "previous-day" | "generated";
    expiresAt?: string;
  };
  provider?: {
    geminiConfigured: boolean;
    model?: string;
  };
};

export class MarketInsightError extends Error {
  constructor(
    message: string,
    readonly code:
      | "configuration-required"
      | "report-unavailable"
      | "invalid-report"
      | "generation-failed"
      | "rate-limited",
  ) {
    super(message);
    this.name = "MarketInsightError";
  }
}

export function reportDateInNewYork(now: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function marketInsightCacheKey(now: Date) {
  return `ai-market-insight:v1:${reportDateInNewYork(now)}`;
}

export const MARKET_INSIGHT_ACTIVE_CACHE_KEY = "ai-market-insight:v1:active";
export const MARKET_INSIGHT_LATEST_CACHE_KEY = "ai-market-insight:v1:latest";
export const MARKET_INSIGHT_TTL_SECONDS = 6 * 60 * 60;
export const MARKET_INSIGHT_TTL_MS = MARKET_INSIGHT_TTL_SECONDS * 1000;

const LATEST_TTL_SECONDS = 8 * 24 * 60 * 60;

export function marketInsightExpiresAt(generatedAt: string): string {
  return new Date(Date.parse(generatedAt) + MARKET_INSIGHT_TTL_MS).toISOString();
}

export function isMarketInsightFresh(
  insight: Pick<DailyMarketInsight, "generatedAt">,
  now: Date,
): boolean {
  return Date.parse(insight.generatedAt) + MARKET_INSIGHT_TTL_MS > now.getTime();
}

function requireText(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new MarketInsightError(`The published report has an invalid ${field}.`, "invalid-report");
  }
  return value.trim();
}

function requireTextList(value: unknown, field: string, minimum: number) {
  if (!Array.isArray(value) || value.length < minimum) {
    throw new MarketInsightError(`The published report has an invalid ${field}.`, "invalid-report");
  }
  return value.map((item, index) => requireText(item, `${field}[${index}]`));
}

function validateContent(value: unknown, field = ""): MarketInsightContent {
  if (!value || typeof value !== "object") {
    throw new MarketInsightError(`The published report has invalid ${field || "content"}.`, "invalid-report");
  }
  const content = value as Record<string, unknown>;
  if (!content.detailed || typeof content.detailed !== "object") {
    throw new MarketInsightError(`The published report has no ${field ? `${field} ` : ""}detailed analysis.`, "invalid-report");
  }
  const detailed = content.detailed as Record<string, unknown>;
  const prefix = field ? `${field}.` : "";
  return {
    brief: requireText(content.brief, `${prefix}brief`),
    detailed: {
      headline: requireText(detailed.headline, `${prefix}detailed.headline`),
      overview: requireText(detailed.overview, `${prefix}detailed.overview`),
      keySignals: requireTextList(detailed.keySignals, `${prefix}detailed.keySignals`, 3),
      risks: requireTextList(detailed.risks, `${prefix}detailed.risks`, 2),
      watchNext: requireTextList(detailed.watchNext, `${prefix}detailed.watchNext`, 2),
    },
  };
}

export function validatePublishedInsight(value: unknown): DailyMarketInsight {
  if (!value || typeof value !== "object") {
    throw new MarketInsightError("The published report is not an object.", "invalid-report");
  }
  const report = value as Record<string, unknown>;
  const content = validateContent(report);
  const reportDate = requireText(report.reportDate, "reportDate");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)) {
    throw new MarketInsightError("The published report has an invalid reportDate.", "invalid-report");
  }
  const generatedAt = requireText(report.generatedAt, "generatedAt");
  if (Number.isNaN(Date.parse(generatedAt))) {
    throw new MarketInsightError("The published report has an invalid generatedAt.", "invalid-report");
  }

  return {
    reportDate,
    generatedAt,
    model: requireText(report.model, "model"),
    ...content,
    translations: report.translations && typeof report.translations === "object"
      ? Object.fromEntries(Object.entries(report.translations as Record<string, unknown>)
        .filter(([locale]) => locale === "zh-CN" || locale === "zh-TW")
        .map(([locale, localized]) => [locale, validateContent(localized, `translations.${locale}`)]))
      : undefined,
  };
}

export async function loadDailyMarketInsight(options: {
  store?: DailyInsightStore;
  now?: Date;
  throwOnGenerateError?: boolean;
  generate?: () => Promise<DailyMarketInsight>;
  geminiConfigured?: boolean;
}): Promise<DailyMarketInsightResponse> {
  const now = options.now ?? new Date();
  const providerMeta = options.geminiConfigured !== undefined
    ? { provider: { geminiConfigured: options.geminiConfigured } }
    : {};

  if (!options.store && !options.generate) {
    throw new MarketInsightError(
      "REDIS_URL and GEMINI_API_KEY are required for AI market insights.",
      "configuration-required",
    );
  }

  let expiredCachedInsight: DailyMarketInsight | null = null;
  if (options.store) {
    const activeRaw = await options.store.get<unknown>(MARKET_INSIGHT_ACTIVE_CACHE_KEY);
    const fromDailyKey = activeRaw === null;
    const raw = fromDailyKey
      ? await options.store.get<unknown>(marketInsightCacheKey(now))
      : activeRaw;

    if (raw) {
      const validated = validatePublishedInsight(raw);
      if (isMarketInsightFresh(validated, now)) {
        if (fromDailyKey) {
          const remainingTtlSeconds = Math.max(
            1,
            Math.ceil((Date.parse(validated.generatedAt) + MARKET_INSIGHT_TTL_MS - now.getTime()) / 1000),
          );
          await options.store.set(MARKET_INSIGHT_ACTIVE_CACHE_KEY, validated, remainingTtlSeconds);
        }
        return {
          insight: validated,
          cache: {
            backend: options.store.backend,
            status: "hit",
            expiresAt: marketInsightExpiresAt(validated.generatedAt),
          },
          ...providerMeta,
        };
      }
      expiredCachedInsight = validated;
    }
  }

  let generateError: unknown = null;
  if (options.generate) {
    try {
      const generated = validatePublishedInsight(await options.generate());
      if (options.store) {
        await Promise.all([
          options.store.set(MARKET_INSIGHT_ACTIVE_CACHE_KEY, generated, MARKET_INSIGHT_TTL_SECONDS),
          options.store.set(marketInsightCacheKey(now), generated, MARKET_INSIGHT_TTL_SECONDS),
          options.store.set(MARKET_INSIGHT_LATEST_CACHE_KEY, generated, LATEST_TTL_SECONDS),
        ]);
      }
      return {
        insight: generated,
        cache: {
          backend: options.store ? options.store.backend : "none",
          status: "generated",
          expiresAt: marketInsightExpiresAt(generated.generatedAt),
        },
        ...(options.geminiConfigured !== undefined
          ? { provider: { geminiConfigured: options.geminiConfigured, model: generated.model } }
          : {}),
      };
    } catch (error) {
      generateError = error;
      if (options.throwOnGenerateError) {
        throw error;
      }
    }
  }

  if (options.store) {
    const latest = await options.store.get<unknown>(MARKET_INSIGHT_LATEST_CACHE_KEY);
    if (latest) {
      return {
        insight: validatePublishedInsight(latest),
        cache: { backend: options.store.backend, status: "previous-day" },
        ...providerMeta,
      };
    }
    if (expiredCachedInsight) {
      return {
        insight: expiredCachedInsight,
        cache: { backend: options.store.backend, status: "previous-day" },
        ...providerMeta,
      };
    }
  }

  if (generateError) {
    throw generateError;
  }

  throw new MarketInsightError(
    "No market insight has been published yet. Configure GEMINI_API_KEY in .env.local or run pnpm insight:publish.",
    "report-unavailable",
  );
}
