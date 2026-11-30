import { NextResponse } from "next/server";

import { loadTimeMachineHistoryBundle } from "@/lib/time-machine/history-server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const bundle = await loadTimeMachineHistoryBundle();
    const acceptEncoding = request.headers.get("accept-encoding") ?? "";
    const supportsGzip = acceptEncoding.includes("gzip");

    const headers: Record<string, string> = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "Vary": "Accept-Encoding",
      "X-Methodology-Version": bundle.data.dataset.methodologyVersion,
    };

    if (supportsGzip) {
      headers["Content-Encoding"] = "gzip";
      return new NextResponse(new Uint8Array(bundle.gzipBytes), { status: 200, headers });
    }

    return new NextResponse(new Uint8Array(bundle.jsonBytes), { status: 200, headers });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to load historical Time Machine archive.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
