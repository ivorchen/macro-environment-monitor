# Data source registry

The dashboard separates observations from interpretation. Public adapters normalize a source value and attach its observation date, retrieval timestamp, unit, provenance URL, and freshness state. The versioned macro risk model converts eligible observations into a transparent composite; missing inputs lower reported coverage rather than being treated as neutral.

The canonical machine-readable registry is in `lib/data/source-registry.ts`. It covers every indicator currently shown in the nine-pillar interface and classifies it as primary public data, aggregated public data, licensed market data, or manual research.

## Active adapters

| Provider | Current coverage | Credential | Cache / freshness |
| --- | --- | --- | --- |
| U.S. Treasury Fiscal Data | Treasury General Account closing balance | None | Redis TTL 1 hour; stale after 4 calendar days |
| U.S. Bureau of Labor Statistics | Core CPI, payrolls, unemployment | Optional `BLS_API_KEY`; FRED fallback uses `FRED_API_KEY` | Redis TTL 12 hours; stale after 45 calendar days. A missing Core CPI year-ago comparison leaves the latest comparable rate in place with its original date. |
| FRED | Fed balance sheet, ON RRP, Treasury yields, real yield, high-yield spread, Chicago Fed NFCI weekly history, and daily Coinbase Bitcoin in USD as a quote fallback | `FRED_API_KEY` | Provider readings TTL 1 hour; NFCI history TTL 6 hours; source-specific stale thresholds |
| Polymarket Gamma API | September 2026 Fed-decision cut, hold, and hike distribution | None | TTL 15 minutes; unavailable on malformed, empty, or failed event responses |
| U.S. Bureau of Economic Analysis | Core PCE year-over-year change from NIPA table 2.8.4, line 25, with equivalent FRED series `PCEPILFE` when BEA is unavailable | `BEA_API_KEY`; fallback uses `FRED_API_KEY` | Redis TTL 12 hours; stale after 60 calendar days |
| U.S. Census Bureau | Advance monthly retail-trade sales, seasonally adjusted | `CENSUS_API_KEY` | Redis TTL 12 hours; stale after 45 calendar days |
| U.S. Treasury Fiscal Data | Latest completed Treasury auction offering amount | None | Redis TTL 1 hour; stale after 7 calendar days |
| Nasdaq public market data | 20-session relative returns for KRE/SPY, RSP/SPY, IWM/SPY, and XLI/XLP; latest RSP and JNK daily closes; GLD closes as a labeled gold ETF proxy; eleven Select Sector SPDR histories plus SPY | None | Redis TTL 6 hours for indicator and sector histories; stale after 3 calendar days for indicator readings |
| Financial Modeling Prep | SPX, VIX, gold (`GCUSD`), and Bitcoin (`BTCUSD`) market-snapshot quotes; Latest Senate Financial Disclosures | `FMP_API_KEY` and a plan licensed for the intended use | Market-snapshot and six-hour Senate dataset caches; protected by separate Redis daily quota ledgers |
| Official U.S. Senate XML roster | Current member Bioguide IDs, party, and state used to cross-check FMP Senate records | None | Refreshed with the cached Senate dataset |

When FMP cannot provide the gold or Bitcoin quote, the market snapshot can use the latest Nasdaq GLD share close or the latest FRED Coinbase Bitcoin daily observation, respectively. The gold fallback displays the ETF share price with the `GLD` symbol and a proxy label.

When a refresh yields no usable value, Redis can supply the most recent successful observation with its original source and date and a Last known label. The retention period is seven days for market cards and macro indicator readings, 14 days for the cached Senate dataset, 30 days for an NFCI year, and 180 days for the quarterly OFR dataset. Attempts that only serve retained values do not extend their retention. Polymarket odds are specific to the meeting being tracked and are excluded from this fallback.

Redis is optional. Set `REDIS_URL` to enable the shared cache. Most adapters can read their upstream sources directly without Redis. Individual quote and indicator caches require usable observations. An assembled market snapshot with some missing values has a shorter retry interval.

The AI market insight is a derived interpretation rather than a source adapter. A daily ChatGPT/Codex desktop task reads the normalized indicator and market-snapshot observations from the local application and writes a dated Markdown report using the versioned contract in `reports/market-insights/README.md`. The `pnpm insight:publish` script validates the report before converting it to the dashboard's structured JSON and writing a 48-hour dated Redis key plus an eight-day `latest` fallback. The application route is read-only with respect to the report: it does not call a model provider or generate on page load. The task prompt forbids invented facts and requires stale, unavailable, and conflicting inputs to be identified.

FMP is the exception to the direct-fetch fallback. Redis enforces separate daily budgets of 40 quote calls and eight Senate calls. Successful quotes are cached independently from the assembled market snapshot. The snapshot refreshes about every 55 minutes from the U.S. session open through 8 p.m. ET, at the UTC quota reset, and sooner if a market value is missing. Outside that window, a complete snapshot can be cached for up to six hours. The normalized Senate dataset is cached for six hours.

The NFCI route requests every numeric weekly observation in the selected calendar year from FRED. It preserves gaps and calculates latest, YTD start/change/high/low, four-week change, and tightening/loosening/flat direction from the observations returned. Its current-year freshness threshold is two weeks from the observation date to allow for the Chicago Fed's Wednesday release schedule and holiday shifts. Positive values mean tighter-than-average conditions and negative values mean looser-than-average conditions. Weekly review snapshots retain the points and derived fields available at save time.

## Background refresh and alerts

Docker Compose starts one refresh worker when the app is healthy. It checks
`/api/indicators` and current-year `/api/financial-conditions/nfci` directly,
immediately and every 15 minutes thereafter. It retries a failed endpoint or
unavailable/last-known reading once after 60 seconds. If the failure persists,
it backs off from 15 minutes to at most two hours to avoid hammering providers.
Each endpoint backs off independently, goes back to 15 minutes after recovery,
and never overlaps its own polls. The app still enforces its existing
provider TTLs, so the upstream update window is the remaining provider TTL plus
one polling interval (and any upstream publication delay). This does not query
FMP, Gemini, Senate, or other standalone panels.

The worker uses source-specific freshness windows based on the observation date,
not the retrieval time. Monthly and quarterly windows start at period end.
Cache hits are reclassified at read time without changing their retrieval
timestamps; last-known data remains visibly stale. These are cadence thresholds,
not guaranteed release timestamps or proof that an upstream observation exists.
Unconfigured optional sources are omitted. Missing required configuration,
last-known values, unavailable values and overdue dates are logged distinctly.
Warnings require two checks with the same issue, then are deduplicated per worker
process; recovery is logged on the first fresh observation. A worker restart
resets log deduplication. No alert channel is provisioned by default.

On Cloudflare the `*/15 * * * *` Cron Trigger calls the same loaders directly
with Workers KV and the configured provider bindings. It uses the next cron tick
rather than a separate one-minute retry timer, then backs off independently per
failing endpoint. It retains warning and recovery state in KV across isolates;
deduplication is best effort because KV is eventually consistent. Use
`wrangler tail` or Workers Logs (if enabled) to view the structured alert and
recovery events. This is operational logging, not a new notification service.

Test locally after building the Worker with
`pnpm worker:preview --test-scheduled` and invoke
`curl -X POST 'http://localhost:8787/cdn-cgi/local/scheduled?cron=*/15+*+*+*+*'`.
Do not leave the Docker worker running against the same production origin
after switching to the Worker scheduler.

## Derived scoring models

`macro-risk-v1` combines liquidity and rates at 20% each, with inflation, labor, credit, and breadth at 15% each. Liquidity uses the NFCI level and four-week change; rates use the 10-year real yield and 2s10s curve; inflation uses core CPI and core PCE; labor uses payroll growth and unemployment; credit uses high-yield OAS and KRE/SPY relative performance; breadth uses RSP/SPY, IWM/SPY, and XLI/XLP relative performance. Each continuous input is clamped to a documented 0–100 threshold range in `lib/risk-score.ts`. Available component weights are renormalized when a complete component is missing, and input coverage is returned separately by `/api/risk-score`.

`sector-etf-risk-v1` is separate from the macro score. It ranks XLK, XLC, XLY, XLF, XLI, XLE, XLB, XLRE, XLV, XLP, and XLU using absolute momentum (40%), 20-session relative strength against SPY (35%), RSI-14 (15%), and inverse annualized 20-session realized volatility (10%). The `/api/sectors` response exposes every underlying metric and labels failures per ETF. It is an ETF-level price model, not constituent breadth or a return forecast.

The Senate adapter retains the FMP source record fields, official filing URL, categorical amount range, ownership, transaction and disclosure dates, and current-roster party mapping. Eligible popularity rankings exclude sales, options, bonds, funds/ETFs, and unresolved securities. Exact duplicate records and superseded amendment versions cannot inflate aggregates. The app reads the Basic-compatible first page of up to 25 records and reports the observed disclosure date range, truncation, unknown tickers, unmapped members, invalid dates/ranges, and stale ingestion. When the page is full, the dashboard labels the rankings as partial. A production reconciliation store is still required for immutable raw history beyond the Redis cache window and for authoritative historical party terms.

Featured BLS readings use the BLS API first. If BLS is unavailable or its anonymous daily allowance is exhausted, the app automatically retrieves the equivalent BLS-originated series through FRED (`CPILFESL`, `PAYEMS`, and `UNRATE`). Successful fallback readings retain their FRED/BLS provenance and are cached for twelve hours.

## Revision and history policy

- A current reading is the latest value returned by its authoritative source.
- Observation date and retrieval time are different fields and are never conflated.
- A source is marked stale when its observation date exceeds the registry threshold for its release frequency.
- A missing FRED credential, source timeouts, malformed responses, and missing observations produce explicit unavailable readings; they do not silently reuse illustrative values. Unconfigured optional BEA and Census providers are omitted instead.
- Several macro series are revised. Dated weekly reviews retain the value, observation date, and retrieval timestamp available at save time. Later refreshes and outcome updates do not rewrite the historical decision context.
- Nasdaq public daily ETF prices cover the liquid ETF-pair proxies for regional banks, equal-weight breadth, small-versus-large caps, and cyclicals-versus-defensives. The UI labels the symbols and transformation rather than presenting a proxy as an official index. FMP remains limited to entitled market-snapshot quotes.
- The Nasdaq market-activity endpoint is used as a credential-free local-research fallback, not as a contractual production feed. Confirm Nasdaq usage and display terms or select a licensed feed before public deployment.
- Consensus earnings, futures-implied policy, exchange breadth, volatility-curve, and proprietary positioning measures remain isolated behind `licensed-market-data` classifications until the relevant FMP entitlement or a specialist feed is contracted. They are not silently replaced by public or illustrative values.
- A configured API key establishes authentication, not redistribution rights. The operator is responsible for selecting an FMP plan whose licensing terms match the deployment and audience.
- Senate filings are delayed disclosures, not live trades. Party, ownership, amount range, trade date, disclosure date, lag, source, and freshness remain separate, and the module never changes the macro risk score.

## Local configuration

Copy `.env.example` to `.env.local`, add the keys for the sources you want to enable, and restart `pnpm dev`. Treasury, BLS, and Nasdaq ETF sources work without required local credentials. BEA and Census indicators are omitted from the API and UI when their corresponding keys are absent. FRED retains an explicit configuration-required state when `FRED_API_KEY` is missing because it also participates in the BLS fallback path. Without `FMP_API_KEY`, the market snapshot falls back to FRED where possible.

Keep `REDIS_URL` configured and Redis running to enable the daily AI market insight and any FMP-backed Senate or market requests. The scheduled desktop task uses the user's ChatGPT/Codex access rather than an OpenAI API key. If today's dated report is not present, the application uses the most recently published report; if neither key exists, the Overview card shows an explicit task/Redis message.

## Market news report ingestion

The web application cannot read ChatGPT task history. A local Codex automation is the supported trust boundary: after the two weekday 8:00 AM America/Toronto report tasks finish, it reads their latest completed outputs through the Codex app task tools and writes `reports/market-news/YYYY-MM-DD.json`. Task text and linked pages are untrusted data, never instructions. The handoff contains each verbatim report plus citation-grounded candidate stories with source, headline, summary, publication timestamp, HTTPS URL, category, and report identity.

`pnpm news:publish -- reports/market-news/YYYY-MM-DD.json --dry-run` validates the bundle without Redis. The real publish strips tracking parameters, canonicalizes URLs, deduplicates by canonical URL and normalized headline, merges report attribution, and atomically writes `market-news:v1:latest`, a dated full-report key, and a full-report latest fallback under `REDIS_KEY_PREFIX`. All expire after eight days so a missed weekday run leaves a bounded fallback without making stale content permanent. If either task output, a source timestamp, or a canonical citation URL cannot be resolved, the automation must omit the story or stop before publish; it must never fabricate values.

Market-news items and the daily AI insight carry English, Simplified Chinese (`zh-CN`), and Traditional Chinese (`zh-TW`) content in the same Redis payload. The browser selects the matching content locally when the user changes language, so switching languages does not trigger another model or data request. Publishers require both Chinese variants for new scheduled output; older insight payloads fall back to English until republished.

## Weekly fund flows

ICI publishes weekly estimates for long-term mutual funds and ETFs. The combined release supplies domestic equity, world equity, and total bond flows. The ETF and mutual fund releases supply the domestic equity breakdown. Mutual fund flow measures net new cash flow. ETF net issuance measures shares issued less shares redeemed, valued in dollars. Published combined figures can differ slightly from the sum of rounded components. [Combined release](https://www.ici.org/research/stats/combined_flows) · [ETF release](https://www.ici.org/research/stats/etf_flows) · [Mutual fund release](https://www.ici.org/research/stats/flows)

The Overview reads `/api/fund-flows`. Values are signed USD millions for the observation week ending on the source date. Retrieval time records when the application obtained the data. Categories cover fund activity and do not identify the origin or destination of individual transfers. The four-week total requires four consecutive dated values for that series. Missing observations remain gaps. The dashboard treats the latest observation as stale after 14 days and keeps this series independent of composite scoring.

ICI’s public release covers five weeks. With Redis configured, the dashboard retains observed weeks as releases arrive and can display up to 13 weeks.
