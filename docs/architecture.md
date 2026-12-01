# Architecture & Data Flow

This document gives AI agents and contributors a detailed technical map of **Macro Environment Monitor**.

## High-level data flow

```text
Public / Keyed APIs                     Gemini API (GEMINI_API_KEY)
(FRED, Treasury + TreasuryDirect,       (AI Market Insight synthesis +
 BLS, BEA, Census, Nasdaq, ICI,          Google-Search-grounded Market News,
 Polymarket, OFR Form PF,                6-hour Redis cache + 8d fallback)
 FMP + Senate XML)                                 │
         │                                         ▼
         ▼                           lib/data/gemini-{insight,news}.ts
  lib/data/adapters/*                              │
  + lib/data/load-readings.ts                      ▼
         │                          ┌──────────────────────────────────┐
         └───────────────►          │   Redis 7 (provider caches, 6h   │
                                    │   Gemini insight/news, weekly    │
                                    │   baselines, FMP/Gemini gates)   │
                                    └──────────────┬───────────────────┘
                                                   │
  Bundled static data/                             ▼
  (history-v2-alpha.json,          app/api/*/route.ts (Node runtime)
   episodes.json) ───────────────►                 │
                                                   ▼
                        components/macro-dashboard.tsx (4 tabs)
                        + app/time-machine (Crisis Replay & What-If)
                        + browser localStorage (theme, locale, notes)
```

## Frontend architecture

- **Entrypoint**: [app/layout.tsx](../app/layout.tsx) sets `metadataBase` from `APP_URL` (defaulting to `http://localhost:3000`), sets the circular `MM` favicon (`/favicon.svg?v=2`), and injects a pre-hydration theme script reading `macro-monitor-theme-v1` (`"light" | "dark" | "auto"`). [app/page.tsx](../app/page.tsx) wraps `<MacroDashboard />` in `<I18nProvider>`.
- **Shell & navigation**: [components/macro-dashboard.tsx](../components/macro-dashboard.tsx) provides the Gallery Monochrome Chrome top navigation (plus `/time-machine` link, 3-state theme switcher, and trilingual selector) and four `<TabsContent>` views. Both workspaces keep the header on one row with a right-aligned menu icon at widths up to 900 px and use inline tabs on wider screens. The AI Insight and Market News panels use `lib/use-auto-refresh.ts` when their six-hour caches expire. If the expiry stays unchanged, a visible panel retries every 15 minutes.
  1. `overview`:
     - Headline `macro-risk-v2-alpha` regime score card + 9-pillar Weekly Scorecard (`applyRiskScoreToPillars`) paired 1:1 with `<WeeklyDeltaPanel />` (changes from the previous ISO week, counting only pillars with scores in both weeks)
     - `<AiMarketInsightPanel />` (reads/triggers `/api/market-insight`, 6-hour Gemini cache, expands detailed analysis in place)
     - `<MarketNewsPanel />` (reads `/api/market-news`, 6-hour Gemini Google-Search-grounded feed with category filter pills)
     - `<MarketSnapshotPanel />` (reads `/api/market-snapshot`, 9 cards in max 3-column grid)
     - `<NfciYtdChart />` (reads `/api/financial-conditions/nfci`, Radix Gallery year selector)
     - `<PrimeBookPanel />` (reads `/api/positioning/prime-book`, Radix Gallery provider selector)
     - `<WeeklyFundFlowsPanel />` (reads `/api/fund-flows`) + `<FlowBreadthPanel />` (reads `/api/flow-breadth`)
     - The NFCI, positioning, and weekly fund flow plots size their axes to the available card width so the full date range and axis labels stay visible on phones.
     - `<EconomicCalendarPanel />` (reads `/api/economic-calendar`) + `<ReleaseRevisionPanel />` (reads `/api/release-revisions`)
     - Observation notes dialog persisted in `localStorage` under `macro-monitor-state-v1`
  2. `indicators`:
     - `<SourceStatusPanel />` (reads `/api/indicators`) + full `INDICATOR_SOURCE_REGISTRY` view
  3. `sectors`:
     - `<SectorViewPanel />` (reads `/api/sectors`)
  4. `senate`:
     - `<SenateTradesPanel />` (reads `/api/senate-trades*`)
- **Macro Time Machine (`/time-machine`)**: [app/time-machine/page.tsx](../app/time-machine/page.tsx) and [components/time-machine/time-machine-workspace.tsx](../components/time-machine/time-machine-workspace.tsx) load the static 2000–present weekly archive from `/api/time-machine/history`, evaluate the exact `calculateRiskScore` engine client-side for Crisis Replay, What-If Stress Testing, Masked Historical Analog Matching (`±26`-week NMS), and PNG Regime Card export (`lib/time-machine/*`). The address bar follows the selected week once the controls settle, and Copy Link always captures the current playhead, including during playback. What-If cards identify the baseline source and date in the image and the filename.
- **Client persistence (`localStorage`)**:
  - `macro-monitor-theme-v1` — `"light" | "dark" | "auto"` ([components/theme-switcher.tsx](../components/theme-switcher.tsx), [app/layout.tsx](../app/layout.tsx))
  - `macro-monitor-locale-v1` — `"en" | "zh-CN" | "zh-TW"` ([lib/i18n.tsx](../lib/i18n.tsx))
  - `macro-monitor-state-v1` — `{ observations: string[] }` ([components/macro-dashboard.tsx](../components/macro-dashboard.tsx))
  - `macro-monitor-history-v1` — `WeeklyReviewSnapshot[]` schema helper ([lib/review-history.ts](../lib/review-history.ts)). The [weekly history panel](../components/weekly-history-panel.tsx) is currently unmounted.

## API surface (`app/api/`)

All routes run in the Node.js runtime (`export const runtime = "nodejs"` where specified):

| Route | Query params | Backing module | Notes / Headers |
| --- | --- | --- | --- |
| `GET /api/risk-score` | — | `lib/risk-score.ts`, `lib/weekly-baseline.ts`, `loadIndicatorReadings`, `loadNfciYtd` | `dynamic = "force-dynamic"`, `X-Methodology-Version: macro-risk-v2-alpha`, attaches `weeklyBaseline` from Redis or bundled `data/history-v2-alpha.json` |
| `GET /api/indicators` | — | `lib/data/load-readings.ts` | Fetches featured sources from `INDICATOR_SOURCE_REGISTRY`; omits BEA/Census when keys are absent |
| `GET /api/market-snapshot` | — | `lib/data/market-snapshot.ts` | 9 cross-asset cards (`spx`, `ndx`, `rsp`, `real-yield`, `hy-oas`, `vix`, `gold`, `jnk`, `btc`); FMP quota-gated + FRED/Nasdaq fallbacks |
| `GET /api/financial-conditions/nfci` | `year` (optional) | `lib/data/nfci.ts` | Weekly FRED `NFCI` observations without interpolation; derives YTD stats & 4-week change |
| `GET /api/economic-calendar` | — | `lib/data/economic-calendar.ts` | Upcoming FRED release dates over a 21-day America/New_York window (max 6 events) |
| `GET /api/positioning/prime-book` | `range`, `provider` | `lib/data/prime-book-server.ts`, `lib/data/prime-book.ts` | Separates `OFR / SEC Form PF public aggregate` from optional manual/licensed JSON (`PRIME_BOOK_DATA_PATH`) |
| `GET /api/flow-breadth` | — | `lib/data/flow-breadth.ts` | Aligns each end of the weekly RSP/SPY return to a distinct common session within four days of its target |
| `GET /api/release-revisions` | — | `lib/data/release-revision.ts` | Compares payroll or core CPI values for the latest comparable observation shared by both FRED vintages |
| `GET /api/fund-flows` | — | `lib/data/fund-flows.ts` | Weekly ICI estimates in USD millions, preserving previously observed ETF and mutual-fund splits when a provider page is missing |
| `GET /api/sectors` | — | `lib/data/sector-view.ts` | Ranks 11 SPDR sector ETFs vs. `SPY` using `sector-etf-risk-v1` |
| `GET / POST /api/market-insight` | `locale` | `lib/data/market-insight.ts`, `lib/data/gemini-insight.ts` | 6-hour Redis active cache (`ai-market-insight:v1:active`) + Gemini synthesis on miss/expiry under the shared GET/POST daily budget + 8-day `latest` fallback |
| `GET /api/market-news` | `locale` | `lib/data/market-news.ts`, `lib/data/gemini-news.ts` | 6-hour Redis active cache (`market-news:v1:active`) + Gemini Google-Search generation of dated, sourced stories on miss/expiry + 8-day `latest` fallback |
| `GET /api/senate-trades` | `window` (`30D\|90D\|YTD\|1Y`) | `lib/data/senate-server.ts`, `lib/data/senate-trades.ts` | Full Senate disclosure overview, aggregates, quality flags |
| `GET /api/senate-trades/recent` | `window` | Same | Recent normalized disclosures |
| `GET /api/senate-trades/bipartisan` | `window` | Same | Tickers bought by >=1 distinct Dem and >=1 distinct Rep senator household |
| `GET /api/senate-trades/popular` | `window` | Same | Party-grouped purchase rankings (Independents separate; unmapped excluded) |
| `GET /api/senate-trades/ticker/[ticker]` | `window` | Same | Per-ticker disclosure drill-down |
| `GET /api/time-machine/history` | — | `lib/time-machine/history-server.ts` | Serves bundled `data/history-v2-alpha.json` + `data/episodes.json` (2000–present weekly snapshots) |

## Scoring models

1. **`macro-risk-v2-alpha`** ([lib/risk-score.ts](../lib/risk-score.ts), [docs/scoring-v2-alpha.md](scoring-v2-alpha.md)):
   - Weights: `liquidity` (15), `rates` (15), `inflation` (10), `growth` (10), `labor` (10), `credit` (10), `earnings` (10), `breadth` (10), `positioning` (10).
   - Total expected inputs: `16`. `coverage = round((usedInputs / 16) * 100)`.
   - Missing components (`score === null`) are excluded and remaining weights are normalized (`availableWeight`).
   - Zones: `0–20` Defensive, `21–40` Cautious, `41–60` Mixed, `61–80` Supportive, `81–100` Euphoric.
   - Pillar badge mapping (`componentScoreToPillarScore`): `>=80` → `+2`, `>=60` → `+1`, `>=40` → `0`, `>=20` → `-1`, `<20` → `-2`.
2. **`sector-etf-risk-v1`** ([lib/data/sector-view.ts](../lib/data/sector-view.ts)):
   - Evaluates `XLK`, `XLC`, `XLY`, `XLF`, `XLI`, `XLE`, `XLB`, `XLRE`, `XLV`, `XLP`, `XLU` against `SPY` using Nasdaq daily closes: 20-day/short momentum (40%), 20-session relative strength vs. `SPY` (35%), RSI-14 (15%), inverse 20-session annualized realized volatility (10%).

## Provider adapters & fallback paths

- **Source registry**: [lib/data/source-registry.ts](../lib/data/source-registry.ts) is the canonical catalog of all indicators, series IDs, units, stale thresholds (`staleAfterDays`), classifications (`primary-public`, `aggregated-public`, `licensed-market-data`, `manual-research`), and `featured` flags.
- **Adapters** (`lib/data/adapters/`):
  - `fred.ts` — St. Louis Fed FRED API (`FRED_API_KEY`)
  - `bls.ts` + `bls-with-fred-fallback.ts` — Bureau of Labor Statistics (`BLS_API_KEY` optional); automatically falls back to FRED series `CPILFESL`, `PAYEMS`, `UNRATE` when BLS is unavailable or rate-limited
  - `treasury.ts` — U.S. Treasury Fiscal Data (TGA closing balance + latest completed auction offering, with TreasuryDirect `securities/auctioned` fallback when Fiscal Data auctions lag)
  - `bea.ts` — BEA NIPA Table 2.8.4 Line 25 Core PCE (`BEA_API_KEY`)
  - `census.ts` — U.S. Census Advance Monthly Retail Sales (`CENSUS_API_KEY`)
  - `nasdaq.ts` — Credential-free Nasdaq ETF daily closes (`KRE/SPY`, `RSP/SPY`, `IWM/SPY`, `XLI/XLP`, `JNK`, and 11 SPDR sectors)
  - `polymarket.ts` — Polymarket Gamma API (`auto:next-fed-decision`, auto-discovering the upcoming single-meeting FOMC market from `tag_slug=fed-rates`)
  - `ofr-form-pf.ts` — U.S. Office of Financial Research Hedge Fund Monitor quarterly aggregate Form PF equity series

## Redis caching & quota ledgers

All keys are prefixed by `REDIS_KEY_PREFIX` (default: `macro-monitor`). Implemented in [lib/data/redis-cache.ts](../lib/data/redis-cache.ts) (with automatic stale-connection recovery and bounded reconnect strategy) and [lib/data/cache.ts](../lib/data/cache.ts). Only complete/valid responses are cached (`shouldCache`).

| Key pattern (after `<prefix>:`) | TTL | Purpose |
| --- | --- | --- |
| `readings:v2:fred` | 1 hour | Featured FRED readings |
| `readings:v2:bls` | 12 hours | BLS readings (or FRED fallback), including missing year-over-year comparison dates |
| `readings:v2:bea` | 12 hours | BEA Core PCE (or FRED fallback) |
| `readings:v2:census` | 12 hours | Census retail sales |
| `readings:v2:treasury` | 1 hour | Treasury TGA & auction offering |
| `readings:v3:nasdaq` | 6 hours | ETF relative-strength pairs |
| `readings:v1:polymarket` | 15 minutes | Next Fed decision distribution |
| `market-fmp-quote:v1:<symbol>` | 75 min (market) / up to 6 hours (off-hours) | Successful FMP quote kept separately from snapshot retry state |
| `market-snapshot:v4` | 55 min through the weekday evening / up to 6 hours otherwise | Nine market cards, with shorter expiry for missing values and expiry by the UTC quota reset |
| `financial-conditions:nfci:<year>:v1` | 6 hours (current yr) / 7 days (past yr) | Weekly NFCI points |
| `economic-calendar:v1:<windowStart>` | 6 hours | Upcoming FRED release dates |
| `positioning:ofr-form-pf:v1` | 24 hours | OFR Form PF quarterly aggregate |
| `sector-view:v1` | 6 hours | 11 SPDR ETF metrics & ranks |
| `senate-trades:dataset:v1` | 6 hours | Normalized Senate disclosures + roster map |
| `risk-score:weekly:v1:<YYYY-Www>` | 14 days | Weekly composite & pillar baseline snapshots |
| `ai-market-insight:v1:active` | 6 hours | Active Gemini AI Market Insight JSON |
| `ai-market-insight:v1:<YYYY-MM-DD>` | 48 hours | Dated AI insight JSON |
| `ai-market-insight:v1:latest` | 8 days | Latest insight fallback |
| `market-news:v1:active` | 6 hours | Active Gemini Google-Search Market News JSON |
| `market-news:v1:latest` | 8 days | Latest deduplicated news feed fallback |
| `request-budget:<namespace>:<YYYY-MM-DD>` | 48 hours | Daily quota counters (`fmp`, `fmp-senate`, `gemini-insight`, `gemini-news`) |

Separate daily request gates prevent one feature from exhausting another:
- FMP market snapshot quotes: 40 calls/day (fail-closed)
- FMP Senate disclosures pagination: 8 calls/day (fail-closed)
- Gemini AI Market Insight generation: 20 calls/day (checked only on cache miss/expiry)
- Gemini Market News generation: 20 calls/day (checked only on cache miss/expiry)

## Optional offline utilities & Moments pipeline

Runtime AI insight and Market News require **no** external desktop tasks—both generate directly via Gemini inside the service. Optional offline scripts remain available:

1. **Manual Insight / News Publishers** (`pnpm insight:publish`, `pnpm news:publish`): Validate Markdown/JSON handoffs and write them to Redis ([reports/market-insights/README.md](../reports/market-insights/README.md), [reports/market-news/README.md](../reports/market-news/README.md)).
2. **Historical Dataset Builder** (`pnpm time-machine:build`, `pnpm time-machine:verify`): Rebuilds and verifies `data/history-v2-alpha.json` offline from public historical series.
3. **Daily Moments Package** ([docs/moments-plan.md](moments-plan.md), [scripts/prepare-moments.mjs](../scripts/prepare-moments.mjs)): Prepare-only Playwright screenshot and editorial card generator; never posts to WeChat.
