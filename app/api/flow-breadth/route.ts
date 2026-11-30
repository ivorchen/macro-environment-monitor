import { NextResponse } from "next/server";
import { loadFlowBreadth } from "@/lib/data/flow-breadth";
import { createRedisIndicatorCache } from "@/lib/data/redis-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await loadFlowBreadth({ cache: createRedisIndicatorCache() });
  return NextResponse.json(payload, {
    headers: { "Cache-Control": payload.points.length ? "public, s-maxage=3600" : "no-store" },
  });
}
