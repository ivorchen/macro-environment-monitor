import { NextResponse } from "next/server";

import { hasCompleteLatestWeek, loadFundFlows } from "@/lib/data/fund-flows";
import { createRedisIndicatorCache } from "@/lib/data/redis-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await loadFundFlows({ cache: createRedisIndicatorCache() });
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": payload.status === "available" && hasCompleteLatestWeek(payload)
        ? "public, s-maxage=3600"
        : "no-store",
    },
  });
}
