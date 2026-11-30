import type { RiskScoreComponent, RiskZone } from "../risk-score";

export type TimeMachinePillarId = RiskScoreComponent["id"];

export const TIME_MACHINE_PILLAR_IDS = [
  "liquidity",
  "rates",
  "inflation",
  "growth",
  "labor",
  "credit",
  "earnings",
  "breadth",
  "positioning",
] as const satisfies readonly TimeMachinePillarId[];

export const PILLAR_WEIGHTS: Readonly<Record<TimeMachinePillarId, number>> = {
  liquidity: 15,
  rates: 15,
  inflation: 10,
  growth: 10,
  labor: 10,
  credit: 10,
  earnings: 10,
  breadth: 10,
  positioning: 10,
};

export const ALPHA_PROXY_PILLAR_IDS = [
  "growth",
  "earnings",
  "positioning",
] as const satisfies readonly TimeMachinePillarId[];

export const TIME_MACHINE_INPUT_KEYS = [
  "nfci-level",
  "nfci-four-week-change",
  "rates-2y",
  "rates-10y",
  "rates-real-10y",
  "inflation-core-cpi",
  "inflation-core-pce",
  "labor-payrolls",
  "labor-unemployment",
  "credit-hy-spreads",
  "credit-regional-banks",
  "breadth-equal-weight",
  "breadth-small-large",
  "breadth-cyclicals-defensives",
  "growth-industrial-production-yoy",
  "earnings-reported-profits-yoy",
  "positioning-vix",
] as const;

export type TimeMachineInputKey = (typeof TIME_MACHINE_INPUT_KEYS)[number];

export const EXPECTED_SCORING_INPUT_IDS = [
  "nfci-level",
  "nfci-four-week-change",
  "rates-real-10y",
  "rates-10y-minus-2y",
  "inflation-core-cpi",
  "inflation-core-pce",
  "labor-payrolls",
  "labor-unemployment",
  "credit-hy-spreads",
  "credit-regional-banks",
  "breadth-equal-weight",
  "breadth-small-large",
  "breadth-cyclicals-defensives",
  "growth-industrial-production-yoy",
  "earnings-reported-profits-yoy",
  "positioning-vix",
] as const;

export type ExpectedScoringInputId = (typeof EXPECTED_SCORING_INPUT_IDS)[number];

export const SECTOR_ETF_SYMBOLS = [
  "XLK",
  "XLC",
  "XLY",
  "XLF",
  "XLI",
  "XLE",
  "XLB",
  "XLRE",
  "XLV",
  "XLP",
  "XLU",
] as const;

export type SectorEtfSymbol = (typeof SECTOR_ETF_SYMBOLS)[number];

export interface HistoricalInputEntry {
  value: number | null;
  observationDate: string | null;
  effectiveAvailableDate: string | null;
  lagAdjusted: boolean;
  seriesId: string;
}

export type SnapshotInputs = Record<TimeMachineInputKey, HistoricalInputEntry>;

export interface PillarSnapshotScore {
  score: number | null;
  weight: number;
  contribution: number | null;
  exactContribution: number | null;
  availableCount: number;
  expectedCount: number;
  observationDate: string | null;
  usedInputIds: string[];
}

export interface SnapshotScoreSummary {
  composite: number | null;
  exactComposite: number | null;
  zone: RiskZone | "unavailable";
  coverage: number;
  availableInputs: number;
  expectedInputs: number;
  missingKeys: string[];
  pillars: Record<TimeMachinePillarId, PillarSnapshotScore>;
}

export interface SectorOutcomeExtremum {
  symbol: SectorEtfSymbol;
  returnPct: number;
}

export interface SnapshotMarketContext {
  spxClose: number | null;
  spxDrawdownPct: number | null;
  fwdReturn3mPct: number | null;
  fwdReturn6mPct: number | null;
  fwdReturn12mPct: number | null;
  topSector3m: SectorOutcomeExtremum | null;
  worstSector3m: SectorOutcomeExtremum | null;
  sectorRel20d: Record<SectorEtfSymbol, number | null>;
}

export interface WeeklyMacroSnapshot {
  weekEndDate: string;
  inputs: SnapshotInputs;
  score: SnapshotScoreSummary;
  marketContext: SnapshotMarketContext;
}

export interface PillarDistributionStat {
  mean: number;
  std: number;
  count: number;
}

export type PillarDistributionStats = Record<TimeMachinePillarId, PillarDistributionStat>;

export interface TimeMachineDataset {
  version: "history-v2-alpha";
  methodologyVersion: "macro-risk-v2-alpha";
  generatedAt: string;
  startDate: string;
  endDate: string;
  weekCount: number;
  pillarStats: PillarDistributionStats;
  snapshots: WeeklyMacroSnapshot[];
}

export interface LocalizedText {
  en: string;
  "zh-CN": string;
  "zh-TW": string;
}

export interface EpisodeBookmark {
  id: string;
  startDate: string;
  endDate: string;
  focusWeekEndDate: string;
  accentColor: string;
  label: LocalizedText;
  shortLabel: LocalizedText;
  summary: LocalizedText;
}

export interface HistoricalAnnotation {
  id: string;
  startDate: string;
  endDate: string;
  headline: LocalizedText;
  detail: LocalizedText;
}

export interface EpisodesFilePayload {
  episodes: EpisodeBookmark[];
  annotations: HistoricalAnnotation[];
}

export interface TimeMachineHistoryApiResponse {
  dataset: TimeMachineDataset;
  episodes: EpisodeBookmark[];
  annotations: HistoricalAnnotation[];
}
