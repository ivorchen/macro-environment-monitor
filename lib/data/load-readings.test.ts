import { describe, expect, it, vi } from "vitest";

import type { IndicatorDataCache } from "./cache";
import { loadIndicatorReadings } from "./load-readings";
import { LAST_KNOWN_READING_TTL_SECONDS } from "./load-readings";
import type { IndicatorReading } from "./types";

const now = new Date("2026-08-18T12:00:00Z");

function cachedReading(id: string, providerShort: string): IndicatorReading {
  return {
    id,
    pillarId: "test",
    indicator: id,
    provider: providerShort,
    providerShort,
    value: 1,
    displayValue: "1",
    unit: "test",
    transformation: "Test reading",
    observationDate: "2026-08-18",
    fetchedAt: now.toISOString(),
    freshness: "fresh",
    sourceUrl: "https://example.com",
    seriesId: id,
  };
}

function createCache(values: Record<string, IndicatorReading[]>): IndicatorDataCache {
  return {
    backend: "redis",
    async get<T>(key: string) {
      return key in values ? (values[key] as T) : null;
    },
    async set() {},
  };
}

describe("indicator provider configuration", () => {
  it("omits keyed providers while retaining credential-free Nasdaq indicators", async () => {
    const fetcher = vi.fn() as unknown as typeof fetch;
    const response = await loadIndicatorReadings({
      cache: createCache({
        "readings:v2:bls": [],
        "readings:v2:treasury": [],
        "readings:v3:nasdaq": [cachedReading("breadth-equal-weight", "Nasdaq")],
        "readings:v1:polymarket": [cachedReading("rates-polymarket-september-fed", "Polymarket")],
      }),
      fetcher,
      now,
    });

    expect(response.readings.map((reading) => reading.id)).not.toEqual(
      expect.arrayContaining([
        "inflation-core-pce",
        "growth-retail-sales",
      ]),
    );
    expect(response.readings.map((reading) => reading.id)).toContain("breadth-equal-weight");
    expect(response.cache.hits).toEqual(["bls", "treasury", "nasdaq", "polymarket"]);
    expect(response.cache.bypassed).toEqual(["fred"]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("updates cached daily freshness without aging out an unreleased monthly period", async () => {
    const daily = "rates-10y";
    const monthly = "inflation-core-pce";
    const fetcher = vi.fn() as unknown as typeof fetch;
    const response = await loadIndicatorReadings({
      fredApiKey: "fred-key",
      beaApiKey: "bea-key",
      cache: createCache({
        "readings:v2:fred": [{ ...cachedReading(daily, "FRED"), observationDate: "2026-08-11" }],
        "readings:v2:bea": [{ ...cachedReading(monthly, "BEA"), observationDate: "2026-06-01" }],
        "readings:v2:bls": [],
        "readings:v2:treasury": [],
        "readings:v3:nasdaq": [],
        "readings:v1:polymarket": [],
      }),
      fetcher,
      now,
    });

    expect(response.readings.find(({ id }) => id === daily)).toMatchObject({
      freshness: "stale",
      observationDate: "2026-08-11",
      fetchedAt: now.toISOString(),
    });
    expect(response.readings.find(({ id }) => id === monthly)?.freshness).toBe("fresh");
    expect(response.summary).toEqual({ fresh: 1, stale: 1, unavailable: 0 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("includes configured optional providers", async () => {
    const fetcher = vi.fn() as unknown as typeof fetch;
    const response = await loadIndicatorReadings({
      beaApiKey: "bea-key",
      censusApiKey: "census-key",
      cache: createCache({
        "readings:v2:bls": [],
        "readings:v2:bea": [cachedReading("inflation-core-pce", "BEA")],
        "readings:v2:census": [cachedReading("growth-retail-sales", "Census")],
        "readings:v2:treasury": [],
        "readings:v3:nasdaq": [cachedReading("breadth-equal-weight", "Nasdaq")],
        "readings:v1:polymarket": [cachedReading("rates-polymarket-september-fed", "Polymarket")],
      }),
      fetcher,
      now,
    });

    expect(response.readings.map((reading) => reading.id)).toEqual(
      expect.arrayContaining([
        "inflation-core-pce",
        "growth-retail-sales",
        "breadth-equal-weight",
      ]),
    );
    expect(response.cache.hits).toEqual(["bls", "bea", "census", "treasury", "nasdaq", "polymarket"]);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("bounded last-known outage snapshots", () => {
  it("recovers a numeric reading during an outage, does not refresh fallback TTL, and expires it", async () => {
    const writes = new Map<string, { value: unknown; expiresAt: number }>();
    let clock = now.getTime();
    const valid = cachedReading("liquidity-tga", "Treasury");
    const unavailable = { ...valid, value: null, displayValue: "Unavailable", freshness: "unavailable" as const, errorCode: "source-failed" as const };
    const values: Record<string, unknown> = {
      "readings:v2:bls": [],
      "readings:v2:treasury": [valid],
      "readings:v3:nasdaq": [],
      "readings:v1:polymarket": [],
    };
    const cache: IndicatorDataCache = {
      backend: "redis",
      async get<T>(key: string) {
        const saved = writes.get(key);
        if (saved) {
          if (saved.expiresAt <= clock) {
            writes.delete(key);
            return null;
          }
          return saved.value as T;
        }
        return (key in values ? values[key] : null) as T | null;
      },
      async set<T>(key: string, value: T, ttlSeconds: number) {
        writes.set(key, { value, expiresAt: clock + ttlSeconds * 1_000 });
      },
    };

    await loadIndicatorReadings({ cache, now: new Date(clock) });
    const saved = writes.get("readings:last-known:v1:liquidity-tga");
    expect(saved?.expiresAt).toBe(clock + LAST_KNOWN_READING_TTL_SECONDS * 1_000);
    clock += 60_000;
    await loadIndicatorReadings({ cache, now: new Date(clock) });
    expect(writes.get("readings:last-known:v1:liquidity-tga")?.expiresAt).toBe(saved?.expiresAt);

    values["readings:v2:treasury"] = [unavailable];
    clock += 60 * 60 * 1_000;
    const fallback = await loadIndicatorReadings({ cache, now: new Date(clock) });
    expect(fallback.readings.find((reading) => reading.id === "liquidity-tga")).toMatchObject({
      value: valid.value,
      providerShort: "Treasury",
      observationDate: valid.observationDate,
      fetchedAt: valid.fetchedAt,
      freshness: "stale",
      lastKnown: true,
    });
    expect(writes.get("readings:last-known:v1:liquidity-tga")?.expiresAt).toBe(saved?.expiresAt);

    clock = (saved?.expiresAt ?? clock) + 1;
    const expired = await loadIndicatorReadings({ cache, now: new Date(clock) });
    expect(expired.readings.find((reading) => reading.id === "liquidity-tga")).toMatchObject({
      freshness: "unavailable",
      errorCode: "source-failed",
    });
  });
});
