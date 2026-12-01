import { describe, expect, it, vi } from "vitest";

import { loadCachedProvider, type IndicatorDataCache } from "./cache";

function testCache(initial: unknown = null) {
  let stored = initial;
  const get = vi.fn(async () => stored) as IndicatorDataCache["get"];
  const set = vi.fn(async (_key: string, value: unknown) => {
    stored = value;
  }) as IndicatorDataCache["set"];
  return { backend: "redis" as const, get, set };
}

describe("provider data cache", () => {
  it("returns a Redis hit without calling the upstream loader", async () => {
    const cache = testCache([{ value: 4.2 }]);
    const loader = vi.fn(async () => [{ value: 4.3 }]);

    const result = await loadCachedProvider({
      cache,
      cacheKey: "readings:v1:fred",
      ttlSeconds: 3_600,
      loader,
      shouldCache: () => true,
    });

    expect(result).toEqual({ value: [{ value: 4.2 }], status: "hit" });
    expect(loader).not.toHaveBeenCalled();
    expect(cache.set).not.toHaveBeenCalled();
  });

  it("stores a successful miss with the provider TTL", async () => {
    const cache = testCache();

    const result = await loadCachedProvider({
      cache,
      cacheKey: "readings:v1:bls",
      ttlSeconds: 43_200,
      loader: async () => [{ freshness: "fresh" }],
      shouldCache: (readings) => readings.every((reading) => reading.freshness === "fresh"),
    });

    expect(result.status).toBe("miss");
    expect(cache.set).toHaveBeenCalledWith(
      "readings:v1:bls",
      [{ freshness: "fresh" }],
      43_200,
    );
  });

  it("does not cache failed provider payloads", async () => {
    const cache = testCache();

    await loadCachedProvider({
      cache,
      cacheKey: "readings:v1:treasury",
      ttlSeconds: 3_600,
      loader: async () => ({ freshness: "unavailable" }),
      shouldCache: (reading) => reading.freshness !== "unavailable",
    });

    expect(cache.set).not.toHaveBeenCalled();
  });

  it("retains the last successful dataset through refresh failure and stops serving it when it expires", async () => {
    const active = "dataset";
    const retained = `${active}:last-known`;
    const prior = { readings: [1], fetchedAt: "2026-11-30" };
    const next = { readings: [2], fetchedAt: "2026-12-01" };
    const entries = new Map<string, unknown>([[active, prior]]);
    const cache: IndicatorDataCache = {
      backend: "redis",
      get: async <T>(key: string) => (entries.get(key) ?? null) as T | null,
      set: vi.fn(async (key, value) => { entries.set(key, value); }),
    };
    const loader = vi.fn<() => Promise<typeof prior>>();
    const options = {
      cache, cacheKey: active, ttlSeconds: 1_800, lastKnownTtlSeconds: 86_400,
      loader, shouldCache: (value: typeof prior) => value.readings.length > 0,
    };
    expect(await loadCachedProvider(options)).toEqual({ value: prior, status: "hit" });
    expect(cache.set).toHaveBeenCalledWith(retained, prior, 86_400);
    entries.delete(active);

    loader.mockRejectedValueOnce(new Error("Network timeout"));
    expect(await loadCachedProvider(options)).toEqual({ value: prior, status: "miss", lastKnown: true });
    const empty = { readings: [], fetchedAt: "2026-12-01" };
    loader.mockResolvedValueOnce(empty);
    expect(await loadCachedProvider(options)).toEqual({ value: prior, status: "miss", lastKnown: true });
    expect(cache.set).toHaveBeenCalledTimes(1);

    entries.delete(retained);
    loader.mockResolvedValueOnce(empty);
    expect(await loadCachedProvider(options)).toEqual({ value: empty, status: "miss" });
    loader.mockResolvedValueOnce(next);
    expect(await loadCachedProvider(options)).toEqual({ value: next, status: "miss" });
    expect(entries.get(retained)).toEqual(next);
  });

  it("bypasses cache cleanly when Redis is not configured", async () => {
    const result = await loadCachedProvider({
      cacheKey: "readings:v1:fred",
      ttlSeconds: 3_600,
      loader: async () => "direct",
      shouldCache: () => true,
    });

    expect(result).toEqual({ value: "direct", status: "bypass" });
  });
});
