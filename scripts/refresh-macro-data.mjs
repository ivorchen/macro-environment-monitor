import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const POLL_MS = 15 * 60_000;
const RETRY_MS = 60_000;
const MAX_BACKOFF_MS = 2 * 60 * 60_000;
const REQUEST_TIMEOUT_MS = 30_000;

const endpoints = [
  {
    path: "/api/indicators",
    readings: (payload) => Array.isArray(payload?.readings) ? payload.readings : [],
  },
  {
    path: "/api/financial-conditions/nfci",
    readings: (payload) => payload?.seriesId === "NFCI" ? [{ ...payload, id: "NFCI" }] : [],
  },
];

function statusFor(reading) {
  if (reading.errorCode === "configuration-required") return "configuration-required";
  if (reading.lastKnown === true) return "last-known";
  if (reading.freshness === "stale") return "overdue";
  if (reading.freshness === "unavailable") return "unavailable";
  if (reading.freshness === "fresh") return "fresh";
  throw new Error("Invalid freshness state");
}

async function pollEndpoint(baseUrl, { path, readings }, { fetcher = fetch, signal } = {}) {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const requestSignal = signal ? AbortSignal.any([timeout, signal]) : timeout;
  try {
    const response = await fetcher(new URL(path, baseUrl), {
      cache: "no-store",
      redirect: "error",
      signal: requestSignal,
    });
    if (!response.ok) return { path, error: "http-" + response.status };
    const rows = readings(await response.json());
    if (!rows.length) return { path, error: "empty-payload" };
    return {
      path,
      readings: rows.map((reading) => {
        if (typeof reading?.id !== "string" || !reading.id) throw new Error("Missing reading ID");
        return {
          id: reading.id,
          status: statusFor(reading),
          observationDate: reading.observationDate ?? null,
          ...(reading.errorCode ? { errorCode: reading.errorCode } : {}),
        };
      }),
    };
  } catch {
    return { path, error: requestSignal.aborted ? "request-aborted" : "request-or-payload-failed" };
  }
}

export async function pollMacroData(baseUrl, options) {
  return Promise.all(endpoints.map((endpoint) => pollEndpoint(baseUrl, endpoint, options)));
}

export function needsRetry(results) {
  return results.some((result) => result.error || result.readings.some(
    ({ status }) => status === "unavailable" || status === "last-known",
  ));
}

export function retryDelayMs(consecutiveFailures) {
  if (consecutiveFailures === 0) return POLL_MS;
  if (consecutiveFailures === 1) return RETRY_MS;
  return Math.min(POLL_MS * 2 ** Math.min(consecutiveFailures - 2, 3), MAX_BACKOFF_MS);
}

// Keep per-process incident state: warn once after two consecutive checks,
// report recovery once, and do not infer recovery when an endpoint fails.
export function createFreshnessMonitor() {
  const active = new Map();
  return (results) => {
    const events = [];
    function update(key, details, status) {
      const previous = active.get(key);
      if (status === "fresh") {
        if (previous?.count >= 2) events.push({ event: "macro_refresh_recovered", ...details });
        active.delete(key);
        return;
      }
      const count = previous?.status === status ? Math.min(previous.count + 1, 3) : 1;
      active.set(key, { status, count });
      if (count === 2) events.push({ event: "macro_refresh_alert", status, ...details });
    }
    for (const result of results) {
      const { path } = result;
      update(path, { path, ...(result.error ? { error: result.error } : {}) }, result.error ? "endpoint-failed" : "fresh");
      if (result.error) continue;
      const seen = new Set();
      for (const { status, ...details } of result.readings) {
        const key = path + ":" + details.id;
        seen.add(key);
        update(key, { path, ...details }, status);
      }
      // An omitted optional series is not recovery or a new incident.
      for (const key of active.keys()) {
        if (key.startsWith(path + ":") && !seen.has(key)) active.delete(key);
      }
    }
    return events;
  };
}

async function main() {
  const baseUrl = new URL(process.env.MACRO_REFRESH_APP_URL ?? "http://127.0.0.1:3000");
  const stop = new AbortController();
  for (const name of ["SIGINT", "SIGTERM"]) process.once(name, () => stop.abort());
  const monitor = createFreshnessMonitor();
  await Promise.all(endpoints.map(async (endpoint) => {
    let consecutiveFailures = 0;
    while (!stop.signal.aborted) {
      const result = await pollEndpoint(baseUrl, endpoint, { signal: stop.signal });
      if (stop.signal.aborted) break;
      for (const event of monitor([result])) {
        const log = event.event === "macro_refresh_alert" ? console.warn : console.info;
        log(JSON.stringify({ at: new Date().toISOString(), ...event }));
      }
      consecutiveFailures = needsRetry([result]) ? consecutiveFailures + 1 : 0;
      try {
        await sleep(retryDelayMs(consecutiveFailures), undefined, { signal: stop.signal });
      } catch (error) {
        if (!stop.signal.aborted) throw error;
      }
    }
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
