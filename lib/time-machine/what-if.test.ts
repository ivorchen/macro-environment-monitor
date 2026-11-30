import { describe, expect, it } from "vitest";

import { scoreFromSnapshotInputs } from "./scorer-adapter";
import { TIME_MACHINE_INPUT_KEYS, type SnapshotInputs } from "./types";
import { evaluateWhatIf, SHOCK_PRESETS } from "./what-if";

function makeFullBaselineInputs(): SnapshotInputs {
  const values: Record<(typeof TIME_MACHINE_INPUT_KEYS)[number], number> = {
    "nfci-level": -0.35,
    "nfci-four-week-change": -0.03,
    "rates-2y": 4.1,
    "rates-10y": 4.35,
    "rates-real-10y": 1.85,
    "inflation-core-cpi": 3.1,
    "inflation-core-pce": 2.7,
    "labor-payrolls": 145,
    "labor-unemployment": 4.1,
    "credit-hy-spreads": 3.3,
    "credit-regional-banks": 1.2,
    "breadth-equal-weight": 0.4,
    "breadth-small-large": -0.8,
    "breadth-cyclicals-defensives": 1.1,
    "growth-industrial-production-yoy": 1.2,
    "earnings-reported-profits-yoy": 7.5,
    "positioning-vix": 16.5,
  };

  const inputs = {} as SnapshotInputs;
  for (const key of TIME_MACHINE_INPUT_KEYS) {
    inputs[key] = {
      value: values[key],
      observationDate: "2026-11-20",
      effectiveAvailableDate: "2026-11-27",
      lagAdjusted: false,
      seriesId: key,
    };
  }
  return inputs;
}

describe("what-if stress engine", () => {
  it("matches baseline score and zone identically when overrides are empty", () => {
    const baselineInputs = makeFullBaselineInputs();
    const direct = scoreFromSnapshotInputs(baselineInputs);
    const result = evaluateWhatIf(baselineInputs, {});

    expect(result.compositeDelta).toBe(0);
    expect(result.exactCompositeDelta).toBe(0);
    expect(result.reweightingDelta).toBe(0);
    expect(result.stressed.composite).toBe(direct.composite);
    expect(result.stressed.zone).toBe(direct.zone);
    expect(result.pillarDeltas.every((p) => p.scoreDelta === 0 && p.contributionDelta === 0)).toBe(true);
  });

  it("conserves exact delta sum across pillar attributions + reweighting", () => {
    const baselineInputs = makeFullBaselineInputs();
    // Omit HY spreads in baseline so adding a preset override exercises both signal + reweighting deltas
    baselineInputs["credit-hy-spreads"] = {
      ...baselineInputs["credit-hy-spreads"],
      value: null,
      observationDate: null,
      effectiveAvailableDate: null,
    };

    const result = evaluateWhatIf(baselineInputs, SHOCK_PRESETS[1].overrides);
    const sumPillarDeltas = result.pillarDeltas.reduce(
      (sum, item) => sum + item.contributionDelta,
      0,
    );
    expect(sumPillarDeltas + result.reweightingDelta).toBeCloseTo(
      result.exactCompositeDelta,
      8,
    );
  });

  it("translates 2s10s curve overrides accurately and moves regimes under shock presets", () => {
    const baselineInputs = makeFullBaselineInputs();
    const inverted = evaluateWhatIf(baselineInputs, { "rates-10y-minus-2y": -0.75 });
    expect(inverted.effectiveControlValues["rates-10y-minus-2y"]).toBeCloseTo(-0.75, 4);
    expect(inverted.stressed.pillars.rates.score!).toBeLessThan(
      inverted.baseline.pillars.rates.score!,
    );
    expect(inverted.triggeredBadges.some((b) => b.id === "curve-inverted")).toBe(true);

    const creditCrunch = evaluateWhatIf(
      baselineInputs,
      SHOCK_PRESETS.find((p) => p.id === "credit-crunch")!.overrides,
    );
    const goldilocks = evaluateWhatIf(
      baselineInputs,
      SHOCK_PRESETS.find((p) => p.id === "goldilocks")!.overrides,
    );
    expect(creditCrunch.compositeDelta).toBeLessThan(-15);
    expect(goldilocks.compositeDelta).toBeGreaterThanOrEqual(10);
  });

  it("evaluates a stress scenario in under 3ms", () => {
    const baselineInputs = makeFullBaselineInputs();
    const start = performance.now();
    for (let i = 0; i < 20; i += 1) {
      evaluateWhatIf(baselineInputs, SHOCK_PRESETS[0].overrides);
    }
    const elapsedPerEval = (performance.now() - start) / 20;
    expect(elapsedPerEval).toBeLessThan(3);
  });
});
