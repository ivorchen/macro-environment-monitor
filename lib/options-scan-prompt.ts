import {
  OPTIONS_SCAN_AGGRESSIVE_ABOVE,
  OPTIONS_SCAN_CONTEXT_MAX_AGE_MS,
  OPTIONS_SCAN_DEFENSIVE_AT_MOST,
  OPTIONS_SCAN_MAX_ADVERSE_PILLARS,
  OPTIONS_SCAN_MAX_BYTES,
  OPTIONS_SCAN_MIN_COVERAGE,
  OPTIONS_SCAN_WEAK_PILLAR_AT_MOST,
} from "./options-scan";

export function optionsScanTaskPrompt(appOrigin: string) {
  const riskScoreUrl = new URL("/api/risk-score", appOrigin);
  const contextMaxHours = OPTIONS_SCAN_CONTEXT_MAX_AGE_MS / (60 * 60 * 1_000);

  return `Run Premarket Options Scan daily at 8:30 a.m. America/Toronto. Research liquid U.S.-listed stocks and ETFs for buying calls and puts. Return 10 ranked calls and 10 ranked puts at each horizon: two weeks, one calendar month, and one calendar year from the target trading session. Check all six lists have 10 unique tickers each, for 60 setups total. A ticker may appear in different lists when each horizon and direction has its own supported thesis, entry, and invalidation. Use listed expiries closest to 14 calendar days, one calendar month, and one calendar year respectively. Check the U.S. exchange calendar. On weekends and holidays, produce a next-session watchlist with the last completed session's observations.

Build a common research universe across liquid large-cap stocks, index ETFs, and sector ETFs. Verify each underlying price once and reuse that observation across applicable horizons. Widen the universe and check alternative data sources until all six lists are full. Rank fully verified contracts first. Include conditional underlying setups with verified prices and sources when chain evidence is incomplete, using the unverified or null contract fields below. If a list still falls short after the expanded search, state which list and how many setups it contains. Never invent a price, timestamp, catalyst, listing, or premium.

First, fetch ${riskScoreUrl.href}. Use the app's returned score, coverage, generatedAt, includesLastKnownInputs, nine components, and optional weeklyBaseline. Include the exact JSON snapshot in macro. If the API fails or does not return usable macro context, visit https://stocks.mem-dev.work/ Overview and use only the visible Current regime score, input coverage, nine pillar scores/coverage counts, and Weekly scorecard descriptors/proxy notes as verified fallback context; cite that homepage in sources. Do not fabricate an API/schema snapshot. If a full snapshot cannot be authenticated, keep macro null, use verified fallback figures only as context and watchlist guidance, and do not present a contract as actionable. Name the Overview macro regime from the returned zone when available. Overview uses Defensive at 0–20, Cautious at 21–40, Mixed signals at 41–60, Supportive at 61–80, and Euphoric above 80. Describe the scan’s trade-selection approach separately from that label. Apply these trade-selection rules in order:
- Watchlist only for an unavailable score, last-known inputs, coverage below ${OPTIONS_SCAN_MIN_COVERAGE}%, or macro retrieval more than ${contextMaxHours} hours old. Do not infer an app score or present a contract as actionable.
- Use defensive screening at ${OPTIONS_SCAN_DEFENSIVE_AT_MOST} or below. Prioritize liquid index or sector ETFs and selective weak names for puts. Require confirmation and make calls exceptional. Screen out setups dominated by an upcoming binary event or costly premium.
- Use selective entries when the regime is Mixed signals (${OPTIONS_SCAN_DEFENSIVE_AT_MOST + 1}–${OPTIONS_SCAN_AGGRESSIVE_ABOVE}, inclusive). Favor liquid, near-the-money or modestly in-the-money contracts with stronger entry confirmation. Prefer defensive relative-strength calls and clear relative-weakness puts. Rank less-confirmed ideas lower with stricter entry conditions and flag crowded directional exposure.
- Moderately aggressive above ${OPTIONS_SCAN_AGGRESSIVE_ABOVE} only when liquidity, credit, and breadth are all above ${OPTIONS_SCAN_WEAK_PILLAR_AT_MOST} and at most ${OPTIONS_SCAN_MAX_ADVERSE_PILLARS} of the nine pillars are weak (${OPTIONS_SCAN_WEAK_PILLAR_AT_MOST} or below) or missing. Favor confirmed relative-strength calls and allow selective higher-beta momentum. Keep genuinely weak names and hedges on the put list. Keep the same source and contract-quality checks. If those pillar checks fail, use the same selective-entry rules.

Assess each pillar using its score, observation date, rationale and weekly change where available. Use liquidity and credit for risk capacity, rates and inflation for duration sensitivity, labor and growth for cyclicality, breadth for participation and sector confirmation, earnings for catalyst risk, and positioning for volatility and crowding. The growth, earnings and positioning pillars are proxies. Explain which pillars support or conflict with the ranking. A high overall score should not override a materially adverse signal for a particular ticker. In the summary name the macro regime and explain the trade-selection approach, the cross-pillar conflicts and missing data, major events before expiry, and any concentration across the setups. Compare the expected underlying move with verified premium and expiration breakeven when available.

Use source-backed underlying prices or premarket moves with exact timestamps. Give thesis, catalyst, underlying entry trigger and invalidation, main risk, and verified earnings date where available. Verify the exact ticker, side, expiry and strike in the chain. Timestamp option bid and ask, open interest and implied volatility, and label the quote current, delayed, prior-session or unverified. If only the listing is verified, leave unverified metrics null. If the exact listing cannot be verified, set contract to null. Don't use a prior close or last trade as current bid–ask. If a time or metric cannot be verified, omit that observation. Cite the real HTTPS source URLs used. Exclude names if you cannot verify the underlying quote with a timestamp. Deliver a research report with conditional setups.

Return the complete report as one JSON object. If file creation is available, deliver a downloadable .json file and show its six list counts in the message. Otherwise return the object directly without surrounding markdown. Count each list before delivery. If the scheduled task has a configured Google Drive destination, replace the existing JSON file contents at the exact configured file ID, preserve its permissions, and verify the file metadata. If Drive upload fails, retain the downloadable JSON and report the failure. The publisher transfers the JSON object to Macro Environment Monitor. Use exactly this shape:
{
  "version": 1,
  "reportDate": "YYYY-MM-DD in Toronto",
  "sessionDate": "YYYY-MM-DD of target exchange session",
  "generatedAt": "ISO-8601 timestamp with seconds and a timezone",
  "kind": "premarket",
  "macro": null,
  "summary": "Sourced market and macro backdrop, posture, catalyst and concentration notes",
  "calls": [],
  "puts": [],
  "horizons": {
    "oneMonth": {"calls": [], "puts": []},
    "oneYear": {"calls": [], "puts": []}
  },
  "sources": [{"label": "Source name", "url": "HTTPS URL"}]
}

Use kind "next-session" for a closure and "premarket" for an open trading day. Replace macro with the exact risk-score response object when retrieved. The top-level calls and puts are the two-week horizon for backward compatibility; horizons.oneMonth and horizons.oneYear are required and contain the corresponding month and year candidates. Each calls or puts item in every horizon has the following shape. Array order is ranking order. All null fields accept a verified value of the stated type when available.
{
  "ticker": "SYMBOL",
  "price": 0.01,
  "changePercent": null,
  "asOf": "ISO-8601 quote timestamp with seconds and a timezone",
  "thesis": "Directional thesis",
  "catalyst": null,
  "entry": "Underlying entry trigger",
  "invalidation": "Underlying invalidation",
  "risk": "Main risk including event or premium risk",
  "earnings": null,
  "pillarIds": ["breadth", "credit"],
  "contract": null,
  "sources": [{"label": "Source name", "url": "HTTPS URL"}]
}

Use a number for changePercent, text for catalyst and YYYY-MM-DD for earnings when verified. Each pillarIds item must be one of liquidity, rates, inflation, labor, credit, breadth, growth, earnings, positioning. If contract is verified, use the shape {"expiry":"YYYY-MM-DD","strike":0.01,"asOf":null,"quoteStatus":"unverified","bid":null,"ask":null,"openInterest":null,"impliedVolatility":null}. Use numeric bid, ask, openInterest, and impliedVolatility in percentage points. Use a full ISO-8601 timestamp for current or delayed option quotes from the target session. For prior-session snapshots give the observed date or timestamp. All non-null contract metrics must come from the same asOf observation. For example, with a current bid–ask and a prior-session open interest observation, leave openInterest null. Use null for undated option metrics. Keep one-month and one-year theses, catalysts, event research, and invalidations appropriate to those horizons; anchor them to dates and do not fabricate a catalyst or long-dated contract.

Keep the JSON under ${OPTIONS_SCAN_MAX_BYTES / 1_024} KiB. Limit summary to 3,000 characters, thesis to 700, risk to 500, catalyst to 350, entry and invalidation to 250 each, and each source list to 12 entries. Each listed candidate needs at least one source. Do not add source citations outside the JSON object.`;
}
