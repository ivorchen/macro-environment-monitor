import type { CacheBackend, DailyInsightStore } from "./cache";

export const MARKET_NEWS_ACTIVE_CACHE_KEY = "market-news:v1:active";
export const MARKET_NEWS_LATEST_CACHE_KEY = "market-news:v1:latest";
export const MARKET_NEWS_TTL_SECONDS = 6 * 60 * 60;
export const MARKET_NEWS_TTL_MS = MARKET_NEWS_TTL_SECONDS * 1000;

const LATEST_TTL_SECONDS = 8 * 24 * 60 * 60;

export function marketNewsExpiresAt(generatedAt: string): string {
  return new Date(Date.parse(generatedAt) + MARKET_NEWS_TTL_MS).toISOString();
}

export function isMarketNewsFresh(
  feed: Pick<MarketNewsFeed, "generatedAt">,
  now: Date,
): boolean {
  return Date.parse(feed.generatedAt) + MARKET_NEWS_TTL_MS > now.getTime();
}

export type MarketNewsItem = {
  id: string;
  source: string;
  headline: string;
  summary: string;
  publishedAt: string;
  url: string;
  category: string;
  translations: Record<"zh-CN" | "zh-TW", {
    headline: string;
    summary: string;
    category: string;
  }>;
  originatingReports: Array<{ id: string; name: string }>;
};

export type MarketNewsFeed = {
  generatedAt: string;
  model?: string;
  items: MarketNewsItem[];
};

export type MarketNewsResponse = {
  feed: MarketNewsFeed;
  cache: {
    backend: CacheBackend | "none";
    status: "hit" | "stale" | "generated";
    expiresAt?: string;
  };
};

export class MarketNewsError extends Error {
  constructor(
    message: string,
    readonly code:
      | "configuration-required"
      | "feed-unavailable"
      | "invalid-feed"
      | "generation-failed"
      | "rate-limited",
  ) {
    super(message);
    this.name = "MarketNewsError";
  }
}

function text(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) {
    throw new MarketNewsError(`The market-news feed has an invalid ${field}.`, "invalid-feed");
  }
  return value.trim();
}

export function validateMarketNewsFeed(value: unknown): MarketNewsFeed {
  if (!value || typeof value !== "object") {
    throw new MarketNewsError("The market-news feed is not an object.", "invalid-feed");
  }
  const feed = value as Record<string, unknown>;
  const generatedAt = text(feed.generatedAt, "generatedAt");
  if (Number.isNaN(Date.parse(generatedAt)) || !Array.isArray(feed.items)) {
    throw new MarketNewsError("The market-news feed has invalid metadata.", "invalid-feed");
  }

  const items = feed.items.map((candidate, index) => {
    if (!candidate || typeof candidate !== "object") {
      throw new MarketNewsError(`The market-news feed has an invalid items[${index}].`, "invalid-feed");
    }
    const item = candidate as Record<string, unknown>;
    const publishedAt = text(item.publishedAt, `items[${index}].publishedAt`);
    const url = text(item.url, `items[${index}].url`);
    if (Number.isNaN(Date.parse(publishedAt))) {
      throw new MarketNewsError(`The market-news feed has an invalid items[${index}].publishedAt.`, "invalid-feed");
    }
    try {
      if (new URL(url).protocol !== "https:") throw new Error();
    } catch {
      throw new MarketNewsError(`The market-news feed has an invalid items[${index}].url.`, "invalid-feed");
    }
    if (!Array.isArray(item.originatingReports) || item.originatingReports.length === 0) {
      throw new MarketNewsError(`The market-news feed has no origin for items[${index}].`, "invalid-feed");
    }
    return {
      id: text(item.id, `items[${index}].id`),
      source: text(item.source, `items[${index}].source`),
      headline: text(item.headline, `items[${index}].headline`),
      summary: text(item.summary, `items[${index}].summary`),
      publishedAt: new Date(publishedAt).toISOString(),
      url,
      category: text(item.category, `items[${index}].category`),
      translations: Object.fromEntries(["zh-CN", "zh-TW"].map((locale) => {
        const translations = item.translations as Record<string, unknown> | undefined;
        const localized = translations?.[locale];
        if (!localized || typeof localized !== "object") {
          throw new MarketNewsError(`The market-news feed has no ${locale} translation for items[${index}].`, "invalid-feed");
        }
        const record = localized as Record<string, unknown>;
        return [locale, {
          headline: text(record.headline, `items[${index}].translations.${locale}.headline`),
          summary: text(record.summary, `items[${index}].translations.${locale}.summary`),
          category: text(record.category, `items[${index}].translations.${locale}.category`),
        }];
      })) as MarketNewsItem["translations"],
      originatingReports: item.originatingReports.map((origin, originIndex) => {
        if (!origin || typeof origin !== "object") {
          throw new MarketNewsError(`The market-news feed has an invalid origin ${originIndex}.`, "invalid-feed");
        }
        const record = origin as Record<string, unknown>;
        return { id: text(record.id, "origin.id"), name: text(record.name, "origin.name") };
      }),
    };
  });

  const model =
    typeof feed.model === "string" && feed.model.trim()
      ? feed.model.trim()
      : undefined;

  return {
    generatedAt: new Date(generatedAt).toISOString(),
    ...(model ? { model } : {}),
    items,
  };
}

export async function loadMarketNews(options: {
  store?: DailyInsightStore;
  now?: Date;
  generate?: () => Promise<MarketNewsFeed>;
}): Promise<MarketNewsResponse> {
  const now = options.now ?? new Date();
  if (!options.store && !options.generate) {
    throw new MarketNewsError(
      "REDIS_URL and GEMINI_API_KEY are required for market news.",
      "configuration-required",
    );
  }

  let staleFeed: MarketNewsFeed | null = null;
  if (options.store) {
    const activeRaw = await options.store.get<unknown>(MARKET_NEWS_ACTIVE_CACHE_KEY);
    const fromLatestKey = activeRaw === null;
    const raw = fromLatestKey
      ? await options.store.get<unknown>(MARKET_NEWS_LATEST_CACHE_KEY)
      : activeRaw;

    if (raw) {
      const validated = validateMarketNewsFeed(raw);
      if (isMarketNewsFresh(validated, now)) {
        if (fromLatestKey) {
          const remainingTtlSeconds = Math.max(
            1,
            Math.ceil((Date.parse(validated.generatedAt) + MARKET_NEWS_TTL_MS - now.getTime()) / 1000),
          );
          await options.store.set(MARKET_NEWS_ACTIVE_CACHE_KEY, validated, remainingTtlSeconds);
        }
        return {
          feed: validated,
          cache: {
            backend: options.store.backend,
            status: "hit",
            expiresAt: marketNewsExpiresAt(validated.generatedAt),
          },
        };
      }
      staleFeed = validated;
    }
  }

  if (options.generate) {
    try {
      const generated = validateMarketNewsFeed(await options.generate());
      if (options.store) {
        await Promise.all([
          options.store.set(MARKET_NEWS_ACTIVE_CACHE_KEY, generated, MARKET_NEWS_TTL_SECONDS),
          options.store.set(MARKET_NEWS_LATEST_CACHE_KEY, generated, LATEST_TTL_SECONDS),
        ]);
      }
      return {
        feed: generated,
        cache: {
          backend: options.store ? options.store.backend : "none",
          status: "generated",
          expiresAt: marketNewsExpiresAt(generated.generatedAt),
        },
      };
    } catch (error) {
      if (staleFeed && options.store) {
        return {
          feed: staleFeed,
          cache: { backend: options.store.backend, status: "stale" },
        };
      }
      throw error;
    }
  }

  if (staleFeed && options.store) {
    return {
      feed: staleFeed,
      cache: { backend: options.store.backend, status: "hit" },
    };
  }

  throw new MarketNewsError(
    "No market-news feed has been published yet.",
    "feed-unavailable",
  );
}
