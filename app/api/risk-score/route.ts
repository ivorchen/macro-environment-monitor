import { NextResponse } from "next/server";

import { createRedisIndicatorCache } from "@/lib/data/redis-cache";
import { loadIndicatorReadings } from "@/lib/data/load-readings";
import { loadNfciYtd } from "@/lib/data/nfci";
import { getWorkerStorage } from "@/lib/data/platform-storage";
import { calculateRiskScore, type WeeklyRiskBaseline } from "@/lib/risk-score";
import { loadTimeMachineHistory } from "@/lib/time-machine/history-server";
import { weeklyBaselineAsset } from "@/lib/time-machine/worker-assets";
import { isoWeekKey, priorIsoWeekKey, selectPriorWeekBaseline } from "@/lib/weekly-baseline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WEEKLY_SNAPSHOT_TTL_SECONDS = 30 * 24 * 60 * 60;
const weeklyKey = (week: string) => `risk-score:weekly:v1:${week}`;

export async function GET(request: Request) {
  const now = new Date();
  const cache = createRedisIndicatorCache();
  const [indicators, nfci] = await Promise.all([
    loadIndicatorReadings({
      fredApiKey: process.env.FRED_API_KEY,
      blsApiKey: process.env.BLS_API_KEY,
      beaApiKey: process.env.BEA_API_KEY,
      censusApiKey: process.env.CENSUS_API_KEY,
      cache,
      now,
    }),
    loadNfciYtd({ fredApiKey: process.env.FRED_API_KEY, cache, now }),
  ]);
  const payload = calculateRiskScore({ readings: indicators.readings, nfci, generatedAt: now.toISOString() });

  let weeklyBaseline: WeeklyRiskBaseline | undefined;
  try {
    if (cache && payload.score !== null && !payload.includesLastKnownInputs) {
      const key = weeklyKey(isoWeekKey(now));
      const snapshot: WeeklyRiskBaseline = {
        weekEndDate: now.toISOString().slice(0, 10),
        score: payload.score,
        pillars: Object.fromEntries(payload.components.map((item) => [item.id, item.score])),
      };
      const previous = cache.backend === "kv" ? await cache.get<WeeklyRiskBaseline>(key) : null;
      if (JSON.stringify(previous) !== JSON.stringify(snapshot)) {
        await cache.set(key, snapshot, WEEKLY_SNAPSHOT_TTL_SECONDS);
      }
    }
    const priorWeek = priorIsoWeekKey(now);
    const stored = cache ? await cache.get<WeeklyRiskBaseline>(weeklyKey(priorWeek)) : null;
    const assets = getWorkerStorage()?.ASSETS;
    if (stored) {
      weeklyBaseline = stored;
    } else if (assets) {
      const response = await assets.fetch(new Request(new URL(weeklyBaselineAsset(priorWeek), request.url)));
      if (response.ok) weeklyBaseline = await response.json() as WeeklyRiskBaseline;
    } else {
      const history = await loadTimeMachineHistory();
      weeklyBaseline = selectPriorWeekBaseline(history.dataset.snapshots, now);
    }
  } catch {
    weeklyBaseline = undefined;
  }

  return NextResponse.json(
    { ...payload, ...(weeklyBaseline ? { weeklyBaseline } : {}) },
    {
      headers: {
        "Cache-Control": payload.includesLastKnownInputs
          ? "private, no-store"
          : "public, s-maxage=900, stale-while-revalidate=1800",
        "X-Methodology-Version": payload.methodologyVersion,
      },
    },
  );
}
