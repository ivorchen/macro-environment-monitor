import { describe, expect, it } from "vitest";
import type { SnapshotInputs } from "./types";
import { selectWhatIfBaseline } from "./what-if-baseline";

describe("What-If card baseline", () => {
  const historical = { weekEndDate: "2008-10-10", inputs: {} as SnapshotInputs };
  const live = { date: "2026-11-29", inputs: {} as SnapshotInputs };
  it("uses the generation date of the live inputs with a historical playhead", () => {
    expect(selectWhatIfBaseline("live", historical, live)).toEqual({ ...live, source: "live" });
  });
  it("uses the replay week when selected or when live inputs are unavailable", () => {
    const expected = { source: "replay", date: historical.weekEndDate, inputs: historical.inputs };
    expect(selectWhatIfBaseline("week", historical, live)).toEqual(expected);
    expect(selectWhatIfBaseline("live", historical, null)).toEqual(expected);
  });
});
