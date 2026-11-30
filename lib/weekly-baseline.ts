import type { RiskScoreComponent, WeeklyRiskBaseline } from "./risk-score";
import type { WeeklyMacroSnapshot } from "./time-machine/types";

const DAY_MS = 24 * 60 * 60 * 1_000;
const MIN_BASELINE_AGE_DAYS = 5;
const PILLAR_IDS: ReadonlyArray<RiskScoreComponent["id"]> = [
  "liquidity",
  "rates",
  "inflation",
  "labor",
  "credit",
  "breadth",
  "growth",
  "earnings",
  "positioning",
];

export function isoWeekKey(date: Date): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function priorIsoWeekKey(date: Date): string {
  return isoWeekKey(new Date(date.getTime() - 7 * DAY_MS));
}

function toBaseline(snapshot: WeeklyMacroSnapshot): WeeklyRiskBaseline {
  const pillars: WeeklyRiskBaseline["pillars"] = {};
  for (const id of PILLAR_IDS) {
    pillars[id] = snapshot.score.pillars[id]?.score ?? null;
  }
  return {
    weekEndDate: snapshot.weekEndDate,
    score: snapshot.score.composite,
    pillars,
  };
}

export function selectPriorWeekBaseline(
  snapshots: readonly WeeklyMacroSnapshot[],
  now: Date,
): WeeklyRiskBaseline | undefined {
  if (!snapshots.length) return undefined;
  const cutoff = now.getTime() - MIN_BASELINE_AGE_DAYS * DAY_MS;
  let selected: WeeklyMacroSnapshot | undefined;
  for (const snapshot of snapshots) {
    const time = Date.parse(`${snapshot.weekEndDate}T00:00:00Z`);
    if (!Number.isNaN(time) && time <= cutoff) selected = snapshot;
  }
  const chosen = selected ?? snapshots.at(-2);
  return chosen ? toBaseline(chosen) : undefined;
}
