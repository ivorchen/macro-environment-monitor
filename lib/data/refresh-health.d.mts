import type { IndicatorReading } from "./types";

type Status = "configuration-required" | "last-known" | "overdue" | "unavailable" | "fresh";
type Row = { id: string; status: Status; observationDate: string | null; errorCode?: IndicatorReading["errorCode"] };
export type HealthResult = { path: string } & ({ error: string } | { readings: Row[] });
export type HealthSnapshot = Array<[string, { status: Status | "endpoint-failed"; count: number }]>;
type HealthEvent = { event: "macro_refresh_alert" | "macro_refresh_recovered"; path: string;
  status?: Status | "endpoint-failed"; id?: string; observationDate?: string | null; error?: string };

export function statusFor(reading: Pick<IndicatorReading, "freshness" | "lastKnown" | "errorCode">): Status;
export function needsRetry(results: HealthResult[]): boolean;
export function retryDelayMs(consecutiveFailures: number): number;
export function createFreshnessMonitor(initial?: HealthSnapshot):
  ((results: HealthResult[]) => HealthEvent[]) & { snapshot(): HealthSnapshot };
