import { createReading, unavailableReading } from "../freshness";
import type { AdapterOptions, IndicatorReading, IndicatorSourceDefinition } from "../types";

type TreasuryResponse = {
  data?: Array<{
    record_date: string;
    account_type: string;
    open_today_bal: string;
  }>;
};

type TreasuryAuctionsResponse = {
  data?: Array<{
    auction_date?: string;
    offering_amt?: string;
    security_term?: string;
    security_type?: string;
  }>;
};

type TreasuryDirectAuctionRow = {
  competitiveAuctionCloseDate?: string;
  issueDate?: string;
  offeringAmount?: string;
};

const TREASURY_ENDPOINT =
  "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/dts/operating_cash_balance";
const TREASURY_AUCTIONS_ENDPOINT =
  "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/auctions_query";
const TREASURYDIRECT_AUCTIONED_ENDPOINT =
  "https://www.treasurydirect.gov/TA_WS/securities/auctioned?format=json&days=14";
const TREASURYDIRECT_SOURCE_URL =
  "https://www.treasurydirect.gov/auctions/announcements-data-results/";
const FRED_WTREGEN_ENDPOINT = "https://api.stlouisfed.org/fred/series/observations";
const FRED_WTREGEN_SOURCE_URL = "https://fred.stlouisfed.org/series/WTREGEN";
const TREASURY_HEADERS = {
  Accept: "application/json",
  "User-Agent": "Mozilla/5.0 (compatible; MacroEnvironmentMonitor/1.0)",
};

type FredObservationResponse = {
  observations?: Array<{ date?: string; value?: string }>;
};

async function fetchFredTgaFallback(
  source: IndicatorSourceDefinition,
  fredApiKey: string,
  now: Date,
  fetcher: typeof fetch,
): Promise<IndicatorReading | null> {
  try {
    const url = new URL(FRED_WTREGEN_ENDPOINT);
    url.searchParams.set("series_id", "WTREGEN");
    url.searchParams.set("api_key", fredApiKey);
    url.searchParams.set("file_type", "json");
    url.searchParams.set("sort_order", "desc");
    url.searchParams.set("limit", "5");

    const response = await fetcher(url, {
      headers: TREASURY_HEADERS,
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as FredObservationResponse;
    const latest = payload.observations?.find(
      (obs) => typeof obs.date === "string" && Number.isFinite(Number(obs.value)),
    );
    if (!latest?.date) return null;
    const value = Number(latest.value);
    if (!Number.isFinite(value)) return null;

    return {
      ...createReading({ ...source, frequency: "weekly", staleAfterDays: 14 }, value, latest.date, now),
      seriesId: "WTREGEN",
      sourceUrl: FRED_WTREGEN_SOURCE_URL,
    };
  } catch {
    return null;
  }
}

export async function fetchTreasuryReading(
  source: IndicatorSourceDefinition,
  options: AdapterOptions & { fredApiKey?: string } = {},
): Promise<IndicatorReading> {
  const now = options.now ?? new Date();
  const fetcher = options.fetcher ?? fetch;

  try {
    const url = new URL(TREASURY_ENDPOINT);
    url.searchParams.set("fields", "record_date,account_type,open_today_bal");
    url.searchParams.set(
      "filter",
      "account_type:eq:Treasury General Account (TGA) Closing Balance",
    );
    url.searchParams.set("sort", "-record_date");
    url.searchParams.set("page[size]", "1");

    const response = await fetcher(url, {
      headers: TREASURY_HEADERS,
      signal: AbortSignal.timeout(8_000),
    });

    if (!response.ok) throw new Error(`Treasury Fiscal Data returned ${response.status}`);
    const payload = (await response.json()) as TreasuryResponse;
    const latest = payload.data?.[0];
    const value = Number(latest?.open_today_bal);

    if (!latest || !Number.isFinite(value)) {
      return unavailableReading(source, "missing-observation", "Treasury returned no TGA closing balance.", now);
    }

    return createReading(source, value, latest.record_date, now);
  } catch (error) {
    if (options.fredApiKey) {
      const fallback = await fetchFredTgaFallback(source, options.fredApiKey, now, fetcher);
      if (fallback) return fallback;
    }
    return unavailableReading(
      source,
      "source-failed",
      error instanceof Error ? error.message : "Treasury Fiscal Data request failed.",
      now,
    );
  }
}

async function fetchTreasuryDirectAuctionFallback(
  source: IndicatorSourceDefinition,
  now: Date,
  fetcher: typeof fetch,
): Promise<IndicatorReading | null> {
  const today = now.toISOString().slice(0, 10);
  try {
    const response = await fetcher(TREASURYDIRECT_AUCTIONED_ENDPOINT, {
      headers: TREASURY_HEADERS,
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return null;
    const rows = (await response.json()) as TreasuryDirectAuctionRow[];
    if (!Array.isArray(rows)) return null;

    const candidates = rows
      .map((row) => {
        const rawDate = row.competitiveAuctionCloseDate ?? row.issueDate;
        const auctionDate = typeof rawDate === "string" ? rawDate.slice(0, 10) : "";
        const amount = Number(String(row.offeringAmount ?? "").replaceAll(",", ""));
        return { auctionDate, amount };
      })
      .filter(
        (item) =>
          /^\d{4}-\d{2}-\d{2}$/.test(item.auctionDate) &&
          item.auctionDate <= today &&
          Number.isFinite(item.amount) &&
          item.amount > 0,
      )
      .sort((a, b) => b.auctionDate.localeCompare(a.auctionDate));

    const latest = candidates[0];
    if (!latest) return null;
    return {
      ...createReading(source, latest.amount, latest.auctionDate, now),
      sourceUrl: TREASURYDIRECT_SOURCE_URL,
    };
  } catch {
    return null;
  }
}

export async function fetchTreasuryAuctionReading(
  source: IndicatorSourceDefinition,
  options: AdapterOptions = {},
): Promise<IndicatorReading> {
  const now = options.now ?? new Date();
  const fetcher = options.fetcher ?? fetch;
  let primary: IndicatorReading;

  try {
    const url = new URL(TREASURY_AUCTIONS_ENDPOINT);
    url.searchParams.set(
      "fields",
      "auction_date,security_type,security_term,offering_amt",
    );
    url.searchParams.set("filter", `auction_date:lte:${now.toISOString().slice(0, 10)}`);
    url.searchParams.set("sort", "-auction_date");
    url.searchParams.set("page[size]", "1");

    const response = await fetcher(url, {
      headers: TREASURY_HEADERS,
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`Treasury Fiscal Data returned ${response.status}`);
    const payload = (await response.json()) as TreasuryAuctionsResponse;
    const latest = payload.data?.[0];
    const value = Number(latest?.offering_amt?.replaceAll(",", ""));

    if (!latest?.auction_date || !Number.isFinite(value)) {
      primary = unavailableReading(
        source,
        "missing-observation",
        "Treasury returned no completed auction offering amount.",
        now,
      );
    } else {
      primary = createReading(source, value, latest.auction_date, now);
    }
  } catch (error) {
    primary = unavailableReading(
      source,
      "source-failed",
      error instanceof Error ? error.message : "Treasury auctions request failed.",
      now,
    );
  }

  if (primary.freshness === "fresh") return primary;

  const fallback = await fetchTreasuryDirectAuctionFallback(source, now, fetcher);
  if (
    fallback &&
    (!primary.observationDate ||
      (fallback.observationDate !== null && fallback.observationDate > primary.observationDate))
  ) {
    return fallback;
  }

  return primary;
}

export async function fetchTreasuryReadings(
  sources: readonly IndicatorSourceDefinition[],
  options: AdapterOptions & { fredApiKey?: string } = {},
) {
  return Promise.all(
    sources.map((source) =>
      source.id === "liquidity-treasury-issuance"
        ? fetchTreasuryAuctionReading(source, options)
        : fetchTreasuryReading(source, options),
    ),
  );
}
