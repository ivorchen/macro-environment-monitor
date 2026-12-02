import type { SourceAdapter } from "./types";

export type CacheBackend = "redis" | "kv";
export type CacheProvider = SourceAdapter;
export type CacheResultStatus = "bypass" | "hit" | "miss";

export type RequestBudgetResult = {
  allowed: boolean;
  used: number;
  limit: number;
};

export type RequestGate = () => Promise<RequestBudgetResult>;

export type IndicatorDataCache = {
  backend: CacheBackend;
  get<T>(key: string): Promise<T | null>;
  getMany?<T>(keys: readonly string[]): Promise<Map<string, T | null>>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
};

export type DailyInsightStore = IndicatorDataCache;

export type CacheTelemetry = {
  backend: CacheBackend | "none";
  hits: CacheProvider[];
  misses: CacheProvider[];
  bypassed: CacheProvider[];
};

export const PROVIDER_CACHE_TTL_SECONDS: Record<CacheProvider, number> = {
  fred: 60 * 60,
  treasury: 60 * 60,
  bls: 12 * 60 * 60,
  bea: 12 * 60 * 60,
  census: 12 * 60 * 60,
  nasdaq: 6 * 60 * 60,
  polymarket: 15 * 60,
};

export async function loadCachedProvider<T>(options: {
  cache?: IndicatorDataCache;
  cacheKey: string;
  ttlSeconds: number | ((value: T) => number);
  lastKnownTtlSeconds?: number;
  loader: () => Promise<T>;
  shouldCache: (value: T) => boolean;
}): Promise<{ value: T; status: CacheResultStatus; lastKnown?: true }> {
  if (!options.cache) {
    return { value: await options.loader(), status: "bypass" };
  }

  const { cache, cacheKey, lastKnownTtlSeconds } = options;
  const lastKnownKey = `${cacheKey}:last-known`;
  const getLastKnown = () => lastKnownTtlSeconds ? cache.get<T>(lastKnownKey) : Promise.resolve(null);
  const cached = await cache.get<T>(cacheKey);
  if (cached !== null) {
    if (lastKnownTtlSeconds && options.shouldCache(cached) && await getLastKnown() === null) {
      await cache.set(lastKnownKey, cached, lastKnownTtlSeconds);
    }
    return { value: cached, status: "hit" };
  }

  let value: T;
  try {
    value = await options.loader();
  } catch (error) {
    const lastKnown = await getLastKnown();
    if (lastKnown === null) throw error;
    return { value: lastKnown, status: "miss", lastKnown: true };
  }
  if (options.shouldCache(value)) {
    const ttlSeconds = typeof options.ttlSeconds === "function" ? options.ttlSeconds(value) : options.ttlSeconds;
    if (lastKnownTtlSeconds) await cache.set(lastKnownKey, value, lastKnownTtlSeconds);
    await cache.set(cacheKey, value, ttlSeconds);
  } else {
    const lastKnown = await getLastKnown();
    if (lastKnown !== null) return { value: lastKnown, status: "miss", lastKnown: true };
  }
  return { value, status: "miss" };
}
