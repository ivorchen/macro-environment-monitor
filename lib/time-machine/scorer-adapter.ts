import type { IndicatorReading } from "../data/types";
import type { NfciYtdResponse } from "../data/nfci";
import { calculateRiskScore } from "../risk-score";
import {
  EXPECTED_SCORING_INPUT_IDS,
  TIME_MACHINE_PILLAR_IDS,
  type HistoricalInputEntry,
  type PillarSnapshotScore,
  type SnapshotInputs,
  type SnapshotScoreSummary,
  type TimeMachineInputKey,
  type TimeMachinePillarId,
} from "./types";

const READING_PILLAR_BY_KEY: Readonly<
  Record<Exclude<TimeMachineInputKey, "nfci-level" | "nfci-four-week-change">, TimeMachinePillarId>
> = {
  "rates-2y": "rates",
  "rates-10y": "rates",
  "rates-real-10y": "rates",
  "inflation-core-cpi": "inflation",
  "inflation-core-pce": "inflation",
  "labor-payrolls": "labor",
  "labor-unemployment": "labor",
  "credit-hy-spreads": "credit",
  "credit-regional-banks": "credit",
  "breadth-equal-weight": "breadth",
  "breadth-small-large": "breadth",
  "breadth-cyclicals-defensives": "breadth",
  "growth-industrial-production-yoy": "growth",
  "earnings-reported-profits-yoy": "earnings",
  "positioning-vix": "positioning",
};

function toIndicatorReading(
  id: Exclude<TimeMachineInputKey, "nfci-level" | "nfci-four-week-change">,
  entry: HistoricalInputEntry,
  fetchedAt: string,
): IndicatorReading | null {
  if (entry.value === null || !Number.isFinite(entry.value)) {
    return null;
  }
  return {
    id,
    pillarId: READING_PILLAR_BY_KEY[id],
    indicator: id,
    provider: "Historical archive",
    providerShort: "Archive",
    value: entry.value,
    displayValue: String(entry.value),
    unit: "",
    transformation: "",
    observationDate: entry.observationDate,
    fetchedAt,
    freshness: "fresh",
    sourceUrl: "https://fred.stlouisfed.org",
    seriesId: entry.seriesId,
  };
}

function toNfciResponse(
  inputs: SnapshotInputs,
  generatedAt: string,
): NfciYtdResponse | undefined {
  const level = inputs["nfci-level"];
  if (level.value === null || !Number.isFinite(level.value)) {
    return undefined;
  }
  const fourWeek = inputs["nfci-four-week-change"];
  const fourWeekValue =
    fourWeek.value !== null && Number.isFinite(fourWeek.value) ? fourWeek.value : null;
  const observationDate = level.observationDate ?? generatedAt.slice(0, 10);
  const year = Number(observationDate.slice(0, 4)) || 2000;

  return {
    generatedAt,
    year,
    seriesId: "NFCI",
    source: "Federal Reserve Bank of St. Louis (FRED)",
    sourceUrl: "https://fred.stlouisfed.org/series/NFCI",
    frequency: "weekly",
    points: [{ date: observationDate, value: level.value }],
    statistics: {
      latest: { date: observationDate, value: level.value },
      ytdStart: { date: observationDate, value: level.value },
      ytdHigh: { date: observationDate, value: level.value },
      ytdLow: { date: observationDate, value: level.value },
      ytdChange: 0,
      fourWeekChange: fourWeekValue,
      direction:
        fourWeekValue === null || Math.abs(fourWeekValue) <= 0.02
          ? "flat"
          : fourWeekValue > 0
            ? "tightening"
            : "loosening",
    },
    observationDate,
    freshness: "fresh",
    cache: { backend: "none", status: "bypass" },
  };
}

export function scoreFromSnapshotInputs(
  inputs: SnapshotInputs,
  generatedAt = "2000-01-01T00:00:00.000Z",
): SnapshotScoreSummary {
  const readings: IndicatorReading[] = [];
  for (const key of Object.keys(READING_PILLAR_BY_KEY) as Array<
    keyof typeof READING_PILLAR_BY_KEY
  >) {
    const reading = toIndicatorReading(key, inputs[key], generatedAt);
    if (reading) {
      readings.push(reading);
    }
  }

  const nfci = toNfciResponse(inputs, generatedAt);
  const result = calculateRiskScore({ readings, nfci, generatedAt });

  const availableWeight = result.components.reduce(
    (sum, item) => sum + (item.score === null ? 0 : item.weight),
    0,
  );
  const exactComposite = availableWeight
    ? result.components.reduce(
        (sum, item) => sum + (item.score === null ? 0 : item.score * item.weight),
        0,
      ) / availableWeight
    : null;

  const usedSet = new Set<string>();
  const pillarsMap = {} as Record<TimeMachinePillarId, PillarSnapshotScore>;

  for (const pillarId of TIME_MACHINE_PILLAR_IDS) {
    const item = result.components.find((comp) => comp.id === pillarId);
    if (!item) {
      pillarsMap[pillarId] = {
        score: null,
        weight: 0,
        contribution: null,
        exactContribution: null,
        availableCount: 0,
        expectedCount: 0,
        observationDate: null,
        usedInputIds: [],
      };
      continue;
    }

    const usedIds = item.usedInputIds ?? [];
    for (const id of usedIds) {
      usedSet.add(id);
    }

    pillarsMap[pillarId] = {
      score: item.score,
      weight: item.weight,
      contribution: item.contribution,
      exactContribution:
        item.score === null || availableWeight === 0
          ? null
          : (item.score * item.weight) / availableWeight,
      availableCount: item.inputsUsed,
      expectedCount: item.inputsExpected,
      observationDate: item.observationDate,
      usedInputIds: [...usedIds],
    };
  }

  const availableInputs = result.components.reduce(
    (sum, item) => sum + item.inputsUsed,
    0,
  );
  const expectedInputs = result.components.reduce(
    (sum, item) => sum + item.inputsExpected,
    0,
  );
  const missingKeys = EXPECTED_SCORING_INPUT_IDS.filter((id) => !usedSet.has(id));

  return {
    composite: result.score,
    exactComposite,
    zone: result.zone,
    coverage: result.coverage,
    availableInputs,
    expectedInputs,
    missingKeys,
    pillars: pillarsMap,
  };
}
