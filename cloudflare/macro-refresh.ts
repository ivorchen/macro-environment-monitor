import type { IndicatorDataCache } from "../lib/data/cache";
import { loadIndicatorReadings } from "../lib/data/load-readings";
import { loadNfciYtd } from "../lib/data/nfci";
import { createFreshnessMonitor, needsRetry, retryDelayMs, statusFor,
  type HealthResult, type HealthSnapshot } from "../lib/data/refresh-health.mjs";
import type { IndicatorReading } from "../lib/data/types";

const INDICATORS = "/api/indicators";
const NFCI = "/api/financial-conditions/nfci";
const CRON_INTERVAL_MS = 15 * 60_000;
// The round trip survives Workers changing or reusing isolates between ticks.
export const REFRESH_KEY = "macro-refresh:cron:v1";
const STATE_TTL_SECONDS = 2 * 24 * 60 * 60;

type EndpointState = { failures: number; nextAt: number };
type SavedState = {
  scheduledAt: number;
  incidents: HealthSnapshot;
  endpoints: Partial<Record<string, EndpointState>>;
};
export type ProviderKeys = {
  FRED_API_KEY?: string;
  BLS_API_KEY?: string;
  BEA_API_KEY?: string;
  CENSUS_API_KEY?: string;
};

function row(id: string, reading: Pick<IndicatorReading, "freshness" | "lastKnown" | "observationDate" | "errorCode">) {
  return { id, status: statusFor(reading), observationDate: reading.observationDate,
    ...(reading.errorCode ? { errorCode: reading.errorCode } : {}) };
}

export async function refreshMacroData(options: {
  cache: IndicatorDataCache;
  keys: ProviderKeys;
  scheduledAt: number;
  fetcher?: typeof fetch;
  log?: (entry: Record<string, unknown>) => void;
}) {
  const { cache, keys, scheduledAt, fetcher, log = logEvent } = options;
  const previous = await cache.get<SavedState>(REFRESH_KEY);
  // KV is eventually consistent; this guard and incident dedupe are best effort.
  if (previous && previous.scheduledAt >= scheduledAt) return;
  const monitor = createFreshnessMonitor(previous?.incidents);
  const endpoints = { ...previous?.endpoints };
  const now = new Date(scheduledAt);
  const tasks = [
    [INDICATORS, async () => {
      const { readings } = await loadIndicatorReadings({
        cache, fetcher, now,
        fredApiKey: keys.FRED_API_KEY, blsApiKey: keys.BLS_API_KEY,
        beaApiKey: keys.BEA_API_KEY, censusApiKey: keys.CENSUS_API_KEY,
      });
      return readings.map((reading) => row(reading.id, reading));
    }],
    [NFCI, async () => {
      const reading = await loadNfciYtd({ cache, fetcher, now, fredApiKey: keys.FRED_API_KEY });
      return [row("NFCI", reading)];
    }],
  ] as const;
  const results = await Promise.all(tasks.map(async ([path, load]): Promise<HealthResult | null> => {
    if (scheduledAt < (endpoints[path]?.nextAt ?? 0)) return null;
    try {
      const readings = await load();
      return readings.length ? { path, readings } : { path, error: "empty-payload" };
    } catch {
      return { path, error: "loader-failed" };
    }
  }));
  for (const result of results) {
    if (!result) continue;
    const failures = needsRetry([result]) ? Math.min((endpoints[result.path]?.failures ?? 0) + 1, 5) : 0;
    endpoints[result.path] = { failures, nextAt: scheduledAt + Math.max(CRON_INTERVAL_MS, retryDelayMs(failures)) };
  }
  const events = monitor(results.filter((result) => result !== null));
  await cache.set(REFRESH_KEY, { scheduledAt, incidents: monitor.snapshot(), endpoints }, STATE_TTL_SECONDS);
  for (const event of events) log({ at: now.toISOString(), ...event });
}

function logEvent(entry: Record<string, unknown>) {
  const log = entry.event === "macro_refresh_alert" ? console.warn : console.info;
  log(JSON.stringify(entry));
}
