import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

import { createFreshnessMonitor, needsRetry, retryDelayMs, statusFor } from "../lib/data/refresh-health.mjs";

export { createFreshnessMonitor, needsRetry, retryDelayMs };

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
