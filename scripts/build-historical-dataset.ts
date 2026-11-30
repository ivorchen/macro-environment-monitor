import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

import {
  buildTimeMachineDataset,
  normalizeSeriesPoints,
  type RawHistoricalBundle,
  type RawSeriesPoint,
} from "../lib/time-machine/aligner";

const FRED_SERIES = [
  "NFCI",
  "DGS2",
  "DGS10",
  "DFII10",
  "CPILFESL",
  "PCEPILFE",
  "PAYEMS",
  "UNRATE",
  "INDPRO",
  "CP",
  "VIXCLS",
  "BAMLH0A0HYM2",
] as const;

const MARKET_SYMBOLS = [
  "^GSPC",
  "SPY",
  "KRE",
  "RSP",
  "IWM",
  "XLI",
  "XLP",
  "XLK",
  "XLC",
  "XLY",
  "XLF",
  "XLE",
  "XLB",
  "XLRE",
  "XLV",
  "XLU",
] as const;

const CACHE_DIR = path.resolve(process.cwd(), ".cache/time-machine");
const OUTPUT_JSON = path.resolve(process.cwd(), "data/history-v2-alpha.json");
const OUTPUT_GZ = path.resolve(process.cwd(), "data/history-v2-alpha.json.gz");

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safeFileKey(symbol: string) {
  return symbol.replace(/[^a-zA-Z0-9_-]/g, "_");
}

async function readCacheFile(filePath: string): Promise<RawSeriesPoint[] | null> {
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return normalizeSeriesPoints(parsed as RawSeriesPoint[]);
  } catch {
    return null;
  }
}

async function writeCacheFile(filePath: string, points: readonly RawSeriesPoint[]) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(points), "utf8");
}

function parseFredCsv(csvText: string): RawSeriesPoint[] {
  const lines = csvText.trim().split(/\r?\n/);
  const points: RawSeriesPoint[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line) continue;
    const commaIdx = line.indexOf(",");
    if (commaIdx <= 0) continue;
    const date = line.slice(0, commaIdx).trim();
    const rawVal = line.slice(commaIdx + 1).trim();
    if (!rawVal || rawVal === ".") continue;
    const value = Number(rawVal);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(value)) {
      points.push({ date, value });
    }
  }
  return normalizeSeriesPoints(points);
}

async function fetchFredSeries(seriesId: string, fredApiKey?: string): Promise<RawSeriesPoint[]> {
  if (fredApiKey) {
    try {
      const url = new URL("https://api.stlouisfed.org/fred/series/observations");
      url.searchParams.set("series_id", seriesId);
      url.searchParams.set("api_key", fredApiKey);
      url.searchParams.set("file_type", "json");
      url.searchParams.set("observation_start", "1998-01-01");
      url.searchParams.set("sort_order", "asc");
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(20_000),
      });
      if (response.ok) {
        const payload = (await response.json()) as {
          observations?: Array<{ date?: unknown; value?: unknown }>;
        };
        const points: RawSeriesPoint[] = [];
        for (const obs of payload.observations ?? []) {
          const date = typeof obs.date === "string" ? obs.date : "";
          const rawVal = typeof obs.value === "string" ? obs.value : String(obs.value ?? "");
          if (!rawVal || rawVal === ".") continue;
          const value = Number(rawVal);
          if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(value)) {
            points.push({ date, value });
          }
        }
        if (points.length > 0) {
          return normalizeSeriesPoints(points);
        }
      }
    } catch {
      // Fall through to public FRED graph CSV endpoint.
    }
  }

  const csvUrl = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}&cosd=1998-01-01`;
  const csvResp = await fetch(csvUrl, {
    headers: {
      Accept: "text/csv,text/plain,*/*",
      "User-Agent": "macro-environment-monitor/1.0 (historical archive)",
    },
    signal: AbortSignal.timeout(25_000),
  });
  if (!csvResp.ok) {
    throw new Error(`FRED CSV failed for ${seriesId}: HTTP ${csvResp.status}`);
  }
  const csvText = await csvResp.text();
  const parsed = parseFredCsv(csvText);
  if (parsed.length === 0) {
    throw new Error(`FRED CSV returned zero numeric points for ${seriesId}`);
  }
  return parsed;
}

interface YahooChartPayload {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{ close?: Array<number | null> }>;
        adjclose?: Array<{ adjclose?: Array<number | null> }>;
      };
    }>;
    error?: { description?: string } | null;
  };
}

function parseStooqCsv(csvText: string): RawSeriesPoint[] {
  const lines = csvText.trim().split(/\r?\n/);
  const points: RawSeriesPoint[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(",");
    if (cols.length < 5) continue;
    const date = cols[0]?.trim() ?? "";
    const close = Number(cols[4]?.trim() ?? "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(close) && date >= "1999-01-01") {
      points.push({ date, value: close });
    }
  }
  return normalizeSeriesPoints(points);
}

async function fetchMarketSeries(symbol: string): Promise<RawSeriesPoint[]> {
  const period1 = Math.floor(Date.parse("1999-01-01T00:00:00Z") / 1_000);
  const period2 = Math.floor(Date.now() / 1_000) + 86_400;
  const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${period1}&period2=${period2}&interval=1d&events=history`;

  try {
    const response = await fetch(yahooUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) {
      const payload = (await response.json()) as YahooChartPayload;
      const result = payload.chart?.result?.[0];
      const timestamps = result?.timestamp ?? [];
      const adjCloses = result?.indicators?.adjclose?.[0]?.adjclose ?? [];
      const rawCloses = result?.indicators?.quote?.[0]?.close ?? [];
      const points: RawSeriesPoint[] = [];

      for (let i = 0; i < timestamps.length; i += 1) {
        const ts = timestamps[i];
        const rawAdj = adjCloses[i];
        const rawClose = rawCloses[i];
        const val =
          typeof rawAdj === "number" && Number.isFinite(rawAdj)
            ? rawAdj
            : typeof rawClose === "number" && Number.isFinite(rawClose)
              ? rawClose
              : null;
        if (typeof ts === "number" && val !== null) {
          const date = new Date(ts * 1_000).toISOString().slice(0, 10);
          points.push({ date, value: val });
        }
      }
      if (points.length > 0) {
        return normalizeSeriesPoints(points);
      }
    }
  } catch {
    // Fall back to Stooq CSV below.
  }

  const stooqSymbol = symbol === "^GSPC" ? "^spx" : `${symbol.toLowerCase()}.us`;
  const stooqUrl = `https://stooq.com/q/d/l/?s=${encodeURIComponent(stooqSymbol)}&i=d`;
  const stooqResp = await fetch(stooqUrl, {
    headers: {
      Accept: "text/csv,text/plain,*/*",
      "User-Agent": "macro-environment-monitor/1.0 (historical archive)",
    },
    signal: AbortSignal.timeout(25_000),
  });
  if (!stooqResp.ok) {
    throw new Error(`Market fetch failed for ${symbol}: Stooq HTTP ${stooqResp.status}`);
  }
  const parsed = parseStooqCsv(await stooqResp.text());
  if (parsed.length === 0) {
    throw new Error(`Market fetch returned zero rows for ${symbol}`);
  }
  return parsed;
}

async function loadOrFetchSeries(
  kind: "fred" | "market",
  id: string,
  shouldFetch: boolean,
  forceRefresh: boolean,
  fredApiKey?: string,
): Promise<RawSeriesPoint[]> {
  const cachePath = path.join(CACHE_DIR, `${kind}-${safeFileKey(id)}.json`);
  if (!forceRefresh) {
    const cached = await readCacheFile(cachePath);
    if (cached && cached.length > 0) {
      return cached;
    }
  }

  if (!shouldFetch) {
    throw new Error(
      `Missing cached series ${kind}:${id} at ${cachePath}. Run with --fetch to download public historical data.`,
    );
  }

  await sleep(160);
  const points =
    kind === "fred"
      ? await fetchFredSeries(id, fredApiKey)
      : await fetchMarketSeries(id);
  await writeCacheFile(cachePath, points);
  console.log(`Fetched ${kind}:${id} (${points.length} obs, ${points[0]?.date} -> ${points.at(-1)?.date})`);
  return points;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const shouldFetch = args.has("--fetch");
  const forceRefresh = args.has("--refresh");
  const fredApiKey = process.env.FRED_API_KEY;

  await mkdir(CACHE_DIR, { recursive: true });
  await mkdir(path.dirname(OUTPUT_JSON), { recursive: true });

  const bundle: RawHistoricalBundle = { fred: {}, market: {} };

  for (const id of FRED_SERIES) {
    bundle.fred[id] = await loadOrFetchSeries(
      "fred",
      id,
      shouldFetch || forceRefresh,
      forceRefresh,
      fredApiKey,
    );
  }

  for (const symbol of MARKET_SYMBOLS) {
    bundle.market[symbol] = await loadOrFetchSeries(
      "market",
      symbol,
      shouldFetch || forceRefresh,
      forceRefresh,
    );
  }

  const dataset = buildTimeMachineDataset(bundle);
  const jsonString = JSON.stringify(dataset);
  const gzBuffer = gzipSync(Buffer.from(jsonString, "utf8"), { level: 9 });

  await writeFile(OUTPUT_JSON, jsonString, "utf8");
  await writeFile(OUTPUT_GZ, gzBuffer);

  const latest = dataset.snapshots.at(-1);
  console.log(
    [
      `Built Macro Time Machine archive: ${dataset.weekCount} weeks (${dataset.startDate} -> ${dataset.endDate})`,
      `JSON size: ${(Buffer.byteLength(jsonString, "utf8") / 1024).toFixed(1)} KB | Gzipped: ${(gzBuffer.byteLength / 1024).toFixed(1)} KB`,
      `Latest week ${latest?.weekEndDate}: score=${latest?.score.composite} (${latest?.score.zone}), coverage=${latest?.score.availableInputs}/${latest?.score.expectedInputs}`,
    ].join("\n"),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
