import { describe, expect, it } from "vitest";

import { buildStandaloneMacroPrompt } from "./standalone-macro-prompt";

describe("buildStandaloneMacroPrompt", () => {
  it("builds a standalone U.S. equities macro and capital flows prompt with no MEM dependency", () => {
    const prompt = buildStandaloneMacroPrompt({
      reportDate: "2026-12-03",
      locale: "en",
    });

    expect(prompt).toContain("Date: 2026-12-03 (U.S. Eastern).");
    expect(prompt).toContain("2. Financial Conditions");
    expect(prompt).toContain("4. Capital Flows & Sector Rotation");
    expect(prompt).toContain("US 2Y/10Y/30Y Treasury yields");
    expect(prompt).toContain("IWM/QQQ, RSP/SPY, XLU/XLK, and HYG/LQD");
    expect(prompt).toContain("FRED, U.S. Treasury, Federal Reserve, Chicago Fed, BEA, BLS, Cboe, ICI");
    expect(prompt).not.toContain("Macro Environment Monitor");
    expect(prompt).not.toContain("NVDA");
    expect(prompt).not.toContain("SOXL");
    expect(prompt).not.toContain("Canadian");
    expect(prompt).not.toContain("Market Dashboard Page");
  });

  it("adapts language instructions for Simplified and Traditional Chinese", () => {
    expect(buildStandaloneMacroPrompt({ reportDate: "2026-12-03", locale: "zh-CN" })).toContain(
      "Simplified Chinese",
    );
    expect(buildStandaloneMacroPrompt({ reportDate: "2026-12-03", locale: "zh-TW" })).toContain(
      "Traditional Chinese",
    );
  });
});
