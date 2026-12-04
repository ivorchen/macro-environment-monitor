export type PromptLocale = "en" | "zh-CN" | "zh-TW";

function reportDateInNewYork(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function buildStandaloneMacroPrompt(options?: {
  reportDate?: string;
  locale?: PromptLocale;
}): string {
  const reportDate = options?.reportDate ?? reportDateInNewYork(new Date());
  const locale = options?.locale ?? "en";

  const languageLine =
    locale === "zh-CN"
      ? "Write the entire briefing in idiomatic Simplified Chinese (简体中文), keeping standard tickers, index names, and institutional acronyms in English."
      : locale === "zh-TW"
        ? "Write the entire briefing in idiomatic Traditional Chinese (繁體中文), keeping standard tickers, index names, and institutional acronyms in English."
        : "Write the entire briefing in clear, concise English.";

  return [
    `Date: ${reportDate} (U.S. Eastern).`,
    "Prepare a concise, institutional-grade U.S. equities macro briefing using live/latest verified public data. Do not rely on any external dashboard summary—verify primary sources directly.",
    "",
    "1. Macro Pillars",
    "Cover Fed policy and rate expectations, inflation, labor, growth/recession risk, earnings/valuations, liquidity, credit, energy (Brent/WTI where relevant), and geopolitical/policy risks.",
    "",
    "2. Financial Conditions",
    "Include a structured table with the latest US 2Y/10Y/30Y Treasury yields, HY OAS, IG OAS, S&P 500, broad trade-weighted USD, VIX, EFFR, and Chicago Fed NFCI/ANFCI. Show 1D, 1W, and 1M changes where available, trend, and easing/tightening contribution. Include GS FCI only if reliably sourced.",
    "Classify overall financial conditions and regime (risk-on / neutral / risk-off), flag cross-signal divergences, and explicitly distinguish benign easing from fear-driven easing.",
    "",
    "3. U.S. Equities, Leadership & Catalysts",
    "Discuss S&P 500, Nasdaq, and broad market leadership/breadth (large-cap vs. equal-weight vs. small-cap, growth vs. value, cyclicals vs. defensives), key changes since the prior session/week, and upcoming macro and policy catalysts.",
    "",
    "4. Capital Flows & Sector Rotation",
    "Provide the latest verified daily, weekly, and monthly net inflows/outflows where available across U.S. and international equities, growth/value/small caps, sectors, Treasuries, IG/HY bonds, cash/money market funds, gold, and crypto.",
    "Monitor SPY, QQQ, RSP, IWM, XLK, XLF, XLU, XLP, XLE, XLB, XLRE, SGOV/BIL, and HYG/LQD. Report major flows in USD and relative strength ratios: IWM/QQQ, RSP/SPY, XLU/XLK, and HYG/LQD.",
    "Explicitly distinguish actual fund subscriptions/redemptions from price rotation, trading volume, AUM changes, and speculative positioning. Assess whether capital is rotating or de-risking, and whether credit and flows confirm equity moves.",
    "",
    "5. Source, Calendar & Discipline Rules",
    "- Cite authoritative sources (FRED, U.S. Treasury, Federal Reserve, Chicago Fed, BEA, BLS, Cboe, ICI, SEC, and ETF issuer data) with observation dates and publication lags.",
    "- Avoid double counting and never fabricate missing data; label unavailable figures clearly.",
    "- On Fridays, add a brief weekly recap; on U.S. market holidays, label the closure and use the last completed session.",
    "- Keep commentary objective, descriptive, and non-prescriptive (no trade execution or individualized investment advice).",
    `- ${languageLine}`,
  ].join("\n");
}
