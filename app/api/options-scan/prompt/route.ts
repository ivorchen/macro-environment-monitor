import { optionsScanTaskPrompt } from "@/lib/options-scan-prompt";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const current = new URL(request.url);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(current.hostname);
  const origin = local && process.env.APP_URL ? process.env.APP_URL : current.origin;
  return new Response(optionsScanTaskPrompt(origin), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}
