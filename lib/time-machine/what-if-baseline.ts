import type { SnapshotInputs, WeeklyMacroSnapshot } from "./types";

export function selectWhatIfBaseline(
  mode: "live" | "week",
  snapshot: Pick<WeeklyMacroSnapshot, "inputs" | "weekEndDate">,
  live: { inputs: SnapshotInputs; date: string } | null,
) {
  if (mode === "live" && live) return { ...live, source: "live" as const };
  return { inputs: snapshot.inputs, date: snapshot.weekEndDate, source: "replay" as const };
}
