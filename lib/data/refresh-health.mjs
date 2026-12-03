const POLL_MS = 15 * 60_000;
const RETRY_MS = 60_000;
const MAX_BACKOFF_MS = 2 * 60 * 60_000;

export function statusFor(reading) {
  if (reading.errorCode === "configuration-required") return "configuration-required";
  if (reading.lastKnown === true) return "last-known";
  if (reading.freshness === "stale") return "overdue";
  if (reading.freshness === "unavailable") return "unavailable";
  if (reading.freshness === "fresh") return "fresh";
  throw new Error("Invalid freshness state");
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

// Track incidents across consecutive polls: warn once after two consecutive checks,
// report recovery once, and do not infer recovery when an endpoint fails.
export function createFreshnessMonitor(initial = []) {
  const active = new Map(initial);
  const monitor = (results) => {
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
  monitor.snapshot = () => [...active];
  return monitor;
}
