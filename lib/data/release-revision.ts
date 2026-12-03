import { loadCachedProvider, type CacheBackend, type CacheResultStatus, type IndicatorDataCache } from "./cache";

export type ReleaseRevisionKey = "payrolls" | "core-cpi";
export type ReleaseRevisionStatus = "ready" | "unavailable";

export type ReleaseRevisionValue = {
  releaseDate: string;
  observationDate: string;
  value: number;
  unit: string;
};

export type ReleaseRevisionSeries = {
  id: ReleaseRevisionKey;
  label: string;
  seriesId: string;
  releaseName: string;
  sourceUrl: string;
  status: ReleaseRevisionStatus;
  latest: ReleaseRevisionValue | null;
  prior: ReleaseRevisionValue | null;
  revisedPriorValue: number | null;
  revision: number | null;
  revisionObservationDate: string | null;
  releaseIsRevisionOnly: boolean | null;
  errorMessage?: string;
};

export type ReleaseRevisionResponse = {
  generatedAt: string;
  status: ReleaseRevisionStatus;
  source: "FRED";
  sourceUrl: string;
  series: ReleaseRevisionSeries[];
  cache: { backend: CacheBackend | "none"; status: CacheResultStatus };
  errorMessage?: string;
};

type Observation = { date: string; value: string };
type FredResponse = { observations?: Observation[]; vintage_dates?: string[]; error_message?: string };

type SeriesConfig = {
  id: ReleaseRevisionKey;
  label: string;
  seriesId: string;
  releaseName: string;
  unit: string;
  sourceUrl: string;
  metric: "period-change" | "year-over-year-percent" | "month-over-month-percent";
};

export const RELEASE_REVISION_SERIES: readonly SeriesConfig[] = [
  {
    id: "payrolls",
    label: "Payrolls",
    seriesId: "PAYEMS",
    releaseName: "Employment Situation",
    unit: "thousands of persons",
    sourceUrl: "https://fred.stlouisfed.org/series/PAYEMS",
    metric: "period-change",
  },
  {
    id: "core-cpi",
    label: "Core CPI",
    seriesId: "CPILFESL",
    releaseName: "Consumer Price Index",
    unit: "12-month percent change",
    sourceUrl: "https://fred.stlouisfed.org/series/CPILFESL",
    metric: "year-over-year-percent",
  },
];

const FRED_VINTAGE_DATES_URL = "https://api.stlouisfed.org/fred/series/vintagedates";
const FRED_OBSERVATIONS_URL = "https://api.stlouisfed.org/fred/series/observations";
const FRED_SOURCE_URL = "https://fred.stlouisfed.org/";
const FRED_REALTIME_MAX = "9999-12-31";
const CACHE_TTL_SECONDS = 6 * 60 * 60;

function numericObservations(rows: readonly Observation[]) {
  return rows
    .filter((row) => row.value !== "." && Number.isFinite(Number(row.value)))
    .sort((left, right) => left.date.localeCompare(right.date));
}

function monthShift(date: string, months: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCMonth(value.getUTCMonth() + months);
  return value.toISOString().slice(0, 7);
}

function metricAt(config: Pick<SeriesConfig, "metric">, observations: readonly Observation[], observationDate: string) {
  const byDate = new Map(numericObservations(observations).map((row) => [row.date, Number(row.value)]));
  const current = byDate.get(observationDate);
  if (current === undefined) return null;
  if (config.metric === "period-change") {
    // Monthly FRED observations are period-end dates; use the preceding row when the day differs.
    const previous = [...byDate.entries()].filter(([date]) => date.slice(0, 7) === monthShift(observationDate, -1)).at(-1)?.[1];
    return previous === undefined ? null : current - previous;
  }
  if (config.metric === "month-over-month-percent") {
    const previous = [...byDate.entries()].filter(([date]) => date.slice(0, 7) === monthShift(observationDate, -1)).at(-1)?.[1];
    return previous === undefined || previous === 0 ? null : (current / previous - 1) * 100;
  }
  const previousYear = byDate.get(`${monthShift(observationDate, -12)}-${observationDate.slice(8, 10)}`)
    ?? [...byDate.entries()].find(([date]) => date.slice(0, 7) === monthShift(observationDate, -12))?.[1];
  return previousYear === undefined || previousYear === 0 ? null : (current / previousYear - 1) * 100;
}

export function calculateReleaseRevision(input: {
  config: Pick<SeriesConfig, "id" | "metric" | "unit">;
  latestReleaseDate: string;
  latestObservations: readonly Observation[];
  priorReleaseDate: string;
  priorObservations: readonly Observation[];
}): { latest: ReleaseRevisionValue; prior: ReleaseRevisionValue; revisedPriorValue: number; revision: number; revisionObservationDate: string } | null {
  const latestRows = numericObservations(input.latestObservations);
  const latestObservation = latestRows.at(-1);
  if (!latestObservation) return null;
  const computeFor = (metric: SeriesConfig["metric"], unit: string) => {
    const latestValue = metricAt({ metric }, input.latestObservations, latestObservation.date);
    if (latestValue === null) return null;
    // A release may add a new period, or may only revise an existing one. Compare
    // the newest observation that both vintages can actually calculate.
    const priorDates = new Set(numericObservations(input.priorObservations).map((row) => row.date));
    const revisionObservationDate = latestRows
      .slice()
      .reverse()
      .map((row) => row.date)
      .find((date) => priorDates.has(date)
        && metricAt({ metric }, input.latestObservations, date) !== null
        && metricAt({ metric }, input.priorObservations, date) !== null);
    if (!revisionObservationDate) return null;
    const revisedPriorValue = metricAt({ metric }, input.latestObservations, revisionObservationDate);
    const priorValue = metricAt({ metric }, input.priorObservations, revisionObservationDate);
    if (revisedPriorValue === null || priorValue === null) return null;
    return {
      latest: { releaseDate: input.latestReleaseDate, observationDate: latestObservation.date, value: latestValue, unit },
      prior: { releaseDate: input.priorReleaseDate, observationDate: revisionObservationDate, value: priorValue, unit },
      revisedPriorValue,
      revision: revisedPriorValue - priorValue,
      revisionObservationDate,
    };
  };

  const primary = computeFor(input.config.metric, input.config.unit);
  if (primary) return primary;
  if (input.config.metric === "year-over-year-percent") {
    return computeFor("month-over-month-percent", "1-month percent change");
  }
  return null;
}

async function fredJson(fetcher: typeof fetch, url: URL) {
  const response = await fetcher(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8_000) });
  const payload = await response.json() as FredResponse;
  if (!response.ok) throw new Error(payload.error_message || `FRED returned ${response.status}`);
  return payload;
}

async function releaseDates(config: SeriesConfig, apiKey: string, fetcher: typeof fetch) {
  const url = new URL(FRED_VINTAGE_DATES_URL);
  url.searchParams.set("api_key", apiKey); url.searchParams.set("file_type", "json");
  url.searchParams.set("series_id", config.seriesId); url.searchParams.set("realtime_start", "2000-01-01");
  url.searchParams.set("realtime_end", FRED_REALTIME_MAX); url.searchParams.set("sort_order", "desc"); url.searchParams.set("limit", "24");
  const payload = await fredJson(fetcher, url);
  return (payload.vintage_dates ?? []).filter((date): date is string => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort((a, b) => b.localeCompare(a));
}

async function observationsAt(config: SeriesConfig, vintageDate: string, apiKey: string, fetcher: typeof fetch) {
  const url = new URL(FRED_OBSERVATIONS_URL);
  url.searchParams.set("api_key", apiKey); url.searchParams.set("file_type", "json"); url.searchParams.set("series_id", config.seriesId);
  url.searchParams.set("realtime_start", vintageDate); url.searchParams.set("realtime_end", vintageDate); url.searchParams.set("observation_start", "2000-01-01"); url.searchParams.set("sort_order", "asc");
  const payload = await fredJson(fetcher, url);
  return numericObservations(payload.observations ?? []);
}

async function loadSeries(config: SeriesConfig, apiKey: string, fetcher: typeof fetch): Promise<ReleaseRevisionSeries> {
  try {
    const dates = await releaseDates(config, apiKey, fetcher);
    let latest: { date: string; observations: Observation[] } | null = null;
    let prior: { date: string; observations: Observation[] } | null = null;
    for (const date of dates) {
      const observations = await observationsAt(config, date, apiKey, fetcher);
      if (!latest && observations.length) { latest = { date, observations }; continue; }
      if (latest && observations.length) { prior = { date, observations }; break; }
    }
    if (!latest || !prior) throw new Error("FRED did not return two usable release vintages.");
    const comparison = calculateReleaseRevision({ config, latestReleaseDate: latest.date, latestObservations: latest.observations, priorReleaseDate: prior.date, priorObservations: prior.observations });
    if (!comparison) throw new Error("FRED vintages did not contain comparable periods.");
    const priorLatestObservationDate = numericObservations(prior.observations).at(-1)?.date;
    return { ...config, status: "ready", latest: comparison.latest, prior: comparison.prior, revisedPriorValue: comparison.revisedPriorValue, revision: comparison.revision, revisionObservationDate: comparison.revisionObservationDate, releaseIsRevisionOnly: priorLatestObservationDate === comparison.latest.observationDate };
  } catch (error) {
    return { ...config, status: "unavailable", latest: null, prior: null, revisedPriorValue: null, revision: null, revisionObservationDate: null, releaseIsRevisionOnly: null, errorMessage: error instanceof Error ? error.message : "FRED release revision request failed." };
  }
}

export async function loadReleaseRevisions(options: { apiKey?: string; cache?: IndicatorDataCache; fetcher?: typeof fetch; now?: Date } = {}): Promise<ReleaseRevisionResponse> {
  const now = options.now ?? new Date();
  const apiKey = options.apiKey ?? process.env.FRED_API_KEY;
  const base = { generatedAt: now.toISOString(), source: "FRED" as const, sourceUrl: FRED_SOURCE_URL };
  if (!apiKey) return { ...base, status: "unavailable", series: RELEASE_REVISION_SERIES.map((config) => ({ ...config, status: "unavailable", latest: null, prior: null, revisedPriorValue: null, revision: null, revisionObservationDate: null, releaseIsRevisionOnly: null, errorMessage: "Add FRED_API_KEY to enable release and revision tracking." })), cache: { backend: options.cache?.backend ?? "none", status: "bypass" } };
  const result = await loadCachedProvider({ cache: options.cache, cacheKey: "release-revisions:fred:v1", ttlSeconds: CACHE_TTL_SECONDS, loader: async () => {
    const series = await Promise.all(RELEASE_REVISION_SERIES.map((config) => loadSeries(config, apiKey, options.fetcher ?? fetch)));
    return { ...base, status: series.every((item) => item.status === "ready") ? "ready" as const : "unavailable" as const, series, errorMessage: series.every((item) => item.status === "ready") ? undefined : "One or more FRED release revision series are unavailable." };
  }, shouldCache: (value) => value.status === "ready" });
  return { ...result.value, cache: { backend: options.cache?.backend ?? "none", status: result.status } };
}
