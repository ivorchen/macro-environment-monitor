# Macro Environment Monitor

**Live Dashboard:** [stocks.mem-dev.work](https://stocks.mem-dev.work/) · **Macro Time Machine:** [/time-machine](https://stocks.mem-dev.work/time-machine)

A self-contained Next.js dashboard for evaluating whether the U.S. equity macro environment is supportive, neutral, or hostile. It combines a live, transparent 0–100 macro risk model (`macro-risk-v2-alpha`), a nine-pillar scorecard with pillar-aligned weekly deltas, authoritative public readings, Gemini-powered AI Market Insight (with an expandable standalone LLM prompt) & Google-Search-grounded Market News (6-hour cached), a U.S. sector view, delayed Senate disclosures, **Macro Time Machine (`/time-machine`)** historical crisis replay & What-If simulator, and device-local observation notes.

## Screenshots

### Overview & AI Market Insight
![Macro Environment Monitor Overview](docs/screenshots/overview.png)

### Macro Time Machine (`/time-machine`)
![Macro Time Machine Crisis Replay & What-If Simulator](docs/screenshots/time-machine.png)

### U.S. Sector Leadership
![Macro Environment Monitor Sectors](docs/screenshots/sectors.png)

## Runtime dependencies

At runtime the service depends **only** on:

- **Shared storage** for provider and AI caches, weekly baselines, and the FMP/Gemini daily request gates. Docker uses Redis. Cloudflare Workers uses Workers KV for cached data and a SQLite-backed Durable Object for quota counters.
- **API keys** (`GEMINI_API_KEY` + optional `GEMINI_MODEL`, `FRED_API_KEY`, and optional `BLS_API_KEY`, `BEA_API_KEY`, `CENSUS_API_KEY`, `FMP_API_KEY`).
- **Bundled static files in `data/`** (`data/history-v2-alpha.json`, `data/episodes.json`), automatically packaged inside the Docker image.

No Codex/ChatGPT desktop tasks, external databases, or local report schedulers are required.

## Deploy to Cloudflare Workers

The Cloudflare build uses vinext and Wrangler. It pre-renders the two dashboard pages, packages the Time Machine archive as a static asset, and runs the API routes on Workers. KV and the SQLite-backed quota ledger are available on Workers Free. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [KV limits](https://developers.cloudflare.com/kv/platform/limits/)

```bash
pnpm install --frozen-lockfile
APP_URL=http://127.0.0.1:8787 pnpm worker:build
pnpm worker:preview --ip 127.0.0.1 --port 8787 --env-file "$PWD/.env.local"
```

The preview uses local KV and Durable Object state. For deployment, sign in with `pnpm exec wrangler login`, rebuild with `APP_URL` set to your final HTTPS origin, and run `pnpm worker:deploy --var APP_URL:https://your-domain.example --secrets-file <path-to-private-json>`. Use a JSON object containing your configured provider keys. Keep Redis settings out of the Cloudflare secrets. Wrangler provisions `CACHE_KV` on the initial deployment, and the migration creates the SQLite-backed `REQUEST_GATE` binding.

Add the domain in **Cloudflare → Workers & Pages → macro-environment-monitor → Settings → Domains & Routes → Custom Domain** after Cloudflare DNS is active for it. The domain can remain registered at GoDaddy. Check the public dashboard and `/time-machine` before removing the Funnel endpoint. [Workers custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)

The KV namespace starts empty on first deployment. Historical baselines are bundled, while live caches, recent ICI history, and quota counters accumulate in the new deployment. The Redis-backed Docker launch and offline report publisher commands remain available for operators using Redis.

The Worker uses a 15-minute UTC Cron Trigger to warm the same indicators and
NFCI caches as the Docker background worker. It needs KV and the usual provider
keys, not Redis or a separate process. Read the
[refresh and alert policy](docs/data-sources.md#background-refresh-and-alerts)
for the scheduler and log details.

### GitHub Actions rollout

[Cloudflare Workers CI](.github/workflows/cloudflare.yml) is triggered only on semantic version tag pushes (`vX.Y.Z`). It runs tests, lint, type checking, a Worker build, Wrangler’s deployment dry run, and then deploys the production Worker.

Production deployments are triggered **only** when a semantic version tag (e.g. `v0.1.0`) pointing to a commit on `main` is pushed. See the [Production Release & Rollout Policy](docs/release-process.md) for the required steps.

To enable tag-triggered production deployments:

1. In the `cloudflare-production` GitHub environment, set `CLOUDFLARE_APP_URL` to the final HTTPS origin. Add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as secrets. Scope the token to the Cloudflare account that owns the Worker.
2. For the first production release, supply provider settings as Worker secrets in Cloudflare or as the optional GitHub environment secret `CLOUDFLARE_PROVIDER_SECRETS_JSON`. Its value is a JSON object containing the same provider credentials accepted by the manual deployment command.
3. Set the repository Actions variable `CLOUDFLARE_DEPLOY_ENABLED` to `true`.
4. Merge changes into `main`, then create and push a semver tag on `main` (e.g., `git tag -a v0.1.0 origin/main -m "Release v0.1.0" && git push origin v0.1.0`).

## Project documentation

- [Agent instructions](AGENTS.md) for entry points and invariants
- [Architecture and data flow](docs/architecture.md) for dashboard workspaces, API routes, and Redis
- [Development conventions](docs/conventions.md) for setup, environment variables, and verification
- [Macro Time Machine design](docs/time-machine-design.md) for crisis replay, What-If stress testing, and historical analogs

## Stack

- Next.js 16 App Router + TypeScript
- Tailwind CSS v4 + Gallery Monochrome Chrome design system
- shadcn/ui + Radix primitives (`components/ui/gallery-select.tsx`)
- Redis 7 (`redis`)
- Gemini API (`gemini-2.5-flash` default, Google Search grounding for Market News)
- pnpm + Vitest

## Quick start (Docker Compose — recommended)

Copy `.env.example` to `.env.local`, add your API keys (`FRED_API_KEY`, `GEMINI_API_KEY`, and any optional `BLS_API_KEY`, `BEA_API_KEY`, `CENSUS_API_KEY`, `FMP_API_KEY`), and start both Redis and the production Next.js container:

```bash
cp .env.example .env.local
docker compose --env-file .env.local up --build -d --wait
```

Open `http://localhost:3000` (and `http://localhost:3000/time-machine` for Macro Time Machine).

`compose.yaml` connects `app` to `redis://redis:6379` automatically, bundles `data/` into the standalone image, and defaults `APP_URL` to `http://localhost:3000` when unset.

## Run locally (development)

```bash
corepack enable
pnpm install
pnpm redis:up
pnpm dev
```

Open `http://localhost:3000`.

`APP_URL` controls canonical and social metadata. Both local development and Docker Compose default to `http://localhost:3000`; override `APP_URL` in `.env.local` for a public HTTPS origin.

The interface supports English, Simplified Chinese, and Traditional Chinese with a 3-state **Light / Dark / Auto** theme switcher and a circular `MM` monogram favicon (`/favicon.svg?v=2`). Language and theme preferences persist in browser local storage. Provider names, ticker symbols, source payloads, and saved user notes remain in their original language to preserve auditability.

Copy `.env.example` to `.env.local` and add keys for the sources you want to enable. `FRED_API_KEY`, `BEA_API_KEY`, and `CENSUS_API_KEY` enable their respective public APIs. BEA and Census indicators are automatically omitted from the API and UI until their keys are configured. Treasury Fiscal Data (with TreasuryDirect auction fallback) and BLS readings do not require a key, although an optional `BLS_API_KEY` raises the BLS request allowance.

When anonymous BLS access is exhausted—or when a prior-year CPI month is missing from a survey gap—Core CPI, payrolls, and unemployment readings automatically step back to the latest computable YoY period and fall back to their BLS-originated FRED series using `FRED_API_KEY`.

`FMP_API_KEY` enables quota-protected SPX, VIX, gold (`GCUSD`), and Bitcoin (`BTCUSD`) quotes in the market snapshot, plus the delayed Senate financial-disclosure feed when the configured plan permits that endpoint. The four 20-session ETF relative-strength indicators use Nasdaq public daily market data for KRE/SPY, RSP/SPY, IWM/SPY, and XLI/XLP, so they do not consume the FMP allowance. The **Next Fed decision** indicator uses Polymarket's public Gamma API (`auto:next-fed-decision`) to auto-discover the upcoming single-meeting FOMC market without a local credential and caches its normalized cut/hold/hike distribution for fifteen minutes. Choose an FMP subscription whose usage and display rights match your deployment; a key alone does not grant redistribution rights.

Set `REDIS_URL` to a `redis://` or TLS `rediss://` connection string (automatically set to `redis://redis:6379` in Docker Compose). Redis is required for FMP quota protection, 6-hour Gemini AI Market Insight & Market News caching, and weekly risk-score baselines. FRED and Treasury provider payloads are cached for one hour, BLS/BEA/Census payloads for twelve hours, and Nasdaq ETF history, NFCI history, economic calendar, fund flows, and normalized Senate disclosure results for six hours. Market quotes have a 40-call daily ledger, Senate pagination has an 8-call daily ledger, and Gemini insight/news each have a 20-call daily ledger. FMP calls fail closed when the shared quota ledger is unavailable.

### AI Market Insight & Market News (Gemini, 6-hour cache)

Both the Overview **AI Market Insight** and **Market News** cards run directly inside the Next.js service using `GEMINI_API_KEY` (default model `GEMINI_MODEL=gemini-2.5-flash`):

- **AI Market Insight (`/api/market-insight`)**: Synthesizes live indicator readings, NFCI, market snapshot, and Senate context into trilingual (`en`, `zh-CN`, `zh-TW`) executive summary + expandable detailed analysis. Cached in Redis for **6 hours** (`ai-market-insight:v1:active`) with an 8-day `latest` fallback and in-flight deduplication. Clicking **Generate with Gemini** serves the fresh cached report without redundant LLM calls until the 6-hour TTL expires.
- **Market News (`/api/market-news`)**: Uses Gemini with Google Search grounding (`google_search`) to surface and sort the latest US/Global market headlines focused on AI, semiconductors, technology, US markets, and macro policy. Cached in Redis for **6 hours** (`market-news:v1:active`) with an 8-day `latest` fallback and category filter pills.
- **Automatic background refresh**: Overview panels silently re-fetch in the background when their 6-hour cache expires or when a stale browser tab regains focus (`lib/use-auto-refresh.ts`), removing redundant manual Refresh buttons on Overview.
- Optional CLI publishing scripts (`pnpm insight:publish`, `pnpm news:publish`) remain available for offline workflows but are no longer required.

## Docker

To build and start the full stack (`redis`, `app` on port `3000`, and the background `refresh-worker`):

```bash
docker compose --env-file .env.local up --build -d --wait
```

The worker polls the featured macro indicators and current-year NFCI on startup
and every 15 minutes, even with no dashboard open. It uses the same routes and
provider caches as the app; polling does not force an upstream call on a cache
hit. After app or worker downtime the next startup poll fetches the latest
observations when the provider cache has expired. The Indicators panel also
refreshes on a visible tab without a manual click.

Use `docker compose logs -f refresh-worker` for structured
`macro_refresh_alert` and `macro_refresh_recovered` events. These are local
operator logs, not email or chat notifications. See the
[refresh and alert policy](docs/data-sources.md#background-refresh-and-alerts).

To run only Redis (for local `pnpm dev` development):

```bash
pnpm redis:up
pnpm dev
```

To inspect running containers, logs, or Redis keys:

```bash
docker compose --env-file .env.local ps
docker compose --env-file .env.local logs -f app
docker compose --env-file .env.local exec redis redis-cli INFO keyspace
```

To stop the containers without deleting the persistent `redis-data` volume:

```bash
docker compose --env-file .env.local down
```

For optional ngrok alpha tunneling (`APP_URL=https://salute-pang-bottom.ngrok-free.dev` in `.env.local`), run `pnpm alpha:tunnel` in a separate terminal once the app is listening on port `3000`. No ngrok token is stored in this repository.

## Validate

The nine-pillar alpha scoring rules and public-data proxy limitations are documented in
[scoring-v2-alpha](docs/scoring-v2-alpha.md). Daily prepare-only Chinese image generation
is documented in [moments-plan](docs/moments-plan.md); it never posts to WeChat.

```bash
pnpm check
```

## Move to macOS

The repository pins Node.js 22 in `.nvmrc` and pnpm in `package.json`. After cloning it on the Mac:

```bash
nvm install
nvm use
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

Add your API keys to the new `.env.local`; that file is intentionally excluded from Git. Observation notes, theme, and language preferences are stored in the browser. The Compose Redis volume stays on the original machine. An empty Redis instance can refill provider caches, and insight and news cards need their reports republished.

## Macro risk score

The headline regime uses `macro-risk-v2-alpha`, a 0–100 composite across nine pillars and 16 expected inputs. Liquidity and rates each carry 15% weight. Inflation, growth, labor, credit, earnings, breadth, and positioning each carry 10%. Missing components are excluded and the remaining weights are renormalized. Coverage reports how many expected inputs were available.

The zones are Defensive (0–20), Cautious (21–40), Mixed (41–60), Risk supportive (61–80), and Euphoric (81–100). Growth, earnings, and positioning use labeled public-data proxies. The model is descriptive and uncalibrated. See the [scoring methodology](docs/scoring-v2-alpha.md) for proxy definitions and stale-data behavior.

## Data status

The cross-asset snapshot uses quota-protected FMP quotes where the configured plan permits them, Nasdaq daily ETF data for RSP and JNK, and daily-close FRED observations otherwise. The indicator workspace includes normalized public readings from Treasury Fiscal Data, BLS, and Nasdaq; plus keyed BEA, Census, and FRED readings. Each reading exposes provenance, observation date, calculation, and freshness. See [the data-source policy](docs/data-sources.md) for coverage, licensing boundaries, scoring thresholds, and revision handling.

The S&P 500, VIX, gold, and Bitcoin cards use individual FMP quotes supported by the configured Basic plan. Nasdaq 100, 10-year real yield, and high-yield OAS use daily FRED observations, while RSP and JNK use their latest Nasdaq daily closes. The snapshot refreshes from Redis every five minutes while visible; upstream data is cached for 55 minutes during market hours and six hours outside the market window.

The Overview page's AI market insight is generated via Gemini (`GEMINI_API_KEY`) on first request or after its 6-hour Redis TTL expires, synthesizing live indicator readings, NFCI, market snapshot, and Senate context into trilingual summaries with an expandable detailed report. Optional offline Markdown publication remains documented in [the report contract](reports/market-insights/README.md).

## Macro Time Machine (`/time-machine`)

Macro Time Machine lets you scrub across 25+ years of weekly U.S. macro history (`2000–present`, 1,404 weekly snapshots bundled in `data/history-v2-alpha.json` and `data/episodes.json`) evaluated through the exact `macro-risk-v2-alpha` scorer:

- **Crisis Replay**: Synchronized Composite Risk + S&P 500 drawdown timeline, Play/Pause animation, and 6 landmark episode bookmarks (`2000 Dot-Com`, `2008 GFC`, `2011 Euro Crisis`, `2018 Vol/QT`, `2020 COVID`, `2022 Inflation`).
- **What-If Stress-Test Lab**: Drag live macro sliders or apply 4 shock presets to recompute the 0–100 composite score and per-pillar delta attribution client-side in real time with URL-shareable state.
- **Historical Analog Explorer**: Masked standardized RMS distance with `±26`-week non-maximum suppression surfaces Top-5 de-clustered historical episodes with descriptive forward 3M/6M/12M context.
- **Regime Card Export**: Export trilingual PNG cards for Replay, What-If, or Analog views.

## Financial conditions

The Overview includes a reusable **Chicago Fed NFCI — YTD** chart backed by FRED's weekly `NFCI` series. The `/api/financial-conditions/nfci` route accepts an optional `year` query, preserves every available weekly observation without interpolation, and returns the latest value, YTD change/high/low, four-week change, direction, source, observation date, retrieval time, and freshness. Positive NFCI values are tighter than average and negative values are looser than average; the chart is an aggregate cross-check, not a tenth pillar or a mechanical signal.

## Comparing changes over time

- **Weekly Delta (`What changed`).** Paired 1:1 beside the 9-pillar Weekly Scorecard, comparing each pillar's live score against the prior week's snapshot (persisted weekly in Redis under `risk-score:weekly:v1:<YYYY-Www>`, falling back to the prior Friday in `data/history-v2-alpha.json`).
- **Fund flows versus breadth.** Compare weekly domestic equity fund flows with the change in the RSP/SPY price ratio over the corresponding week. A positive relative return means equal-weight equities outperformed cap-weighted equities over the displayed dates.
- **Economic releases and revisions.** Compare two dated FRED vintages (`realtime_end=9999-12-31`) for payrolls (`PAYEMS`) and core CPI (`CPILFESL`, with comparable 1-month MoM fallback when a prior-year survey month is missing). Requires `FRED_API_KEY`.

## Weekly fund flows

The Overview tracks weekly estimates from the Investment Company Institute. Domestic equity flows combine mutual fund net new cash flow and ETF net issuance. The panel shows each component, up to 13 weeks of history, a trailing four-week total when consecutive observations are available, and comparisons with world equity and bond funds. Figures describe activity in fund shares and are independent of the macro score. [ICI weekly releases](https://www.ici.org/research/stats/combined_flows)

ICI’s public release covers five weeks. With Redis configured, the dashboard retains observed weeks as releases arrive and can display up to 13 weeks.

## Prime Book positioning

The Overview includes a provider-separated hedge-fund positioning panel. Its default public source is the token-free U.S. Office of Financial Research Hedge Fund Monitor API: quarterly aggregate SEC Form PF long equity exposure, short equity exposure, and net assets are normalized into gross equity exposure/NAV, net equity exposure/NAV, and long/short ratio. The UI labels this as a delayed public regulatory aggregate—not Goldman, Morgan Stanley, or J.P. Morgan Prime Book data—and shows quarter-over-quarter, one-year, percentile, vintage, methodology, and freshness information.

Licensed Prime Book observations remain a separate optional provider series. After display rights are reviewed, operators can add them through the documented [manual ingestion contract](docs/prime-book-data.md) or point `PRIME_BOOK_DATA_PATH` at an equivalent JSON file. The API never joins different providers into a continuous series and flags stale, invalid, or internally inconsistent data.

## Sector view

The **Sectors** workspace ranks the eleven U.S. Select Sector SPDR ETFs using Nasdaq daily closes. `sector-etf-risk-v1` combines absolute momentum (40%), 20-session relative strength versus SPY (35%), 14-session RSI (15%), and inverse 20-session realized volatility (10%). Cards expose the one-day and 20-session returns, relative return, RSI, volatility, observation date, and data status. Results are cached in Redis for six hours and do not consume the FMP allowance.

This is an ETF-level price model. It does not claim constituent advance/decline breadth, earnings breadth, or expected returns. A licensed constituent feed would be required before adding those measures.

## Senate trading disclosures

The **Senate trades** workspace uses FMP's paginated Latest Senate Financial Disclosures endpoint and cross-checks party codes with the official Senate XML roster. It supports 30D, 90D, YTD, and 1Y transaction-date windows, defaulting to 90D. Direct-equity purchases are normalized separately from other disclosed assets; spouse and dependent-child ownership remain labeled, amounts remain lower/upper ranges, and trade date, disclosure date, lag, source link, freshness, deduplication, and amendment lineage remain visible.

Bipartisan results require at least one distinct Democratic and one distinct Republican senator household. Party lists rank first by distinct senators, then event count, most recent transaction date, and ticker; Independents remain separate. The current-roster party resolution is explicitly labeled, and unmapped members do not silently enter party rankings. The module is descriptive and never changes the automated macro risk score.

Cached APIs are available at `/api/senate-trades`, `/api/senate-trades/recent`, `/api/senate-trades/bipartisan`, `/api/senate-trades/popular`, and `/api/senate-trades/ticker/[ticker]`.

## Interface behavior

- The header theme switcher cycles cleanly across **Light / Dark / Auto** modes, persists the choice on the device, and applies pre-hydration theming without flicker.
- The header language selector switches between English, Simplified Chinese, and Traditional Chinese, persists the selection on the device, and updates the document language and locale-aware dates.
- All dashboard selectors use unified Radix Gallery dropdowns (`components/ui/gallery-select.tsx`) styled consistently in Light and Dark themes.
- Overview panels silently auto-refresh in the background when their 6-hour caches expire (`lib/use-auto-refresh.ts`), eliminating redundant manual Refresh buttons on Overview.
- The Overview **Market News** card generates citation-grounded US/Global headlines (AI, semiconductors, tech, US markets, macro) via Gemini Google Search every 6 hours, stores the feed in Redis (`market-news:v1:active` + 8-day `latest` fallback), and offers category filter pills.
- The nine-pillar scorecard displays badges from the live composite model alongside a 1:1 aligned **Weekly Delta** column showing per-pillar week-over-week movement.
- The dedicated **Sectors** workspace compares all eleven Select Sector SPDR ETFs against SPY using a separate, disclosed price-behavior model.
- The market snapshot presents nine cards in a maximum three-column grid: SPX, Nasdaq 100, equal weight, 10-year real yield, high-yield OAS, VIX, gold, JNK, and Bitcoin.
- **Read detailed analysis** expands the AI insight card in place and displays the complete report without modals or nested scroll containers; **Hide detailed analysis** collapses it again.
- **Senate trades** is a separate read-only research workspace with an explicit unavailable state when FMP or Redis quota protection cannot be reached.

## Local observations

The Overview stores observation notes in browser local storage. The codebase also contains a weekly review snapshot and export module. See the [architecture guide](docs/architecture.md) for its relationship to the current dashboard.
