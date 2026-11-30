import { describe, expect, it } from "vitest";

import { findHistoricalAnalogs } from "./analog-matcher";
import {
  TIME_MACHINE_INPUT_KEYS,
  TIME_MACHINE_PILLAR_IDS,
  type PillarDistributionStats,
  type SnapshotInputs,
  type SnapshotScoreSummary,
  type TimeMachinePillarId,
  type WeeklyMacroSnapshot,
} from "./types";

function makeStats(): PillarDistributionStats {
  const stats = {} as PillarDistributionStats;
  for (const id of TIME_MACHINE_PILLAR_IDS) {
    stats[id] = { mean: 50, std: 20, count: 1000 };
  }
  return stats;
}

function emptyInputs(): SnapshotInputs {
  const inputs = {} as SnapshotInputs;
  for (const key of TIME_MACHINE_INPUT_KEYS) {
    inputs[key] = {
      value: null,
      observationDate: null,
      effectiveAvailableDate: null,
      lagAdjusted: false,
      seriesId: key,
    };
  }
  return inputs;
}

function makePillars(
  scores: Partial<Record<TimeMachinePillarId, number | null>>,
): SnapshotScoreSummary["pillars"] {
  const pillars = {} as SnapshotScoreSummary["pillars"];
  for (const id of TIME_MACHINE_PILLAR_IDS) {
    const score = scores[id] === undefined ? 50 : scores[id]!;
    pillars[id] = {
      score,
      weight: id === "liquidity" || id === "rates" ? 15 : 10,
      contribution: null,
      exactContribution: null,
      availableCount: score === null ? 0 : 1,
      expectedCount: 1,
      observationDate: "2020-01-01",
      usedInputIds: [],
    };
  }
  return pillars;
}

function makeSnapshot(
  weekEndDate: string,
  scores: Partial<Record<TimeMachinePillarId, number | null>>,
): WeeklyMacroSnapshot {
  const pillars = makePillars(scores);
  return {
    weekEndDate,
    inputs: emptyInputs(),
    score: {
      composite: 50,
      exactComposite: 50,
      zone: "mixed",
      coverage: 100,
      availableInputs: 16,
      expectedInputs: 16,
      missingKeys: [],
      pillars,
    },
    marketContext: {
      spxClose: 3000,
      spxDrawdownPct: -5,
      fwdReturn3mPct: 4,
      fwdReturn6mPct: 8,
      fwdReturn12mPct: 14,
      topSector3m: null,
      worstSector3m: null,
      sectorRel20d: {
        XLK: null, XLC: null, XLY: null, XLF: null, XLI: null,
        XLE: null, XLB: null, XLRE: null, XLV: null, XLP: null, XLU: null,
      },
    },
  };
}

describe("masked historical analog matcher", () => {
  it("enforces +-26 week NMS de-clustering and minimum pillar overlap", () => {
    const stats = makeStats();
    const query = makePillars({
      liquidity: 15, rates: 25, inflation: 45, growth: 18, labor: 20, credit: 14, earnings: 22, breadth: 20, positioning: 15,
    });

    const snapshots: WeeklyMacroSnapshot[] = [
      // Cluster of 3 consecutive weeks in Oct 2008
      makeSnapshot("2008-10-10", { liquidity: 16, rates: 24, inflation: 44, growth: 19, labor: 22, credit: 15, earnings: 23, breadth: 21, positioning: 16 }),
      makeSnapshot("2008-10-17", { liquidity: 15, rates: 25, inflation: 45, growth: 18, labor: 20, credit: 14, earnings: 22, breadth: 20, positioning: 15 }),
      makeSnapshot("2008-10-24", { liquidity: 17, rates: 26, inflation: 46, growth: 20, labor: 21, credit: 16, earnings: 24, breadth: 22, positioning: 17 }),
      // Too few overlapping pillars (< 6) -> must be excluded
      makeSnapshot("2001-09-21", {
        liquidity: 15, rates: 25, inflation: null, growth: null, labor: null, credit: null, earnings: 22, breadth: 20, positioning: 15,
      }),
      // Partial pre-2010 coverage (>= 6 overlapping pillars) -> must be included
      makeSnapshot("2002-07-19", {
        liquidity: 22, rates: 32, inflation: 52, growth: 26, labor: 28, credit: null, earnings: 28, breadth: 25, positioning: 20,
      }),
      // Calm 2017 week -> far away
      makeSnapshot("2017-07-14", {
        liquidity: 85, rates: 72, inflation: 80, growth: 84, labor: 82, credit: 88, earnings: 80, breadth: 78, positioning: 84,
      }),
      // 2020 COVID stress -> second distinct episode
      makeSnapshot("2020-03-20", {
        liquidity: 20, rates: 30, inflation: 55, growth: 25, labor: 30, credit: 18, earnings: 28, breadth: 22, positioning: 14,
      }),
    ];

    const analogs = findHistoricalAnalogs({
      queryPillars: query,
      snapshots,
      pillarStats: stats,
      topK: 5,
      minOverlap: 6,
      exclusionWeeks: 26,
    });

    // Only 3 distinct clusters qualify (2008-10-17, 2020-03-20, 2002-07-19, 2017-07-14)
    expect(analogs.map((a) => a.snapshot.weekEndDate)).toEqual([
      "2008-10-17",
      "2020-03-20",
      "2002-07-19",
      "2017-07-14",
    ]);
    expect(analogs[0].similarityPct).toBe(100);
    expect(analogs[2].overlappingPillars).toBe(8);
    expect(analogs.some((a) => a.snapshot.weekEndDate === "2001-09-21")).toBe(false);
  });

  it("searches 1400 snapshots in under 3ms", () => {
    const stats = makeStats();
    const query = makePillars({ liquidity: 30, rates: 35, credit: 25 });
    const baseMs = Date.parse("2000-01-07T00:00:00Z");
    const snapshots = Array.from({ length: 1400 }, (_, i) => {
      const date = new Date(baseMs + i * 7 * 86_400_000).toISOString().slice(0, 10);
      return makeSnapshot(date, { liquidity: (i * 7) % 100, rates: (i * 11) % 100 });
    });

    // Warm up JIT once, then measure steady-state interactive slider cost
    findHistoricalAnalogs({ queryPillars: query, snapshots, pillarStats: stats, topK: 5 });

    const start = performance.now();
    const iterations = 10;
    let matches = findHistoricalAnalogs({
      queryPillars: query,
      snapshots,
      pillarStats: stats,
      topK: 5,
    });
    for (let i = 1; i < iterations; i += 1) {
      matches = findHistoricalAnalogs({
        queryPillars: query,
        snapshots,
        pillarStats: stats,
        topK: 5,
      });
    }
    const elapsedPerCall = (performance.now() - start) / iterations;
    expect(matches).toHaveLength(5);
    expect(elapsedPerCall).toBeLessThan(3);
  });
});
