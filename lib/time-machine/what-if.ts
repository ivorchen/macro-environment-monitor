import { scoreFromSnapshotInputs } from "./scorer-adapter";
import {
  TIME_MACHINE_PILLAR_IDS,
  type LocalizedText,
  type SnapshotInputs,
  type SnapshotScoreSummary,
  type TimeMachineInputKey,
  type TimeMachinePillarId,
} from "./types";

export type WhatIfControlKey =
  | "nfci-level"
  | "nfci-four-week-change"
  | "rates-10y-minus-2y"
  | "rates-real-10y"
  | "inflation-core-cpi"
  | "inflation-core-pce"
  | "growth-industrial-production-yoy"
  | "labor-payrolls"
  | "labor-unemployment"
  | "credit-hy-spreads"
  | "credit-regional-banks"
  | "earnings-reported-profits-yoy"
  | "breadth-equal-weight"
  | "breadth-small-large"
  | "breadth-cyclicals-defensives"
  | "positioning-vix";

export type WhatIfControlGroup =
  | "rates"
  | "credit"
  | "liquidity"
  | "positioning"
  | "inflation"
  | "labor"
  | "growth"
  | "earnings"
  | "breadth";

export interface WhatIfControlSpec {
  key: WhatIfControlKey;
  pillarId: TimeMachinePillarId;
  group: WhatIfControlGroup;
  min: number;
  max: number;
  step: number;
  unit: string;
  seriesId: string;
  isAlphaProxy: boolean;
  label: LocalizedText;
}

export const WHAT_IF_CONTROLS: readonly WhatIfControlSpec[] = [
  {
    key: "rates-10y-minus-2y",
    pillarId: "rates",
    group: "rates",
    min: -1.5,
    max: 3.0,
    step: 0.05,
    unit: "%",
    seriesId: "DGS10 - DGS2",
    isAlphaProxy: false,
    label: {
      en: "2Y–10Y Yield Curve",
      "zh-CN": "2Y–10Y 收益率曲线",
      "zh-TW": "2Y–10Y 殖利率曲線",
    },
  },
  {
    key: "rates-real-10y",
    pillarId: "rates",
    group: "rates",
    min: -1.5,
    max: 4.0,
    step: 0.05,
    unit: "%",
    seriesId: "DFII10",
    isAlphaProxy: false,
    label: {
      en: "10Y Real Yield",
      "zh-CN": "10 年期实际利率",
      "zh-TW": "10 年期實質利率",
    },
  },
  {
    key: "credit-hy-spreads",
    pillarId: "credit",
    group: "credit",
    min: 2.0,
    max: 16.0,
    step: 0.1,
    unit: "%",
    seriesId: "BAMLH0A0HYM2",
    isAlphaProxy: false,
    label: {
      en: "HY OAS Spread",
      "zh-CN": "高收益债 OAS 利差",
      "zh-TW": "高收益債 OAS 利差",
    },
  },
  {
    key: "credit-regional-banks",
    pillarId: "credit",
    group: "credit",
    min: -20.0,
    max: 20.0,
    step: 0.5,
    unit: "%",
    seriesId: "KRE/SPY",
    isAlphaProxy: false,
    label: {
      en: "Regional Banks (20D vs SPY)",
      "zh-CN": "区域银行相对强弱 (20 日)",
      "zh-TW": "區域銀行相對強弱 (20 日)",
    },
  },
  {
    key: "nfci-level",
    pillarId: "liquidity",
    group: "liquidity",
    min: -1.0,
    max: 2.5,
    step: 0.05,
    unit: "σ",
    seriesId: "NFCI",
    isAlphaProxy: false,
    label: {
      en: "Chicago Fed NFCI",
      "zh-CN": "芝加哥联储 NFCI",
      "zh-TW": "芝加哥聯準會 NFCI",
    },
  },
  {
    key: "nfci-four-week-change",
    pillarId: "liquidity",
    group: "liquidity",
    min: -0.4,
    max: 0.5,
    step: 0.02,
    unit: "Δ4W",
    seriesId: "NFCI Δ4W",
    isAlphaProxy: false,
    label: {
      en: "NFCI 4-Week Change",
      "zh-CN": "NFCI 四周变化",
      "zh-TW": "NFCI 四週變化",
    },
  },
  {
    key: "positioning-vix",
    pillarId: "positioning",
    group: "positioning",
    min: 10.0,
    max: 75.0,
    step: 0.5,
    unit: "idx",
    seriesId: "VIXCLS",
    isAlphaProxy: true,
    label: {
      en: "VIX (Sentiment Proxy)",
      "zh-CN": "VIX（风险情绪代理）",
      "zh-TW": "VIX（風險情緒代理）",
    },
  },
  {
    key: "inflation-core-cpi",
    pillarId: "inflation",
    group: "inflation",
    min: 1.0,
    max: 7.0,
    step: 0.1,
    unit: "%",
    seriesId: "CPILFESL",
    isAlphaProxy: false,
    label: {
      en: "Core CPI YoY",
      "zh-CN": "核心 CPI 同比",
      "zh-TW": "核心 CPI 年增率",
    },
  },
  {
    key: "inflation-core-pce",
    pillarId: "inflation",
    group: "inflation",
    min: 1.0,
    max: 6.5,
    step: 0.1,
    unit: "%",
    seriesId: "PCEPILFE",
    isAlphaProxy: false,
    label: {
      en: "Core PCE YoY",
      "zh-CN": "核心 PCE 同比",
      "zh-TW": "核心 PCE 年增率",
    },
  },
  {
    key: "labor-payrolls",
    pillarId: "labor",
    group: "labor",
    min: -400,
    max: 450,
    step: 10,
    unit: "k",
    seriesId: "PAYEMS",
    isAlphaProxy: false,
    label: {
      en: "Nonfarm Payrolls (MoM)",
      "zh-CN": "非农就业月变动",
      "zh-TW": "非農就業月變動",
    },
  },
  {
    key: "labor-unemployment",
    pillarId: "labor",
    group: "labor",
    min: 3.0,
    max: 10.0,
    step: 0.1,
    unit: "%",
    seriesId: "UNRATE",
    isAlphaProxy: false,
    label: {
      en: "Unemployment Rate",
      "zh-CN": "失业率",
      "zh-TW": "失業率",
    },
  },
  {
    key: "growth-industrial-production-yoy",
    pillarId: "growth",
    group: "growth",
    min: -12.0,
    max: 10.0,
    step: 0.25,
    unit: "%",
    seriesId: "INDPRO",
    isAlphaProxy: true,
    label: {
      en: "Industrial Prod YoY (Growth Proxy)",
      "zh-CN": "工业生产同比（增长代理）",
      "zh-TW": "工業生產年增率（成長代理）",
    },
  },
  {
    key: "earnings-reported-profits-yoy",
    pillarId: "earnings",
    group: "earnings",
    min: -35.0,
    max: 35.0,
    step: 1.0,
    unit: "%",
    seriesId: "CP",
    isAlphaProxy: true,
    label: {
      en: "Corporate Profits YoY (Earnings Proxy)",
      "zh-CN": "企业利润同比（盈利代理）",
      "zh-TW": "企業利潤年增率（獲利代理）",
    },
  },
  {
    key: "breadth-equal-weight",
    pillarId: "breadth",
    group: "breadth",
    min: -15.0,
    max: 15.0,
    step: 0.5,
    unit: "%",
    seriesId: "RSP/SPY",
    isAlphaProxy: false,
    label: {
      en: "Equal Weight (RSP/SPY 20D)",
      "zh-CN": "等权重广度 (RSP/SPY 20 日)",
      "zh-TW": "等權重廣度 (RSP/SPY 20 日)",
    },
  },
  {
    key: "breadth-small-large",
    pillarId: "breadth",
    group: "breadth",
    min: -15.0,
    max: 15.0,
    step: 0.5,
    unit: "%",
    seriesId: "IWM/SPY",
    isAlphaProxy: false,
    label: {
      en: "Small vs Large (IWM/SPY 20D)",
      "zh-CN": "大小盘风格 (IWM/SPY 20 日)",
      "zh-TW": "大小盤風格 (IWM/SPY 20 日)",
    },
  },
  {
    key: "breadth-cyclicals-defensives",
    pillarId: "breadth",
    group: "breadth",
    min: -15.0,
    max: 15.0,
    step: 0.5,
    unit: "%",
    seriesId: "XLI/XLP",
    isAlphaProxy: false,
    label: {
      en: "Cyclicals vs Defensives (XLI/XLP)",
      "zh-CN": "周期 vs 防御 (XLI/XLP)",
      "zh-TW": "週期 vs 防禦 (XLI/XLP)",
    },
  },
] as const;

export type WhatIfOverrides = Partial<Record<WhatIfControlKey, number>>;

export type ShockPresetId = "stagflation" | "credit-crunch" | "goldilocks" | "volmageddon";

export interface ShockPreset {
  id: ShockPresetId;
  title: LocalizedText;
  description: LocalizedText;
  overrides: WhatIfOverrides;
}

export const SHOCK_PRESETS: readonly ShockPreset[] = [
  {
    id: "stagflation",
    title: {
      en: "Stagflation Shock",
      "zh-CN": "滞胀冲击",
      "zh-TW": "停滯性通膨衝擊",
    },
    description: {
      en: "Sticky core inflation (>4.5%), negative industrial production, rising unemployment, and higher real yields.",
      "zh-CN": "核心通胀黏性反弹（>4.5%）、工业生产萎缩、失业率走高且实际利率维持高位。",
      "zh-TW": "核心通膨黏性反彈（>4.5%）、工業生產萎縮、失業率走高且實質利率維持高檔。",
    },
    overrides: {
      "inflation-core-cpi": 4.8,
      "inflation-core-pce": 4.4,
      "growth-industrial-production-yoy": -3.2,
      "labor-unemployment": 5.1,
      "labor-payrolls": 25,
      "rates-real-10y": 2.4,
      "rates-10y-minus-2y": -0.45,
      "positioning-vix": 29,
    },
  },
  {
    id: "credit-crunch",
    title: {
      en: "Credit Crunch",
      "zh-CN": "信用紧缩",
      "zh-TW": "信用緊縮",
    },
    description: {
      en: "HY spreads widen past 7.8%, regional banks sell off, NFCI tightens sharply, and VIX spikes.",
      "zh-CN": "高收益债利差走阔至 7.8% 以上、区域银行大幅承压、NFCI 显著收紧且 VIX 飙升。",
      "zh-TW": "高收益債利差走闊至 7.8% 以上、區域銀行大幅承壓、NFCI 顯著收緊且 VIX 飆升。",
    },
    overrides: {
      "credit-hy-spreads": 7.8,
      "credit-regional-banks": -11.0,
      "nfci-level": 0.65,
      "nfci-four-week-change": 0.18,
      "positioning-vix": 38,
      "breadth-small-large": -7.5,
    },
  },
  {
    id: "goldilocks",
    title: {
      en: "Goldilocks Soft Landing",
      "zh-CN": "金发姑娘软着陆",
      "zh-TW": "金髮女孩軟著陸",
    },
    description: {
      en: "Core inflation near 2.1%, benign real yields, loose financial conditions, tight spreads, and broad equity breadth.",
      "zh-CN": "核心通胀回落至 2.1% 附近、实际利率温和、金融条件宽松、利差低位且市场广度全面走强。",
      "zh-TW": "核心通膨回落至 2.1% 附近、實質利率溫和、金融條件寬鬆、利差低檔且市場廣度全面走強。",
    },
    overrides: {
      "inflation-core-cpi": 2.1,
      "inflation-core-pce": 2.0,
      "rates-real-10y": 0.9,
      "rates-10y-minus-2y": 0.65,
      "nfci-level": -0.55,
      "nfci-four-week-change": -0.06,
      "credit-hy-spreads": 3.0,
      "labor-payrolls": 175,
      "labor-unemployment": 3.8,
      "growth-industrial-production-yoy": 2.8,
      "positioning-vix": 14,
      "breadth-equal-weight": 3.0,
    },
  },
  {
    id: "volmageddon",
    title: {
      en: "Volmageddon",
      "zh-CN": "波动率冲击",
      "zh-TW": "波動率衝擊",
    },
    description: {
      en: "Sudden VIX spike to 45, sharp cyclical/small-cap breadth breakdown, and widening credit risk.",
      "zh-CN": "VIX 骤升至 45、周期股与小盘股广度急剧下挫且信用利差走阔。",
      "zh-TW": "VIX 驟升至 45、週期股與小型股廣度急劇下挫且信用利差走闊。",
    },
    overrides: {
      "positioning-vix": 45,
      "breadth-equal-weight": -6.0,
      "breadth-small-large": -8.0,
      "breadth-cyclicals-defensives": -8.5,
      "credit-hy-spreads": 5.6,
      "nfci-four-week-change": 0.14,
    },
  },
];

export interface PillarDeltaAttribution {
  pillarId: TimeMachinePillarId;
  baselineScore: number | null;
  stressedScore: number | null;
  scoreDelta: number;
  contributionDelta: number;
  weight: number;
}

export type ThresholdBadgeSeverity = "danger" | "warn" | "positive";

export type ThresholdBadgeId =
  | "regime-flip"
  | "curve-inverted"
  | "hy-stress"
  | "nfci-tight"
  | "vix-panic"
  | "inflation-sticky"
  | "labor-contraction"
  | "goldilocks-support";

export interface TriggeredThresholdBadge {
  id: ThresholdBadgeId;
  severity: ThresholdBadgeSeverity;
}

export interface WhatIfEvaluation {
  baseline: SnapshotScoreSummary;
  stressed: SnapshotScoreSummary;
  mergedInputs: SnapshotInputs;
  compositeDelta: number;
  exactCompositeDelta: number;
  reweightingDelta: number;
  pillarDeltas: PillarDeltaAttribution[];
  triggeredBadges: TriggeredThresholdBadge[];
  effectiveControlValues: Record<WhatIfControlKey, number | null>;
}

const FALLBACK_TWO_YEAR = 4.0;

function cloneInputs(inputs: SnapshotInputs): SnapshotInputs {
  const copy = {} as SnapshotInputs;
  for (const key of Object.keys(inputs) as TimeMachineInputKey[]) {
    copy[key] = { ...inputs[key] };
  }
  return copy;
}

export function extractBaselineControlValues(
  inputs: SnapshotInputs,
): Record<WhatIfControlKey, number | null> {
  const twoYear = inputs["rates-2y"].value;
  const tenYear = inputs["rates-10y"].value;
  const curve =
    twoYear !== null && tenYear !== null ? Number((tenYear - twoYear).toFixed(4)) : null;

  return {
    "nfci-level": inputs["nfci-level"].value,
    "nfci-four-week-change": inputs["nfci-four-week-change"].value,
    "rates-10y-minus-2y": curve,
    "rates-real-10y": inputs["rates-real-10y"].value,
    "inflation-core-cpi": inputs["inflation-core-cpi"].value,
    "inflation-core-pce": inputs["inflation-core-pce"].value,
    "growth-industrial-production-yoy": inputs["growth-industrial-production-yoy"].value,
    "labor-payrolls": inputs["labor-payrolls"].value,
    "labor-unemployment": inputs["labor-unemployment"].value,
    "credit-hy-spreads": inputs["credit-hy-spreads"].value,
    "credit-regional-banks": inputs["credit-regional-banks"].value,
    "earnings-reported-profits-yoy": inputs["earnings-reported-profits-yoy"].value,
    "breadth-equal-weight": inputs["breadth-equal-weight"].value,
    "breadth-small-large": inputs["breadth-small-large"].value,
    "breadth-cyclicals-defensives": inputs["breadth-cyclicals-defensives"].value,
    "positioning-vix": inputs["positioning-vix"].value,
  };
}

export function applyOverridesToInputs(
  baselineInputs: SnapshotInputs,
  overrides: WhatIfOverrides,
): SnapshotInputs {
  const merged = cloneInputs(baselineInputs);

  const directKeys: Array<Exclude<WhatIfControlKey, "rates-10y-minus-2y">> = [
    "nfci-level",
    "nfci-four-week-change",
    "rates-real-10y",
    "inflation-core-cpi",
    "inflation-core-pce",
    "growth-industrial-production-yoy",
    "labor-payrolls",
    "labor-unemployment",
    "credit-hy-spreads",
    "credit-regional-banks",
    "earnings-reported-profits-yoy",
    "breadth-equal-weight",
    "breadth-small-large",
    "breadth-cyclicals-defensives",
    "positioning-vix",
  ];

  for (const key of directKeys) {
    const overrideValue = overrides[key];
    if (typeof overrideValue === "number" && Number.isFinite(overrideValue)) {
      merged[key] = {
        ...merged[key],
        value: overrideValue,
        observationDate: merged[key].observationDate ?? "what-if",
        effectiveAvailableDate: merged[key].effectiveAvailableDate ?? "what-if",
      };
    }
  }

  const curveOverride = overrides["rates-10y-minus-2y"];
  if (typeof curveOverride === "number" && Number.isFinite(curveOverride)) {
    const baseTwoYear =
      merged["rates-2y"].value !== null && Number.isFinite(merged["rates-2y"].value)
        ? merged["rates-2y"].value
        : FALLBACK_TWO_YEAR;
    merged["rates-2y"] = {
      ...merged["rates-2y"],
      value: baseTwoYear,
      observationDate: merged["rates-2y"].observationDate ?? "what-if",
      effectiveAvailableDate: merged["rates-2y"].effectiveAvailableDate ?? "what-if",
    };
    merged["rates-10y"] = {
      ...merged["rates-10y"],
      value: baseTwoYear + curveOverride,
      observationDate: merged["rates-10y"].observationDate ?? "what-if",
      effectiveAvailableDate: merged["rates-10y"].effectiveAvailableDate ?? "what-if",
    };
  }

  return merged;
}

function buildTriggeredBadges(
  baseline: SnapshotScoreSummary,
  stressed: SnapshotScoreSummary,
  effective: Record<WhatIfControlKey, number | null>,
): TriggeredThresholdBadge[] {
  const badges: TriggeredThresholdBadge[] = [];

  if (baseline.zone !== stressed.zone && baseline.zone !== "unavailable" && stressed.zone !== "unavailable") {
    badges.push({
      id: "regime-flip",
      severity:
        (stressed.composite ?? 0) >= (baseline.composite ?? 0) ? "positive" : "warn",
    });
  }

  const curve = effective["rates-10y-minus-2y"];
  if (curve !== null && curve < 0) {
    badges.push({ id: "curve-inverted", severity: "warn" });
  }

  const hy = effective["credit-hy-spreads"];
  if (hy !== null && hy >= 6.0) {
    badges.push({ id: "hy-stress", severity: "danger" });
  }

  const nfci = effective["nfci-level"];
  if (nfci !== null && nfci > 0) {
    badges.push({ id: "nfci-tight", severity: nfci >= 0.5 ? "danger" : "warn" });
  }

  const vix = effective["positioning-vix"];
  if (vix !== null && vix >= 30) {
    badges.push({ id: "vix-panic", severity: vix >= 40 ? "danger" : "warn" });
  }

  const cpi = effective["inflation-core-cpi"];
  const pce = effective["inflation-core-pce"];
  if ((cpi !== null && cpi >= 4.0) || (pce !== null && pce >= 3.8)) {
    badges.push({ id: "inflation-sticky", severity: "warn" });
  }

  const payrolls = effective["labor-payrolls"];
  const unemp = effective["labor-unemployment"];
  if ((payrolls !== null && payrolls < 0) || (unemp !== null && unemp >= 5.0)) {
    badges.push({ id: "labor-contraction", severity: "danger" });
  }

  if (
    stressed.composite !== null &&
    stressed.composite >= 65 &&
    hy !== null &&
    hy <= 3.5 &&
    nfci !== null &&
    nfci <= -0.3
  ) {
    badges.push({ id: "goldilocks-support", severity: "positive" });
  }

  return badges;
}

export function evaluateWhatIf(
  baselineInputs: SnapshotInputs,
  overrides: WhatIfOverrides,
  generatedAt = "2026-01-01T00:00:00.000Z",
): WhatIfEvaluation {
  const baseline = scoreFromSnapshotInputs(baselineInputs, generatedAt);
  const mergedInputs = applyOverridesToInputs(baselineInputs, overrides);
  const stressed = scoreFromSnapshotInputs(mergedInputs, generatedAt);

  const baselineAvailWeight = TIME_MACHINE_PILLAR_IDS.reduce(
    (sum, id) => sum + (baseline.pillars[id].score === null ? 0 : baseline.pillars[id].weight),
    0,
  );

  const pillarDeltas: PillarDeltaAttribution[] = [];
  let sumSignalDeltas = 0;

  for (const pillarId of TIME_MACHINE_PILLAR_IDS) {
    const basePillar = baseline.pillars[pillarId];
    const stressPillar = stressed.pillars[pillarId];
    const scoreDelta =
      basePillar.score !== null && stressPillar.score !== null
        ? stressPillar.score - basePillar.score
        : 0;

    const contributionDelta =
      basePillar.score !== null &&
      stressPillar.score !== null &&
      baselineAvailWeight > 0
        ? (scoreDelta * basePillar.weight) / baselineAvailWeight
        : 0;

    sumSignalDeltas += contributionDelta;

    pillarDeltas.push({
      pillarId,
      baselineScore: basePillar.score,
      stressedScore: stressPillar.score,
      scoreDelta,
      contributionDelta,
      weight: stressPillar.weight,
    });
  }

  const exactCompositeDelta =
    baseline.exactComposite !== null && stressed.exactComposite !== null
      ? stressed.exactComposite - baseline.exactComposite
      : 0;
  const reweightingDelta = exactCompositeDelta - sumSignalDeltas;

  const compositeDelta =
    baseline.composite !== null && stressed.composite !== null
      ? stressed.composite - baseline.composite
      : 0;

  const effectiveControlValues = extractBaselineControlValues(mergedInputs);
  const triggeredBadges = buildTriggeredBadges(baseline, stressed, effectiveControlValues);

  return {
    baseline,
    stressed,
    mergedInputs,
    compositeDelta,
    exactCompositeDelta,
    reweightingDelta,
    pillarDeltas,
    triggeredBadges,
    effectiveControlValues,
  };
}
