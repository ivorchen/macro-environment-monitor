import { describe, expect, it } from "vitest";

import type { WeeklyMacroSnapshot } from "./time-machine/types";
import { isoWeekKey, priorIsoWeekKey, selectPriorWeekBaseline } from "./weekly-baseline";

function snapshot(weekEndDate: string, composite: number, rates: number): WeeklyMacroSnapshot {
  const pillar = (score: number) => ({
    score,
    weight: 10,
    contribution: null,
    exactContribution: null,
    availableCount: 1,
    expectedCount: 1,
    observationDate: weekEndDate,
    usedInputIds: [],
  });
  return {
    weekEndDate,
    inputs: {} as unknown as WeeklyMacroSnapshot["inputs"],
    score: {
      composite,
      exactComposite: composite,
      zone: "mixed",
      coverage: 100,
      availableInputs: 16,
      expectedInputs: 16,
      missingKeys: [],
      pillars: {
        liquidity: pillar(58),
        rates: pillar(rates),
        inflation: pillar(50),
        growth: pillar(63),
        labor: pillar(63),
        credit: pillar(67),
        earnings: pillar(100),
        breadth: pillar(51),
        positioning: pillar(20),
      },
    },
    marketContext: {} as unknown as WeeklyMacroSnapshot["marketContext"],
  };
}

describe("weekly baseline helpers", () => {
  it("computes ISO week keys including the prior week and year rollover", () => {
    expect(isoWeekKey(new Date("2026-11-29T03:00:00Z"))).toBe("2026-W48");
    expect(priorIsoWeekKey(new Date("2026-11-29T03:00:00Z"))).toBe("2026-W47");
    expect(isoWeekKey(new Date("2026-01-01T12:00:00Z"))).toBe("2026-W01");
    expect(priorIsoWeekKey(new Date("2026-01-03T12:00:00Z"))).toBe("2025-W52");
  });

  it("selects the prior Friday snapshot rather than the latest week", () => {
    const snapshots = [
      snapshot("2026-11-13", 61, 33),
      snapshot("2026-11-20", 55, 35),
      snapshot("2026-11-27", 57, 35),
    ];
    const baseline = selectPriorWeekBaseline(snapshots, new Date("2026-11-29T03:00:00Z"));
    expect(baseline?.weekEndDate).toBe("2026-11-20");
    expect(baseline?.score).toBe(55);
    expect(baseline?.pillars.positioning).toBe(20);
    expect(baseline?.pillars.rates).toBe(35);
  });

  it("does not use a non-prior-week snapshot as a fallback", () => {
    const snapshots = [snapshot("2026-11-26", 50, 30), snapshot("2026-11-27", 57, 35)];
    const baseline = selectPriorWeekBaseline(snapshots, new Date("2026-11-28T12:00:00Z"));
    expect(baseline).toBeUndefined();
  });

  it("uses the prior ISO week on Monday even when it is less than five days old", () => {
    const snapshots = [snapshot("2026-11-27", 57, 35), snapshot("2026-11-20", 55, 35)];
    const baseline = selectPriorWeekBaseline(snapshots, new Date("2026-11-30T12:00:00Z"));
    expect(baseline?.weekEndDate).toBe("2026-11-27");
  });

  it("leaves the baseline unavailable when the archive is too old", () => {
    expect(selectPriorWeekBaseline([snapshot("2026-11-27", 57, 35)], new Date("2027-01-15"))).toBeUndefined();
  });
});
