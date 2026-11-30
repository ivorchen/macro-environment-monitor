import type { RiskScoreResponse } from "@/lib/risk-score";

import {
  MarketInsightError,
  validatePublishedInsight,
  type DailyMarketInsight,
} from "./market-insight";
import type { NfciYtdResponse } from "./nfci";
import type { IndicatorReading } from "./types";

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export interface GeminiInsightContext {
  reportDate: string;
  generatedAt: string;
  riskScore: RiskScoreResponse;
  readings: IndicatorReading[];
  nfci: NfciYtdResponse;
}

const CONTENT_SCHEMA = {
  type: "OBJECT",
  required: ["brief", "detailed"],
  properties: {
    brief: { type: "STRING" },
    detailed: {
      type: "OBJECT",
      required: ["headline", "overview", "keySignals", "risks", "watchNext"],
      properties: {
        headline: { type: "STRING" },
        overview: { type: "STRING" },
        keySignals: { type: "ARRAY", items: { type: "STRING" } },
        risks: { type: "ARRAY", items: { type: "STRING" } },
        watchNext: { type: "ARRAY", items: { type: "STRING" } },
      },
    },
  },
} as const;

const INSIGHT_RESPONSE_SCHEMA = {
  type: "OBJECT",
  required: ["brief", "detailed", "translations"],
  properties: {
    brief: { type: "STRING" },
    detailed: CONTENT_SCHEMA.properties.detailed,
    translations: {
      type: "OBJECT",
      required: ["zh-CN", "zh-TW"],
      properties: {
        "zh-CN": CONTENT_SCHEMA,
        "zh-TW": CONTENT_SCHEMA,
      },
    },
  },
} as const;

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function buildContextPayload(context: GeminiInsightContext) {
  return {
    reportDate: context.reportDate,
    compositeRiskScore: {
      score: context.riskScore.score,
      zone: context.riskScore.zone,
      coveragePct: context.riskScore.coverage,
      methodologyVersion: context.riskScore.methodologyVersion,
    },
    pillars: context.riskScore.components.map((component) => ({
      id: component.id,
      score: component.score,
      // Risk-score weights are already expressed as percentage points (10, 15, ...).
      weightPct: Math.round(component.weight),
      observationDate: component.observationDate,
      isAlphaProxy:
        component.id === "growth" ||
        component.id === "earnings" ||
        component.id === "positioning",
      rationale: component.rationale,
    })),
    nfci: context.nfci.statistics
      ? {
          latestDate: context.nfci.statistics.latest.date,
          latestValue: Number(context.nfci.statistics.latest.value.toFixed(3)),
          fourWeekChange:
            context.nfci.statistics.fourWeekChange !== null
              ? Number(context.nfci.statistics.fourWeekChange.toFixed(3))
              : null,
          direction: context.nfci.statistics.direction,
        }
      : { freshness: context.nfci.freshness },
    readings: context.readings
      .filter((reading) => reading.freshness !== "unavailable")
      .map((reading) => ({
        id: reading.id,
        pillar: reading.pillarId,
        name: reading.indicator,
        provider: reading.providerShort,
        value: reading.displayValue,
        observationDate: reading.observationDate,
        freshness: reading.freshness,
      })),
  };
}

export async function generateMarketInsightWithGemini(options: {
  apiKey: string;
  model?: string;
  context: GeminiInsightContext;
  fetchImpl?: typeof fetch;
}): Promise<DailyMarketInsight> {
  const model = options.model?.trim() || DEFAULT_GEMINI_MODEL;
  const fetchFn = options.fetchImpl ?? fetch;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const prompt = [
    "You are a disciplined U.S. equity macro analyst writing the daily market briefing for Macro Environment Monitor.",
    "Synthesize ONLY the verified macro observations provided below into concise, objective, non-predictive commentary (no trade recommendations or price targets).",
    "Rules:",
    "1. Cite only numbers and observation dates present in the input payload.",
    "2. Respect proxy framing: Growth uses industrial production YoY, Earnings uses corporate profits YoY, Positioning uses VIX sentiment.",
    "3. Output English in `brief` (1 crisp sentence) and `detailed` (`headline`, `overview` in 2-3 sentences, 3-4 `keySignals`, 2-3 `risks`, 2-3 `watchNext`).",
    "4. Provide idiomatic financial translations under `translations[\"zh-CN\"]` (Simplified Chinese) and `translations[\"zh-TW\"]` (Traditional Chinese) matching the same schema.",
    "",
    "Input macro snapshot JSON:",
    JSON.stringify(buildContextPayload(options.context)),
  ].join("\n");

  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": options.apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: "application/json",
          responseSchema: INSIGHT_RESPONSE_SCHEMA,
        },
      }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new MarketInsightError(
      "Could not reach the Gemini API to generate a market insight.",
      "generation-failed",
    );
  }

  if (!response.ok) {
    let reason = `HTTP ${response.status}`;
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      if (errBody.error?.message) {
        reason = errBody.error.message.slice(0, 180);
      }
    } catch {
      // Ignore unparseable error payloads.
    }
    throw new MarketInsightError(`Gemini API request failed (${reason}).`, "generation-failed");
  }

  let body: {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  try {
    body = (await response.json()) as typeof body;
  } catch {
    throw new MarketInsightError("Gemini API returned invalid JSON.", "generation-failed");
  }

  const rawText = body.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new MarketInsightError("Gemini API returned an empty response.", "generation-failed");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripMarkdownFences(rawText));
  } catch {
    throw new MarketInsightError("Gemini API output was not valid JSON.", "invalid-report");
  }

  const record = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  return validatePublishedInsight({
    ...record,
    reportDate: options.context.reportDate,
    generatedAt: options.context.generatedAt,
    model,
  });
}
