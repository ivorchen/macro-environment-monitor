<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->


# Codex project instructions

Use the [project pstack workflow](docs/pstack-workflow.md) with the personal `$pstack-codex` skill when available for dashboard features that cross the data and UI layers, discrepancies between live and tested behavior, and end-to-end verification. Invoke it explicitly with `$pstack-codex`, for example `$pstack-codex verify Weekly Fund Flows from the ICI release through Overview`.

For complex coding tasks, use the `astra-orchestrator` skill when its trigger conditions match.

The root agent owns architecture, decomposition, integration, and final verification.
Prefer specialized subagents for bounded exploration, implementation, testing, review, and technical research.

Do not delegate trivial work merely for parallelism.
Do not let multiple implementation agents edit the same files without explicit ownership boundaries.
User instructions always take precedence over this orchestration policy.

---

# Project context

Macro Environment Monitor is a self-contained Next.js App Router dashboard for evaluating the U.S. equity macro environment. It shows a descriptive 0–100 regime score, pillar-aligned weekly deltas, source observations and coverage, Gemini-powered AI market insight and market news (6-hour Redis-cached), and separate market research views. The workspaces are Overview, Indicators, Sectors, Senate Trades, and **Macro Time Machine (`/time-machine`)**. The UI supports English, Simplified Chinese, and Traditional Chinese with a 3-state Light / Dark / Auto theme switcher.

At runtime the service depends only on **Redis** (`REDIS_URL`) and configured **API keys** (`GEMINI_API_KEY`, `FRED_API_KEY`, and optional `BLS_API_KEY`, `BEA_API_KEY`, `CENSUS_API_KEY`, `FMP_API_KEY`), plus its bundled read-only static JSON archive under `data/` (`data/history-v2-alpha.json`, `data/episodes.json`). No desktop automation or external database is required.

## Where to start

| Task | Start here |
| --- | --- |
| Dashboard, navigation, theme, or localization | `app/page.tsx`, `app/layout.tsx`, `components/macro-dashboard.tsx`, `components/ui/gallery-select.tsx`, `lib/i18n.tsx`, and [architecture](docs/architecture.md) |
| Composite score, pillar badges, or Weekly Delta | `app/api/risk-score/route.ts`, `lib/risk-score.ts`, `lib/weekly-baseline.ts`, `components/weekly-delta-panel.tsx`, and [scoring rules](docs/scoring-v2-alpha.md) |
| Indicators, providers, freshness, and cache | `lib/data/source-registry.ts`, `lib/data/load-readings.ts`, `lib/data/adapters/`, `lib/data/redis-cache.ts`, and [source policy](docs/data-sources.md) |
| AI Market Insight & Google-Search Market News | `app/api/market-insight/route.ts`, `lib/data/gemini-insight.ts`, `lib/data/market-insight.ts`, `app/api/market-news/route.ts`, `lib/data/gemini-news.ts`, `lib/data/market-news.ts`, `lib/use-auto-refresh.ts` |
| Macro Time Machine (`/time-machine`) | `app/time-machine/page.tsx`, `app/api/time-machine/history/route.ts`, `lib/time-machine/`, `components/time-machine/`, `data/history-v2-alpha.json`, `data/episodes.json` |
| Sector rankings, Senate data, positioning, fund flows, revisions | [Architecture and route map](docs/architecture.md) and the [Prime Book data contract](docs/prime-book-data.md) |
| Optional offline CLI publishers or Moments workflow | [Insight contract](reports/market-insights/README.md), [news contract](reports/market-news/README.md), and [Moments plan](docs/moments-plan.md) |
| Setup, Docker Compose, environment, or verification | [Development conventions](docs/conventions.md) and [README](README.md) |

## Invariants

- The active model is `macro-risk-v2-alpha` with nine pillars and 16 expected inputs. The score route supplies registry readings, NFCI data, and weekly baseline snapshots to `calculateRiskScore`. Senate trades, sector rankings, Weekly Fund Flows, Fund Flows vs Breadth, Releases & Revisions, and OFR/Prime Book positioning are separate descriptive modules. Keep growth, earnings, and positioning proxy labels visible.
- Keep source observation dates separate from retrieval or publication timestamps. Surface missing credentials, provider errors, and invalid data explicitly. Omit optional BEA and Census readings until their keys are set. Preserve gaps in weekly NFCI and exclude missing inputs rather than substituting zero.
- FMP market quotes (40/day), FMP Senate pagination (8/day), Gemini insight generation (20/day), and Gemini news generation (20/day) use Redis-backed `RequestGate` protection. Keep FMP gates fail-closed.
- AI Market Insight and Market News generate directly via Gemini (`GEMINI_API_KEY`) when the 6-hour Redis active cache expires, with in-flight deduplication and 8-day `latest` Redis fallback. Overview panels silently auto-refresh via `lib/use-auto-refresh.ts` when caches expire instead of exposing redundant manual Refresh buttons.
- Localize dashboard controls, statuses, and dates across all three locales. Preserve provider names, ticker symbols, raw source payloads, user notes, and verbatim report text.
- Keep credentials in gitignored `.env.local` and generated reports under their ignored output paths. Keep `data/` bundled in the Docker runner stage (`Dockerfile`).

## Production Rollout Policy (Mandatory)

All agents **MUST** follow [docs/release-process.md](docs/release-process.md) for every production release:

- **Merge all changes into `main` only.** Never deploy production from a feature branch or an unmerged commit.
- **Trigger Cloudflare production deployments only via semantic version tags on `main`** (`vMAJOR.MINOR.PATCH`, e.g. `v0.1.0`):
  1. Merge and push the validated changes to `main`.
  2. Create an annotated semver tag pointing to `origin/main` (`git tag -a vX.Y.Z origin/main -m "Release vX.Y.Z"`) and push the tag (`git push origin vX.Y.Z`).
  3. Let `.github/workflows/cloudflare.yml` validate and deploy the production Worker. Never run manual `wrangler deploy` against production.
- **Production Docker builds:** Build production Docker images from a clean checkout of GitHub's `main` branch after pushing release changes to `main`.

## Quick checks

Use Node.js 22 from `.nvmrc` and the pnpm version pinned in `package.json`. Run `docker compose --env-file .env.local up --build -d` for the full self-contained stack (app + Redis), or `pnpm redis:up` + `pnpm dev` for local development. Run `pnpm check` for tests, lint, and the production build.

When changing behavior, update the relevant contract or guide alongside the code.
