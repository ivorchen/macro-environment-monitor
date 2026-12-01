import { describe, expect, it, vi } from "vitest";

import { loadMarketSnapshot, marketSnapshotCacheTtlSeconds } from "./market-snapshot";
import type { IndicatorDataCache } from "./cache";

function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("market snapshot", () => {
  it("uses entitled FMP quotes and serves labeled daily data when the request budget is exhausted", async () => {
    const now = new Date("2026-08-19T15:00:00Z");
    const requestGate = vi.fn(async () => ({ allowed: true, used: 1, limit: 40 }));
    const fredValues: Record<string, [string, string]> = {
      SP500: ["7708.03", "7691.76"],
      NASDAQ100: ["29742.60", "29525.48"],
      DFII10: ["2.41", "2.44"],
      BAMLH0A0HYM2: ["2.75", "2.74"],
      VIXCLS: ["14.89", "15.84"],
      CBBTCUSD: ["62150.25", "60800.5"],
    };
    const fetchMock = vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input));
      if (url.hostname === "financialmodelingprep.com") {
        const symbol = url.searchParams.get("symbol");
        const quotes: Record<string, { price: number; previousClose: number }> = {
          "^GSPC": { price: 7708.03, previousClose: 7691.76 },
          "^VIX": { price: 14.89, previousClose: 15.84 },
          GCUSD: { price: 2525.4, previousClose: 2510.2 },
          BTCUSD: { price: 62150.25, previousClose: 60800.5 },
        };
        return jsonResponse([{ ...quotes[symbol ?? ""], timestamp: 1787170381 }]);
      }
      if (url.hostname === "api.nasdaq.com") {
        const symbol = url.pathname.split("/").at(-2);
        const [latest, previous] =
          symbol === "JNK" ? [95.77, 95.55] : symbol === "GLD" ? [2525.4, 2510.2] : [190.5, 189.25];
        return jsonResponse({
          data: {
            tradesTable: {
              rows: [
                { date: "08/18/2026", close: String(latest) },
                { date: "08/17/2026", close: String(previous) },
              ],
            },
          },
          status: { rCode: 200 },
        });
      }
      const [latest, previous] = fredValues[url.searchParams.get("series_id") ?? ""];
      return jsonResponse({
        observations: [
          { date: "2026-08-18", value: latest },
          { date: "2026-08-17", value: previous },
        ],
      });
    });
    const fetcher = fetchMock as unknown as typeof fetch;

    const response = await loadMarketSnapshot({
      fmpApiKey: "fmp-key",
      fredApiKey: "fred-key",
      requestGate,
      fetcher,
      now,
    });

    expect(response.markets.find((market) => market.id === "spx")).toMatchObject({
      displayValue: "7,708",
      provider: "FMP",
      status: "fresh",
    });
    expect(response.markets.find((market) => market.id === "ndx")).toMatchObject({
      displayValue: "29,743",
      provider: "FRED",
    });
    expect(response.markets.find((market) => market.id === "real-yield")?.displayMove).toBe(
      "−3 bp",
    );
    expect(response.markets.find((market) => market.id === "rsp")).toMatchObject({
      value: 190.5,
      provider: "Nasdaq",
      status: "fresh",
    });
    expect(response.markets.find((market) => market.id === "gold")).toMatchObject({
      displayValue: "$2,525",
      symbol: "GCUSD",
      provider: "FMP",
      status: "fresh",
    });
    expect(response.markets.find((market) => market.id === "jnk")).toMatchObject({
      displayValue: "$95.77",
      provider: "Nasdaq",
      status: "fresh",
    });
    expect(response.markets.find((market) => market.id === "btc")).toMatchObject({
      displayValue: "$62,150",
      provider: "FMP",
      status: "fresh",
    });
    expect(requestGate).toHaveBeenCalledTimes(4);
    expect(
      fetchMock.mock.calls.filter(([input]) =>
        String(input).includes("financialmodelingprep.com"),
      ),
    ).toHaveLength(4);
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/quote/RSP/"))).toBe(true);
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("/quote/JNK/"))).toBe(true);

    fetchMock.mockClear();
    requestGate.mockResolvedValue({ allowed: false, used: 40, limit: 40 });
    const fallback = await loadMarketSnapshot({
      fmpApiKey: "fmp-key",
      fredApiKey: "fred-key",
      requestGate,
      fetcher,
      now,
    });
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("financialmodelingprep.com"))).toBe(false);
    expect(fallback.markets.find((market) => market.id === "gold")).toMatchObject({
      symbol: "GLD",
      name: "Gold (GLD ETF proxy)",
      provider: "Nasdaq",
      observationAt: "2026-08-18",
    });
    expect(fallback.markets.find((market) => market.id === "btc")).toMatchObject({
      name: "Bitcoin (Coinbase daily)",
      provider: "FRED",
      value: 62150.25,
      observationAt: "2026-08-18",
    });
  });

  it("refreshes after the U.S. market close and ends a snapshot at the UTC quota reset", () => {
    expect(marketSnapshotCacheTtlSeconds(new Date("2026-08-19T15:00:00Z"))).toBe(
      55 * 60,
    );
    expect(marketSnapshotCacheTtlSeconds(new Date("2026-08-19T22:00:00Z"))).toBe(55 * 60);
    expect(marketSnapshotCacheTtlSeconds(new Date("2026-08-19T23:55:00Z"))).toBe(5 * 60);
    expect(marketSnapshotCacheTtlSeconds(new Date("2026-08-23T02:00:00Z"))).toBe(6 * 60 * 60);
  });

  it("retains a bounded last-known card through an outage and prefers recovery", async () => {
    let now = new Date("2026-08-19T15:00:00Z");
    let available = true;
    const values = new Map<string, { value: unknown; expiresAt: number }>();
    const cache: IndicatorDataCache = {
      backend: "redis",
      async get<T>(key: string) {
        const entry = values.get(key);
        if (!entry || entry.expiresAt <= now.getTime()) return null;
        return entry.value as T;
      },
      async set<T>(key: string, value: T, ttlSeconds: number) {
        values.set(key, { value, expiresAt: now.getTime() + ttlSeconds * 1_000 });
      },
    };
    const fetcher = vi.fn(async (input: URL | RequestInfo) => {
      if (!available) throw new Error("provider unavailable");
      const url = new URL(String(input));
      if (url.hostname === "api.nasdaq.com") {
        return jsonResponse({ data: { tradesTable: { rows: [
          { date: "08/18/2026", close: "190.5" },
          { date: "08/17/2026", close: "189.25" },
        ] } }, status: { rCode: 200 } });
      }
      const currentSpx = now.getTime() > Date.parse("2026-08-19T16:00:00Z") ? "7710" : "7708.03";
      const series = url.searchParams.get("series_id") ?? "";
      const latest = series === "SP500" ? currentSpx : "2.41";
      return jsonResponse({ observations: [
        { date: "2026-08-18", value: latest },
        { date: "2026-08-17", value: "2.40" },
      ] });
    }) as unknown as typeof fetch;

    const first = await loadMarketSnapshot({ cache, fredApiKey: "fred-key", fetcher, now });
    expect(first.markets.find((market) => market.id === "spx")).toMatchObject({ value: 7708.03, status: "fresh" });
    const lastKnownKey = "market-snapshot:last-known:v1:spx";
    const firstExpiry = values.get(lastKnownKey)?.expiresAt;

    now = new Date("2026-08-19T16:01:00Z");
    available = false;
    const outage = await loadMarketSnapshot({ cache, fredApiKey: "fred-key", fetcher, now });
    expect(outage.markets.find((market) => market.id === "spx")).toMatchObject({
      value: 7708.03,
      provider: "FRED",
      observationAt: "2026-08-18",
      status: "stale",
      lastKnown: true,
    });
    expect(values.get(lastKnownKey)?.expiresAt).toBe(firstExpiry);

    available = true;
    now = new Date("2026-08-19T16:17:00Z");
    const recovered = await loadMarketSnapshot({ cache, fredApiKey: "fred-key", fetcher, now });
    expect(recovered.markets.find((market) => market.id === "spx")).toMatchObject({ value: 7710, status: "fresh" });
    expect(recovered.markets.find((market) => market.id === "spx")?.lastKnown).toBeUndefined();
  });
});
