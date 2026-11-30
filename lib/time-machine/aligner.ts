import { scoreFromSnapshotInputs } from "./scorer-adapter";
import {
  SECTOR_ETF_SYMBOLS,
  TIME_MACHINE_PILLAR_IDS,
  type HistoricalInputEntry,
  type PillarDistributionStats,
  type SectorEtfSymbol,
  type SectorOutcomeExtremum,
  type SnapshotInputs,
  type TimeMachineDataset,
  type TimeMachineInputKey,
  type WeeklyMacroSnapshot,
} from "./types";

export interface RawSeriesPoint {
  date: string;
  value: number;
}

export interface RawHistoricalBundle {
  fred: Record<string, RawSeriesPoint[]>;
  market: Record<string, RawSeriesPoint[]>;
}

const DAY_MS = 24 * 60 * 60 * 1_000;

export const DEFAULT_START_DATE = "2000-01-07";

export const SERIES_LAG_POLICY: Readonly<
  Record<
    string,
    {
      lagDays: number;
      lagAdjusted: boolean;
      maxStaleDays: number;
    }
  >
> = {
  DGS2: { lagDays: 0, lagAdjusted: false, maxStaleDays: 21 },
  DGS10: { lagDays: 0, lagAdjusted: false, maxStaleDays: 21 },
  DFII10: { lagDays: 0, lagAdjusted: false, maxStaleDays: 21 },
  VIXCLS: { lagDays: 0, lagAdjusted: false, maxStaleDays: 21 },
  BAMLH0A0HYM2: { lagDays: 0, lagAdjusted: false, maxStaleDays: 21 },
  NFCI: { lagDays: 5, lagAdjusted: true, maxStaleDays: 28 },
  PAYEMS: { lagDays: 38, lagAdjusted: true, maxStaleDays: 95 },
  UNRATE: { lagDays: 38, lagAdjusted: true, maxStaleDays: 95 },
  CPILFESL: { lagDays: 45, lagAdjusted: true, maxStaleDays: 100 },
  INDPRO: { lagDays: 47, lagAdjusted: true, maxStaleDays: 105 },
  PCEPILFE: { lagDays: 60, lagAdjusted: true, maxStaleDays: 120 },
  CP: { lagDays: 150, lagAdjusted: true, maxStaleDays: 260 },
};

export function parseUtcDateMs(dateStr: string): number {
  return Date.parse(`${dateStr}T00:00:00Z`);
}

export function addDaysIso(dateStr: string, days: number): string {
  const ms = parseUtcDateMs(dateStr) + days * DAY_MS;
  return new Date(ms).toISOString().slice(0, 10);
}

export function normalizeSeriesPoints(
  points: readonly RawSeriesPoint[] | undefined,
): RawSeriesPoint[] {
  if (!points || points.length === 0) return [];
  const byDate = new Map<string, number>();
  for (const pt of points) {
    if (
      typeof pt.date === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(pt.date) &&
      Number.isFinite(pt.value)
    ) {
      byDate.set(pt.date, pt.value);
    }
  }
  return [...byDate.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function generateFridayDates(
  startDate = DEFAULT_START_DATE,
  endDate: string,
): string[] {
  const startMs = parseUtcDateMs(startDate);
  const endMs = parseUtcDateMs(endDate);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return [];
  }

  const startDay = new Date(startMs).getUTCDay();
  const offsetToFriday = (5 - startDay + 7) % 7;
  let cursor = startMs + offsetToFriday * DAY_MS;

  const fridays: string[] = [];
  while (cursor <= endMs) {
    fridays.push(new Date(cursor).toISOString().slice(0, 10));
    cursor += 7 * DAY_MS;
  }
  return fridays;
}

export function latestFridayOnOrBefore(dateStr: string): string {
  const ms = parseUtcDateMs(dateStr);
  const day = new Date(ms).getUTCDay();
  const daysSinceFriday = (day - 5 + 7) % 7;
  return new Date(ms - daysSinceFriday * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Binary search for the rightmost index whose date <= targetDate.
 */
function findLastIndexOnOrBefore(
  points: readonly RawSeriesPoint[],
  targetDate: string,
): number {
  let lo = 0;
  let hi = points.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].date <= targetDate) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

function emptyEntry(seriesId: string, lagAdjusted: boolean): HistoricalInputEntry {
  return {
    value: null,
    observationDate: null,
    effectiveAvailableDate: null,
    lagAdjusted,
    seriesId,
  };
}

function pickLatestAvailablePoint(
  points: readonly RawSeriesPoint[],
  weekEndDate: string,
  seriesId: string,
): { index: number; point: RawSeriesPoint; effectiveAvailableDate: string } | null {
  if (points.length === 0) return null;
  const policy = SERIES_LAG_POLICY[seriesId] ?? {
    lagDays: 0,
    lagAdjusted: false,
    maxStaleDays: 30,
  };
  const maxObsDate =
    policy.lagDays === 0 ? weekEndDate : addDaysIso(weekEndDate, -policy.lagDays);
  const idx = findLastIndexOnOrBefore(points, maxObsDate);
  if (idx < 0) return null;

  const point = points[idx];
  const effectiveAvailableDate = addDaysIso(point.date, policy.lagDays);
  const ageDays = (parseUtcDateMs(weekEndDate) - parseUtcDateMs(effectiveAvailableDate)) / DAY_MS;
  if (ageDays > policy.maxStaleDays) {
    return null;
  }
  return { index: idx, point, effectiveAvailableDate };
}

function resolveLevelEntry(
  points: readonly RawSeriesPoint[],
  weekEndDate: string,
  seriesId: string,
): HistoricalInputEntry {
  const policy = SERIES_LAG_POLICY[seriesId] ?? { lagDays: 0, lagAdjusted: false };
  const picked = pickLatestAvailablePoint(points, weekEndDate, seriesId);
  if (!picked) return emptyEntry(seriesId, policy.lagAdjusted);
  return {
    value: picked.point.value,
    observationDate: picked.point.date,
    effectiveAvailableDate: picked.effectiveAvailableDate,
    lagAdjusted: policy.lagAdjusted,
    seriesId,
  };
}

function resolvePeriodChangeEntry(
  points: readonly RawSeriesPoint[],
  weekEndDate: string,
  seriesId: string,
): HistoricalInputEntry {
  const policy = SERIES_LAG_POLICY[seriesId] ?? { lagDays: 0, lagAdjusted: false };
  const picked = pickLatestAvailablePoint(points, weekEndDate, seriesId);
  if (!picked || picked.index < 1) return emptyEntry(seriesId, policy.lagAdjusted);
  const prev = points[picked.index - 1];
  return {
    value: picked.point.value - prev.value,
    observationDate: picked.point.date,
    effectiveAvailableDate: picked.effectiveAvailableDate,
    lagAdjusted: policy.lagAdjusted,
    seriesId,
  };
}

function resolveYoyPercentEntry(
  points: readonly RawSeriesPoint[],
  weekEndDate: string,
  seriesId: string,
): HistoricalInputEntry {
  const policy = SERIES_LAG_POLICY[seriesId] ?? { lagDays: 0, lagAdjusted: false };
  const picked = pickLatestAvailablePoint(points, weekEndDate, seriesId);
  if (!picked) return emptyEntry(seriesId, policy.lagAdjusted);

  const obsYear = Number(picked.point.date.slice(0, 4));
  const obsMonth = Number(picked.point.date.slice(5, 7));
  const targetPrefix = `${obsYear - 1}-${String(obsMonth).padStart(2, "0")}`;

  let priorYearPoint: RawSeriesPoint | null = null;
  for (let i = picked.index - 1; i >= 0; i -= 1) {
    const candidate = points[i];
    if (candidate.date.startsWith(targetPrefix)) {
      priorYearPoint = candidate;
      break;
    }
    if (Number(candidate.date.slice(0, 4)) < obsYear - 1) {
      break;
    }
  }

  if (!priorYearPoint || priorYearPoint.value === 0) {
    return emptyEntry(seriesId, policy.lagAdjusted);
  }

  return {
    value: (picked.point.value / priorYearPoint.value - 1) * 100,
    observationDate: picked.point.date,
    effectiveAvailableDate: picked.effectiveAvailableDate,
    lagAdjusted: policy.lagAdjusted,
    seriesId,
  };
}

function resolveNfciEntries(
  points: readonly RawSeriesPoint[],
  weekEndDate: string,
): {
  level: HistoricalInputEntry;
  fourWeekChange: HistoricalInputEntry;
} {
  const policy = SERIES_LAG_POLICY.NFCI;
  const picked = pickLatestAvailablePoint(points, weekEndDate, "NFCI");
  if (!picked) {
    return {
      level: emptyEntry("NFCI", policy.lagAdjusted),
      fourWeekChange: emptyEntry("NFCI", policy.lagAdjusted),
    };
  }

  const level: HistoricalInputEntry = {
    value: picked.point.value,
    observationDate: picked.point.date,
    effectiveAvailableDate: picked.effectiveAvailableDate,
    lagAdjusted: policy.lagAdjusted,
    seriesId: "NFCI",
  };

  const fourWeekTargetDate = addDaysIso(picked.point.date, -28);
  const refIdx = findLastIndexOnOrBefore(points, fourWeekTargetDate);
  if (refIdx < 0) {
    return {
      level,
      fourWeekChange: emptyEntry("NFCI", policy.lagAdjusted),
    };
  }

  const refPoint = points[refIdx];
  const refGapDays =
    (parseUtcDateMs(picked.point.date) - parseUtcDateMs(refPoint.date)) / DAY_MS;
  if (refGapDays > 49) {
    return {
      level,
      fourWeekChange: emptyEntry("NFCI", policy.lagAdjusted),
    };
  }

  return {
    level,
    fourWeekChange: {
      value: picked.point.value - refPoint.value,
      observationDate: picked.point.date,
      effectiveAvailableDate: picked.effectiveAvailableDate,
      lagAdjusted: policy.lagAdjusted,
      seriesId: "NFCI",
    },
  };
}

/**
 * Mirrors `lib/data/adapters/nasdaq.ts`: computes 20-session relative return
 * across the latest 21 common trading sessions on or before `weekEndDate`.
 */
function resolvePairRelativeReturn(
  first: readonly RawSeriesPoint[],
  second: readonly RawSeriesPoint[],
  weekEndDate: string,
  seriesId: string,
): HistoricalInputEntry {
  if (first.length < 21 || second.length < 21) {
    return emptyEntry(seriesId, false);
  }

  const firstMaxIdx = findLastIndexOnOrBefore(first, weekEndDate);
  const secondMaxIdx = findLastIndexOnOrBefore(second, weekEndDate);
  if (firstMaxIdx < 20 || secondMaxIdx < 20) {
    return emptyEntry(seriesId, false);
  }

  // Latest trading day must be within 14 calendar days of Friday weekEndDate
  if (
    (parseUtcDateMs(weekEndDate) - parseUtcDateMs(first[firstMaxIdx].date)) / DAY_MS > 14 ||
    (parseUtcDateMs(weekEndDate) - parseUtcDateMs(second[secondMaxIdx].date)) / DAY_MS > 14
  ) {
    return emptyEntry(seriesId, false);
  }

  let i = firstMaxIdx;
  let j = secondMaxIdx;
  let latestCommon: { date: string; a: number; b: number } | null = null;
  let commonCount = 0;
  let baseCommon: { date: string; a: number; b: number } | null = null;

  while (i >= 0 && j >= 0) {
    const aDate = first[i].date;
    const bDate = second[j].date;
    if (aDate === bDate) {
      if (commonCount === 0) {
        latestCommon = { date: aDate, a: first[i].value, b: second[j].value };
      }
      if (commonCount === 20) {
        baseCommon = { date: aDate, a: first[i].value, b: second[j].value };
        break;
      }
      commonCount += 1;
      i -= 1;
      j -= 1;
    } else if (aDate > bDate) {
      i -= 1;
    } else {
      j -= 1;
    }
  }

  if (
    !latestCommon ||
    !baseCommon ||
    baseCommon.a === 0 ||
    baseCommon.b === 0 ||
    latestCommon.b === 0
  ) {
    return emptyEntry(seriesId, false);
  }

  const value =
    ((latestCommon.a / baseCommon.a) / (latestCommon.b / baseCommon.b) - 1) * 100;

  return {
    value,
    observationDate: latestCommon.date,
    effectiveAvailableDate: latestCommon.date,
    lagAdjusted: false,
    seriesId,
  };
}

function computeTrailingDrawdownPct(
  spxPoints: readonly RawSeriesPoint[],
  weekEndDate: string,
): { spxClose: number | null; spxDrawdownPct: number | null } {
  const idx = findLastIndexOnOrBefore(spxPoints, weekEndDate);
  if (idx < 0) {
    return { spxClose: null, spxDrawdownPct: null };
  }
  const latest = spxPoints[idx];
  const ageDays = (parseUtcDateMs(weekEndDate) - parseUtcDateMs(latest.date)) / DAY_MS;
  if (ageDays > 14 || latest.value <= 0) {
    return { spxClose: null, spxDrawdownPct: null };
  }

  const startIdx = Math.max(0, idx - 251);
  let peak = latest.value;
  for (let i = startIdx; i <= idx; i += 1) {
    if (spxPoints[i].value > peak) {
      peak = spxPoints[i].value;
    }
  }
  const drawdown = peak > 0 ? (latest.value / peak - 1) * 100 : null;
  return {
    spxClose: Number(latest.value.toFixed(2)),
    spxDrawdownPct: drawdown === null ? null : Number(drawdown.toFixed(2)),
  };
}

function computeForwardSectorReturn(
  points: readonly RawSeriesPoint[],
  fromDate: string,
  toDate: string,
): number | null {
  const fromIdx = findLastIndexOnOrBefore(points, fromDate);
  const toIdx = findLastIndexOnOrBefore(points, toDate);
  if (fromIdx < 0 || toIdx < 0) return null;
  const fromAge = (parseUtcDateMs(fromDate) - parseUtcDateMs(points[fromIdx].date)) / DAY_MS;
  const toAge = (parseUtcDateMs(toDate) - parseUtcDateMs(points[toIdx].date)) / DAY_MS;
  if (fromAge > 14 || toAge > 14 || points[fromIdx].value <= 0) return null;
  return Number(((points[toIdx].value / points[fromIdx].value - 1) * 100).toFixed(2));
}

function computePillarStats(
  snapshots: readonly WeeklyMacroSnapshot[],
): PillarDistributionStats {
  const stats = {} as PillarDistributionStats;
  for (const pillarId of TIME_MACHINE_PILLAR_IDS) {
    const values: number[] = [];
    for (const snap of snapshots) {
      const score = snap.score.pillars[pillarId].score;
      if (score !== null && Number.isFinite(score)) {
        values.push(score);
      }
    }
    if (values.length === 0) {
      stats[pillarId] = { mean: 50, std: 1, count: 0 };
      continue;
    }
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const variance =
      values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
    const std = Math.sqrt(variance);
    stats[pillarId] = {
      mean: Number(mean.toFixed(4)),
      std: Number((std > 1e-6 ? std : 1).toFixed(4)),
      count: values.length,
    };
  }
  return stats;
}

export function buildTimeMachineDataset(
  bundle: RawHistoricalBundle,
  options: {
    startDate?: string;
    endDate?: string;
    generatedAt?: string;
  } = {},
): TimeMachineDataset {
  const fred: Record<string, RawSeriesPoint[]> = {};
  for (const [id, pts] of Object.entries(bundle.fred)) {
    fred[id] = normalizeSeriesPoints(pts);
  }
  const market: Record<string, RawSeriesPoint[]> = {};
  for (const [id, pts] of Object.entries(bundle.market)) {
    market[id] = normalizeSeriesPoints(pts);
  }

  const spxSeries =
    (market["^GSPC"] && market["^GSPC"].length > 0 ? market["^GSPC"] : market.SPY) ?? [];

  let latestRawDate = options.endDate;
  if (!latestRawDate) {
    const allLastDates = [...Object.values(fred), ...Object.values(market)]
      .map((series) => series.at(-1)?.date)
      .filter((d): d is string => Boolean(d));
    const maxDate = allLastDates.sort().at(-1) ?? "2026-01-02";
    latestRawDate = latestFridayOnOrBefore(maxDate);
  }

  const startDate = options.startDate ?? DEFAULT_START_DATE;
  const fridays = generateFridayDates(startDate, latestRawDate);
  const generatedAt = options.generatedAt ?? new Date().toISOString();

  const nfciSeries = fred.NFCI ?? [];
  const dgs2 = fred.DGS2 ?? [];
  const dgs10 = fred.DGS10 ?? [];
  const dfii10 = fred.DFII10 ?? [];
  const cpilfesl = fred.CPILFESL ?? [];
  const pcepilfe = fred.PCEPILFE ?? [];
  const payems = fred.PAYEMS ?? [];
  const unrate = fred.UNRATE ?? [];
  const hySpread = fred.BAMLH0A0HYM2 ?? [];
  const indpro = fred.INDPRO ?? [];
  const cp = fred.CP ?? [];
  const vix = fred.VIXCLS ?? [];

  const spy = market.SPY ?? [];
  const kre = market.KRE ?? [];
  const rsp = market.RSP ?? [];
  const iwm = market.IWM ?? [];
  const xli = market.XLI ?? [];
  const xlp = market.XLP ?? [];

  const snapshots: WeeklyMacroSnapshot[] = fridays.map((weekEndDate) => {
    const nfci = resolveNfciEntries(nfciSeries, weekEndDate);
    const inputs: SnapshotInputs = {
      "nfci-level": nfci.level,
      "nfci-four-week-change": nfci.fourWeekChange,
      "rates-2y": resolveLevelEntry(dgs2, weekEndDate, "DGS2"),
      "rates-10y": resolveLevelEntry(dgs10, weekEndDate, "DGS10"),
      "rates-real-10y": resolveLevelEntry(dfii10, weekEndDate, "DFII10"),
      "inflation-core-cpi": resolveYoyPercentEntry(cpilfesl, weekEndDate, "CPILFESL"),
      "inflation-core-pce": resolveYoyPercentEntry(pcepilfe, weekEndDate, "PCEPILFE"),
      "labor-payrolls": resolvePeriodChangeEntry(payems, weekEndDate, "PAYEMS"),
      "labor-unemployment": resolveLevelEntry(unrate, weekEndDate, "UNRATE"),
      "credit-hy-spreads": resolveLevelEntry(hySpread, weekEndDate, "BAMLH0A0HYM2"),
      "credit-regional-banks": resolvePairRelativeReturn(kre, spy, weekEndDate, "KRE/SPY"),
      "breadth-equal-weight": resolvePairRelativeReturn(rsp, spy, weekEndDate, "RSP/SPY"),
      "breadth-small-large": resolvePairRelativeReturn(iwm, spy, weekEndDate, "IWM/SPY"),
      "breadth-cyclicals-defensives": resolvePairRelativeReturn(xli, xlp, weekEndDate, "XLI/XLP"),
      "growth-industrial-production-yoy": resolveYoyPercentEntry(indpro, weekEndDate, "INDPRO"),
      "earnings-reported-profits-yoy": resolveYoyPercentEntry(cp, weekEndDate, "CP"),
      "positioning-vix": resolveLevelEntry(vix, weekEndDate, "VIXCLS"),
    };

    for (const key of Object.keys(inputs) as TimeMachineInputKey[]) {
      const entry = inputs[key];
      if (entry.value !== null) {
        entry.value = Number(entry.value.toFixed(4));
      }
    }

    const score = scoreFromSnapshotInputs(inputs, generatedAt);
    const { spxClose, spxDrawdownPct } = computeTrailingDrawdownPct(spxSeries, weekEndDate);

    const sectorRel20d = {} as Record<SectorEtfSymbol, number | null>;
    for (const sym of SECTOR_ETF_SYMBOLS) {
      const etfSeries = market[sym] ?? [];
      const rel = resolvePairRelativeReturn(etfSeries, spy, weekEndDate, `${sym}/SPY`);
      sectorRel20d[sym] = rel.value === null ? null : Number(rel.value.toFixed(2));
    }

    return {
      weekEndDate,
      inputs,
      score,
      marketContext: {
        spxClose,
        spxDrawdownPct,
        fwdReturn3mPct: null,
        fwdReturn6mPct: null,
        fwdReturn12mPct: null,
        topSector3m: null,
        worstSector3m: null,
        sectorRel20d,
      },
    };
  });

  // Populate descriptive forward market and sector outcomes
  for (let i = 0; i < snapshots.length; i += 1) {
    const snap = snapshots[i];
    const baseSpx = snap.marketContext.spxClose;
    if (baseSpx !== null && baseSpx > 0) {
      const fwd3m = snapshots[i + 13]?.marketContext.spxClose ?? null;
      const fwd6m = snapshots[i + 26]?.marketContext.spxClose ?? null;
      const fwd12m = snapshots[i + 52]?.marketContext.spxClose ?? null;
      snap.marketContext.fwdReturn3mPct =
        fwd3m !== null ? Number(((fwd3m / baseSpx - 1) * 100).toFixed(2)) : null;
      snap.marketContext.fwdReturn6mPct =
        fwd6m !== null ? Number(((fwd6m / baseSpx - 1) * 100).toFixed(2)) : null;
      snap.marketContext.fwdReturn12mPct =
        fwd12m !== null ? Number(((fwd12m / baseSpx - 1) * 100).toFixed(2)) : null;
    }

    const fwdWeek = snapshots[i + 13];
    if (fwdWeek) {
      const sectorReturns: SectorOutcomeExtremum[] = [];
      for (const sym of SECTOR_ETF_SYMBOLS) {
        const ret = computeForwardSectorReturn(
          market[sym] ?? [],
          snap.weekEndDate,
          fwdWeek.weekEndDate,
        );
        if (ret !== null) {
          sectorReturns.push({ symbol: sym, returnPct: ret });
        }
      }
      if (sectorReturns.length > 0) {
        sectorReturns.sort((a, b) => b.returnPct - a.returnPct);
        snap.marketContext.topSector3m = sectorReturns[0];
        snap.marketContext.worstSector3m = sectorReturns[sectorReturns.length - 1];
      }
    }
  }

  // Round input values slightly for compact static JSON while preserving precision
  for (const snap of snapshots) {
    for (const key of Object.keys(snap.inputs) as TimeMachineInputKey[]) {
      const entry = snap.inputs[key];
      if (entry.value !== null) {
        entry.value = Number(entry.value.toFixed(4));
      }
    }
    if (snap.score.exactComposite !== null) {
      snap.score.exactComposite = Number(snap.score.exactComposite.toFixed(4));
    }
    for (const pillarId of TIME_MACHINE_PILLAR_IDS) {
      const pillar = snap.score.pillars[pillarId];
      if (pillar.exactContribution !== null) {
        pillar.exactContribution = Number(pillar.exactContribution.toFixed(4));
      }
    }
  }

  const pillarStats = computePillarStats(snapshots);

  return {
    version: "history-v2-alpha",
    methodologyVersion: "macro-risk-v2-alpha",
    generatedAt,
    startDate: snapshots[0]?.weekEndDate ?? startDate,
    endDate: snapshots.at(-1)?.weekEndDate ?? latestRawDate,
    weekCount: snapshots.length,
    pillarStats,
    snapshots,
  };
}
