import { fetchBeaReadingsWithFredFallback } from "./adapters/bea-with-fred-fallback";
import { fetchBlsReadingsWithFredFallback } from "./adapters/bls-with-fred-fallback";
import { fetchCensusReadings } from "./adapters/census";
import { fetchFredReadings } from "./adapters/fred";
import { fetchNasdaqReadings } from "./adapters/nasdaq";
import { fetchPolymarketReadings } from "./adapters/polymarket";
import { fetchTreasuryReadings } from "./adapters/treasury";
import {
  PROVIDER_CACHE_TTL_SECONDS,
  loadCachedProvider,
  type CacheProvider,
  type CacheResultStatus,
  type IndicatorDataCache,
} from "./cache";
import { readingFreshnessAt } from "./freshness";
import { FEATURED_SOURCE_DEFINITIONS } from "./source-registry";
import type { AdapterOptions, IndicatorApiResponse, IndicatorReading } from "./types";

const featuredSources = new Map(FEATURED_SOURCE_DEFINITIONS.map((source) => [source.id, source]));

// Keep the outage snapshot bounded: it is only a short-lived continuity aid, not a
// second provider cache. A successful upstream reading refreshes this key; fallback
// reads intentionally never write it back (or extend its TTL).
export const LAST_KNOWN_READING_TTL_SECONDS = 7 * 24 * 60 * 60;

function lastKnownCacheKey(id: string) {
  return `readings:last-known:v1:${id}`;
}

function isNumericReading(reading: IndicatorReading) {
  return reading.freshness !== "unavailable" && typeof reading.value === "number" && Number.isFinite(reading.value);
}

async function recoverLastKnownReadings(
  readings: IndicatorReading[],
  cache: IndicatorDataCache | undefined,
  cachedIds: ReadonlySet<string>,
): Promise<IndicatorReading[]> {
  if (!cache) return readings;

  // Only upstream values seed the snapshot. In particular, do not re-save a prior
  // fallback, which would make repeated outages extend the TTL indefinitely.
  await Promise.all(
    readings
      .filter((reading) => isNumericReading(reading) && !reading.lastKnown && reading.providerShort !== "Polymarket")
      .map(async (reading) => {
        try {
          const key = lastKnownCacheKey(reading.id);
          if (cachedIds.has(reading.id) && await cache.get<IndicatorReading>(key) !== null) return;
          await cache.set(key, reading, LAST_KNOWN_READING_TTL_SECONDS);
        } catch {
          // A snapshot is best-effort; the current provider result remains usable.
        }
      }),
  );

  return Promise.all(
    readings.map(async (reading) => {
      if (
        reading.freshness !== "unavailable" ||
        reading.errorCode === "configuration-required" ||
        reading.providerShort === "Polymarket"
      ) {
        return reading;
      }
      try {
        const cached = await cache.get<IndicatorReading>(lastKnownCacheKey(reading.id));
        if (!cached || !isNumericReading(cached)) return reading;
        return {
          ...cached,
          freshness: "stale" as const,
          lastKnown: true as const,
          errorCode: undefined,
          errorMessage: undefined,
        };
      } catch {
        return reading;
      }
    }),
  );
}

export async function loadIndicatorReadings(
  options: AdapterOptions & {
    fredApiKey?: string;
    blsApiKey?: string;
    beaApiKey?: string;
    censusApiKey?: string;
    cache?: IndicatorDataCache;
  } = {},
): Promise<IndicatorApiResponse> {
  const now = options.now ?? new Date();
  const fredSources = FEATURED_SOURCE_DEFINITIONS.filter((source) => source.adapter === "fred");
  const blsSources = FEATURED_SOURCE_DEFINITIONS.filter((source) => source.adapter === "bls");
  const beaSources = FEATURED_SOURCE_DEFINITIONS.filter((source) => source.adapter === "bea");
  const censusSources = FEATURED_SOURCE_DEFINITIONS.filter((source) => source.adapter === "census");
  const treasurySources = FEATURED_SOURCE_DEFINITIONS.filter((source) => source.adapter === "treasury");
  const nasdaqSources = FEATURED_SOURCE_DEFINITIONS.filter((source) => source.adapter === "nasdaq");
  const polymarketSources = FEATURED_SOURCE_DEFINITIONS.filter((source) => source.adapter === "polymarket");
  const skippedProvider = Promise.resolve({
    value: [] as IndicatorReading[],
    status: "bypass" as const,
  });

  const [fredResult, blsResult, beaResult, censusResult, treasuryResult, nasdaqResult, polymarketResult] = await Promise.all([
    loadCachedProvider({
      cache: options.fredApiKey ? options.cache : undefined,
      cacheKey: "readings:v2:fred",
      ttlSeconds: PROVIDER_CACHE_TTL_SECONDS.fred,
      loader: () => fetchFredReadings(fredSources, options.fredApiKey, options),
      shouldCache: (readings) => readings.every((reading) => reading.freshness !== "unavailable"),
    }),
    loadCachedProvider({
      cache: options.cache,
      cacheKey: "readings:v2:bls",
      ttlSeconds: PROVIDER_CACHE_TTL_SECONDS.bls,
      loader: () => fetchBlsReadingsWithFredFallback(blsSources, {
        fetcher: options.fetcher,
        now,
        fredApiKey: options.fredApiKey,
        blsApiKey: options.blsApiKey,
      }),
      shouldCache: (readings) => readings.every((reading) => reading.freshness !== "unavailable"),
    }),
    options.beaApiKey
      ? loadCachedProvider({
          cache: options.cache,
          cacheKey: "readings:v2:bea",
          ttlSeconds: PROVIDER_CACHE_TTL_SECONDS.bea,
          loader: () => fetchBeaReadingsWithFredFallback(beaSources, {
            ...options,
            beaApiKey: options.beaApiKey,
            fredApiKey: options.fredApiKey,
          }),
          shouldCache: (readings) =>
            readings.every((reading) => reading.freshness !== "unavailable"),
        })
      : skippedProvider,
    options.censusApiKey
      ? loadCachedProvider({
          cache: options.cache,
          cacheKey: "readings:v2:census",
          ttlSeconds: PROVIDER_CACHE_TTL_SECONDS.census,
          loader: () => fetchCensusReadings(censusSources, options.censusApiKey, options),
          shouldCache: (readings) =>
            readings.every((reading) => reading.freshness !== "unavailable"),
        })
      : skippedProvider,
    loadCachedProvider({
      cache: options.cache,
      cacheKey: "readings:v2:treasury",
      ttlSeconds: PROVIDER_CACHE_TTL_SECONDS.treasury,
      loader: () => fetchTreasuryReadings(treasurySources, options),
      shouldCache: (readings) => readings.every((reading) => reading.freshness !== "unavailable"),
    }),
    loadCachedProvider({
      cache: options.cache,
      cacheKey: "readings:v3:nasdaq",
      ttlSeconds: PROVIDER_CACHE_TTL_SECONDS.nasdaq,
      loader: () => fetchNasdaqReadings(nasdaqSources, options),
      shouldCache: (readings) =>
        readings.every((reading) => reading.freshness !== "unavailable"),
    }),
    loadCachedProvider({
      cache: options.cache,
      cacheKey: "readings:v1:polymarket",
      ttlSeconds: PROVIDER_CACHE_TTL_SECONDS.polymarket,
      loader: () => fetchPolymarketReadings(polymarketSources, options),
      shouldCache: (readings) =>
        readings.every((reading) => reading.freshness !== "unavailable"),
    }),
  ]);

  const providerStatuses: Array<{ provider: CacheProvider; status: CacheResultStatus }> = [
    { provider: "fred", status: fredResult.status },
    { provider: "bls", status: blsResult.status },
    ...(options.beaApiKey ? [{ provider: "bea" as const, status: beaResult.status }] : []),
    ...(options.censusApiKey
      ? [{ provider: "census" as const, status: censusResult.status }]
      : []),
    { provider: "treasury", status: treasuryResult.status },
    { provider: "nasdaq", status: nasdaqResult.status },
    { provider: "polymarket", status: polymarketResult.status },
  ];

  const providerResults = [fredResult, blsResult, beaResult, censusResult, treasuryResult, nasdaqResult, polymarketResult];
  const cachedIds = new Set(providerResults
    .filter((result) => result.status === "hit")
    .flatMap((result) => result.value.map((reading) => reading.id)));
  const readings = await recoverLastKnownReadings(providerResults
    .flatMap((result) => result.value)
    .filter((reading): reading is IndicatorReading => reading !== null)
    .sort((a, b) => {
      const aSource = FEATURED_SOURCE_DEFINITIONS.findIndex((source) => source.id === a.id);
      const bSource = FEATURED_SOURCE_DEFINITIONS.findIndex((source) => source.id === b.id);
      return aSource - bSource;
    }),
    options.cache, cachedIds,
  );

  // Cache hits retain the original fetch timestamp, but not its old freshness verdict.
  const currentReadings = readings.map((reading) => {
    const source = featuredSources.get(reading.id);
    if (!source || !cachedIds.has(reading.id) || reading.lastKnown ||
        !reading.observationDate || reading.freshness !== "fresh") return reading;
    return { ...reading, freshness: readingFreshnessAt(source, reading.observationDate, now) };
  });

  return {
    generatedAt: now.toISOString(),
    readings: currentReadings,
    cache: {
      backend: options.cache?.backend ?? "none",
      hits: providerStatuses.filter(({ status }) => status === "hit").map(({ provider }) => provider),
      misses: providerStatuses.filter(({ status }) => status === "miss").map(({ provider }) => provider),
      bypassed: providerStatuses.filter(({ status }) => status === "bypass").map(({ provider }) => provider),
    },
    summary: {
      fresh: currentReadings.filter((reading) => reading.freshness === "fresh").length,
      stale: currentReadings.filter((reading) => reading.freshness === "stale").length,
      unavailable: currentReadings.filter((reading) => reading.freshness === "unavailable").length,
    },
  };
}
