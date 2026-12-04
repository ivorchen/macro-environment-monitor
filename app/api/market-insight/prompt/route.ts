import { NextResponse } from "next/server";

import { reportDateInNewYork } from "@/lib/data/market-insight";
import {
  buildStandaloneMacroPrompt,
  type PromptLocale,
} from "@/lib/standalone-macro-prompt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseLocale(value: string | null): PromptLocale {
  if (value === "zh-CN" || value === "zh-TW") return value;
  return "en";
}

export async function GET(request: Request) {
  const now = new Date();
  const url = new URL(request.url);
  const locale = parseLocale(url.searchParams.get("locale"));
  const reportDate = reportDateInNewYork(now);
  const generatedAt = now.toISOString();

  return NextResponse.json(
    {
      prompt: buildStandaloneMacroPrompt({ reportDate, locale }),
      reportDate,
      generatedAt,
      locale,
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    },
  );
}
