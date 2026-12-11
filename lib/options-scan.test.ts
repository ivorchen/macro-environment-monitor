import { describe, expect, it } from "vitest";

import type { RiskScoreResponse } from "@/lib/risk-score";
import { optionsScanTaskPrompt } from "./options-scan-prompt";
import { getOptionsScanHorizon, getOptionsScanPosture, isOptionsScanStale, parseOptionsScanReport } from "./options-scan";

const now = new Date("2026-12-07T13:30:00Z");
const source = { label: "Example source", url: "https://example.com/market" };
const candidate = {
  ticker: "TEST",
  price: 100,
  changePercent: null,
  asOf: "2026-12-04T21:00:00Z",
  thesis: "Test directional thesis.",
  catalyst: null,
  entry: "Above 101",
  invalidation: "Below 98",
  risk: "Example risk.",
  earnings: null,
  pillarIds: ["breadth"],
  contract: {
    expiry: "2026-12-18", strike: 100, asOf: "2026-12-04", quoteStatus: "prior-session",
    bid: 2, ask: 2.25, openInterest: 25, impliedVolatility: 20,
  },
  sources: [source],
};
const archive = {
  version: 1,
  reportDate: "2026-12-06",
  sessionDate: "2026-12-07",
  generatedAt: null,
  kind: "next-session",
  macro: null,
  summary: "Example historical watchlist.",
  calls: [candidate],
  puts: [],
  sources: [source],
};


function macro(score: number): RiskScoreResponse {
  return {
    generatedAt: "2026-12-07T13:10:00Z",
    methodologyVersion: "macro-risk-v2-alpha",
    score,
    zone: "supportive",
    coverage: 94,
    components: (["liquidity", "rates", "inflation", "labor", "credit", "breadth", "growth", "earnings", "positioning"] as const)
      .map((id) => ({
        id, score: 65, weight: 10, contribution: 6.5, observationDate: "2026-12-04",
        inputsUsed: 1, inputsExpected: 1, rationale: "Test reading.",
      })),
  };
}

describe("Options Scan posture", () => {
  it("keeps 60 cautious, moves above 60, and applies the defensive band at 40", () => {
    expect(getOptionsScanPosture(macro(61), now)).toBe("aggressive");
    expect(getOptionsScanPosture(macro(60), now)).toBe("cautious");
    expect(getOptionsScanPosture(macro(40), now)).toBe("defensive");
  });

  it("uses confirmation pillars and disagreement outside them", () => {
    const risk = macro(71);
    risk.components.find((item) => item.id === "credit")!.score = 40;
    expect(getOptionsScanPosture(risk, now)).toBe("cautious");

    const mixed = macro(70);
    for (const pillar of mixed.components) {
      if (["inflation", "labor", "earnings"].includes(pillar.id)) pillar.score = 35;
    }
    expect(getOptionsScanPosture(mixed, now)).toBe("cautious");
  });

  it("restricts missing, low-coverage, and stale data to watchlist mode", () => {
    expect(getOptionsScanPosture(null, now)).toBe("watchlist");
    expect(getOptionsScanPosture({ ...macro(75), coverage: 74 }, now)).toBe("watchlist");
    expect(getOptionsScanPosture({ ...macro(75), includesLastKnownInputs: true }, now)).toBe("watchlist");
    expect(getOptionsScanPosture({ ...macro(75), generatedAt: "2026-12-05T23:00:00Z" }, now)).toBe("watchlist");
  });
});

describe("Options Scan source data", () => {
  it("keeps the archive historical with an absent macro snapshot", () => {
    const report = parseOptionsScanReport(archive, true);
    expect(report.macro).toBeNull();
    expect(report.calls[0].contract).toMatchObject({ quoteStatus: "prior-session", asOf: "2026-12-04", openInterest: 25 });
    expect(isOptionsScanStale(report, now)).toBe(true);
  });

  it("requires exact quote provenance and unique tickers", () => {
    const candidate = archive.calls[0];
    expect(() => parseOptionsScanReport({ ...archive, calls: [candidate, candidate] }, true)).toThrow("must be a distinct");
    expect(() => parseOptionsScanReport({
      ...archive, calls: [{ ...candidate, contract: { ...candidate.contract, quoteStatus: "current" } }],
    }, true)).toThrow("target session");
    expect(() => parseOptionsScanReport({
      ...archive, sources: [{ label: "Invalid", url: "javascript:alert(1)" }],
    }, true)).toThrow("HTTPS URL");
  });

  it("rejects a truncated nine-pillar snapshot", () => {
    const risk = macro(70);
    expect(() => parseOptionsScanReport({
      ...archive, macro: { ...risk, components: risk.components.slice(0, -1) },
    }, true)).toThrow("exactly one of each of the nine pillars");
  });

  it("keeps legacy reports on the two-week horizon and validates complete extended horizons", () => {
    const legacy = parseOptionsScanReport(archive, true);
    expect(getOptionsScanHorizon(legacy, "twoWeeks")!.calls).toHaveLength(1);
    expect(getOptionsScanHorizon(legacy, "oneMonth")).toBeNull();

    const extended = parseOptionsScanReport({
      ...archive,
      horizons: { oneMonth: { calls: [], puts: [] }, oneYear: { calls: [], puts: [] } },
    }, true);
    expect(getOptionsScanHorizon(extended, "oneYear")).toEqual({ calls: [], puts: [] });
    expect(() => parseOptionsScanReport({ ...archive, horizons: { oneMonth: { calls: [], puts: [] } } }, true))
      .toThrow("complete oneMonth and oneYear sides");
  });
});


it("provides a standalone scan prompt without private publishing instructions", () => {
  const prompt = optionsScanTaskPrompt("https://example.com");
  expect(prompt).toContain("https://example.com/api/risk-score");
  expect(prompt).toContain('"oneYear"');
  expect(prompt).toContain("downloadable .json file");
  expect(prompt).toContain('Use kind "next-session" whenever sessionDate is later');
  expect(prompt).not.toMatch(/google drive|drive\.google\.com|options-scan-YYYY|upload|daily at 8:30/i);
});
