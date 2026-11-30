import {
  PILLAR_WEIGHTS,
  TIME_MACHINE_PILLAR_IDS,
  type EpisodeBookmark,
  type PillarDistributionStats,
  type SnapshotScoreSummary,
  type TimeMachinePillarId,
  type WeeklyMacroSnapshot,
} from "./types";

const DAY_MS = 24 * 60 * 60 * 1_000;
const WEEK_MS = 7 * DAY_MS;

export interface AnalogPillarPair {
  pillarId: TimeMachinePillarId;
  queryScore: number | null;
  analogScore: number | null;
}

export interface AnalogMatch {
  snapshot: WeeklyMacroSnapshot;
  distance: number;
  similarityPct: number;
  overlappingPillars: number;
  totalPillars: number;
  pillarPairs: AnalogPillarPair[];
  episode: EpisodeBookmark | null;
}

export interface FindAnalogsOptions {
  queryPillars: SnapshotScoreSummary["pillars"];
  snapshots: readonly WeeklyMacroSnapshot[];
  pillarStats: PillarDistributionStats;
  episodes?: readonly EpisodeBookmark[];
  topK?: number;
  minOverlap?: number;
  exclusionWeeks?: number;
  excludeAroundDate?: string | null;
}

function parseDateMs(dateStr: string): number {
  return Date.parse(`${dateStr}T00:00:00Z`);
}

function findEpisodeForDate(
  weekEndDate: string,
  episodes: readonly EpisodeBookmark[],
): EpisodeBookmark | null {
  for (const ep of episodes) {
    if (weekEndDate >= ep.startDate && weekEndDate <= ep.endDate) {
      return ep;
    }
  }
  return null;
}

export function findHistoricalAnalogs(options: FindAnalogsOptions): AnalogMatch[] {
  const {
    queryPillars,
    snapshots,
    pillarStats,
    episodes = [],
    topK = 5,
    minOverlap = 6,
    exclusionWeeks = 26,
    excludeAroundDate = null,
  } = options;

  const excludeCenterMs = excludeAroundDate ? parseDateMs(excludeAroundDate) : null;
  const exclusionSpanMs = exclusionWeeks * WEEK_MS;

  const activeQueryDims: Array<{
    pillarId: TimeMachinePillarId;
    qScore: number;
    weight: number;
    invSigmaSq: number;
  }> = [];

  for (const pillarId of TIME_MACHINE_PILLAR_IDS) {
    const qScore = queryPillars[pillarId]?.score ?? null;
    if (qScore === null) continue;
    const stat = pillarStats[pillarId];
    const sigma = stat && stat.std > 1e-6 ? stat.std : 1;
    activeQueryDims.push({
      pillarId,
      qScore,
      weight: PILLAR_WEIGHTS[pillarId],
      invSigmaSq: 1 / (sigma * sigma),
    });
  }

  const dimCount = activeQueryDims.length;
  const candidates: Array<{
    snapshot: WeeklyMacroSnapshot;
    distance: number;
    overlappingPillars: number;
    ms: number;
  }> = [];

  if (dimCount >= minOverlap) {
    for (let s = 0; s < snapshots.length; s += 1) {
      const snap = snapshots[s];
      const snapMs = parseDateMs(snap.weekEndDate);
      if (
        excludeCenterMs !== null &&
        Math.abs(snapMs - excludeCenterMs) <= exclusionSpanMs
      ) {
        continue;
      }

      let weightedSqSum = 0;
      let weightSum = 0;
      let overlapCount = 0;
      const snapPillars = snap.score.pillars;

      for (let d = 0; d < dimCount; d += 1) {
        const dim = activeQueryDims[d];
        const yScore = snapPillars[dim.pillarId]?.score;
        if (yScore === null || yScore === undefined) {
          continue;
        }
        const diff = dim.qScore - yScore;
        weightedSqSum += dim.weight * diff * diff * dim.invSigmaSq;
        weightSum += dim.weight;
        overlapCount += 1;
      }

      if (overlapCount < minOverlap || weightSum <= 0) {
        continue;
      }

      const distance = Math.sqrt(weightedSqSum / weightSum);
      candidates.push({
        snapshot: snap,
        distance,
        overlappingPillars: overlapCount,
        ms: snapMs,
      });
    }
  }

  candidates.sort((a, b) => {
    if (a.distance !== b.distance) return a.distance - b.distance;
    return b.snapshot.weekEndDate.localeCompare(a.snapshot.weekEndDate);
  });

  const selected: AnalogMatch[] = [];
  const selectedMs: number[] = [];

  for (const candidate of candidates) {
    if (selected.length >= topK) break;
    const tooClose = selectedMs.some(
      (chosenMs) => Math.abs(candidate.ms - chosenMs) <= exclusionSpanMs,
    );
    if (tooClose) continue;

    selectedMs.push(candidate.ms);
    const similarityPct = Math.round(
      Math.min(100, Math.max(0, 100 * Math.exp(-0.5 * candidate.distance))),
    );

    const pillarPairs: AnalogPillarPair[] = TIME_MACHINE_PILLAR_IDS.map((pillarId) => ({
      pillarId,
      queryScore: queryPillars[pillarId]?.score ?? null,
      analogScore: candidate.snapshot.score.pillars[pillarId]?.score ?? null,
    }));

    selected.push({
      snapshot: candidate.snapshot,
      distance: Number(candidate.distance.toFixed(4)),
      similarityPct,
      overlappingPillars: candidate.overlappingPillars,
      totalPillars: TIME_MACHINE_PILLAR_IDS.length,
      pillarPairs,
      episode: findEpisodeForDate(candidate.snapshot.weekEndDate, episodes),
    });
  }

  return selected;
}
