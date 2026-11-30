import { NextResponse } from "next/server";

import { createRedisIndicatorCache } from "@/lib/data/redis-cache";
import { loadReleaseRevisions } from "@/lib/data/release-revision";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await loadReleaseRevisions({
    apiKey: process.env.FRED_API_KEY,
    cache: createRedisIndicatorCache(),
  });
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=21600",
      "X-Data-Cache": `${payload.cache.backend}; status=${payload.cache.status}`,
    },
  });
}
