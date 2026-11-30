# Development & Coding Conventions

Practical setup, conventions, testing, and known codebase notes for working in **Macro Environment Monitor**.

## Environment variables

Copy `.env.example` to `.env.local` (gitignored) for local development.

| Variable | Required? | Purpose & behavior |
| --- | --- | --- |
| `APP_URL` | Optional (defaults to `http://localhost:3000`) | Used for `metadataBase` canonical/OpenGraph URLs (`app/layout.tsx`) and `allowedDevOrigins` (`next.config.ts`). |
| `REDIS_URL` | Required for full functionality (auto-set to `redis://redis:6379` in Compose) | `redis://` or TLS `rediss://` connection string (e.g. `redis://127.0.0.1:6379`). Powers provider caches, 6-hour AI insight/news caching, weekly baselines, and FMP/Gemini daily request gates. |
| `REDIS_KEY_PREFIX` | Optional (default `macro-monitor`) | Namespace prefix for all cache, insight, news, baseline, and request-budget keys. |
| `GEMINI_API_KEY` | Recommended | Enables 6-hour cached AI Market Insight synthesis and Google-Search-grounded Market News directly inside the service. |
| `GEMINI_MODEL` | Optional (default `gemini-2.5-flash`) | Gemini model ID used by `lib/data/gemini-insight.ts` and `lib/data/gemini-news.ts`. |
| `FRED_API_KEY` | Strongly recommended | Enables FRED indicators, NFCI YTD history, economic calendar, Releases & Revisions, FRED market-snapshot fallbacks, and BLS→FRED fallback (`CPILFESL`, `PAYEMS`, `UNRATE`). |
| `BLS_API_KEY` | Optional | Raises BLS daily query allowance from 25 to 500. |
| `BEA_API_KEY` | Optional | Enables Core PCE (`inflation-core-pce`); omitted from API/UI when unset. |
| `CENSUS_API_KEY` | Optional | Enables Advance Retail Sales (`growth-retail-sales`); omitted from API/UI when unset. |
| `FMP_API_KEY` | Optional | Enables SPX/VIX/GCUSD/BTCUSD quotes and Senate disclosures (requires `REDIS_URL` for quota gating and a plan licensed for the deployment's use). |
| `PRIME_BOOK_DATA_PATH` | Optional | Overrides default `data/prime-book-observations.json` for operator-managed licensed Prime Book JSON. |
| `NEXT_STANDALONE` | Build-time (`"1"` in Docker) | Enables Next.js `output: "standalone"` (`next.config.ts`). |
| `MOMENTS_APP_URL` | Optional (default `http://127.0.0.1:3000`) | Target origin for `pnpm moments:prepare`. |
| `MOMENTS_OUTPUT_DIR` | Optional (default `reports/moments`) | Private output directory for Moments packages. |
| `MOMENTS_BROWSER_CHANNEL` | Optional (default `chrome`) | Playwright Chromium channel for `pnpm moments:prepare`. |

## Coding & framework conventions

1. **Next.js 16 awareness**:
   - Before modifying App Router APIs, route configs, caching, or metadata, consult `node_modules/next/dist/docs/` per the rule in [AGENTS.md](../AGENTS.md).
   - Server-only modules importing `redis` or `node:fs` must carry `import "server-only";` (e.g., `lib/data/redis-cache.ts`, `lib/data/prime-book-server.ts`, `lib/data/senate-server.ts`) so client bundles never pull Node built-ins.
   - Keep `lib/data/prime-book.ts` (pure normalization/types) separate from `lib/data/prime-book-server.ts` (Node `fs` + Redis + OFR fetch), and similarly `lib/data/senate-trades.ts` separate from `lib/data/senate-server.ts`.
2. **TypeScript & styling**:
   - `tsconfig.json` has `"strict": true` and path alias `@/*` mapped to `./*`.
   - Tailwind CSS v4 + shadcn/ui primitives under `components/ui/`. Do not edit `components/ui/` primitives unnecessarily when composing new dashboard panels.
3. **Internationalization (`lib/i18n.tsx`)**:
   - All dashboard chrome, navigation, labels, help copy, and date formatting must support `"en"`, `"zh-CN"`, and `"zh-TW"` via `useI18n()`.
   - **Auditability rule**: Do NOT translate provider names, ticker symbols, raw source payloads, saved user notes, or verbatim task report prose.
   - Publishers (`insight:publish`, `news:publish`) enforce complete `zh-CN` and `zh-TW` translations in input files before touching Redis.
4. **Data integrity**:
   - Never cache failed or unavailable provider responses (`shouldCache` must guard completeness).
   - Always propagate `observationDate` (or `disclosureDate`/`transactionDate`) separately from `generatedAt` / retrieval timestamps.
   - Reuse `loadCachedProvider` for provider caches. Preserve Redis-backed `RequestGate` enforcement for FMP calls.
5. **Ignored generated artifacts**:
   - Generated reports (`reports/market-insights/*.md` except `README.md`, `reports/market-news/*.json` except `README.md`) and `reports/moments/` are gitignored by design. Never force-commit generated reports or `.env.local`.

## Testing & verification

- **Unit & component tests**: Colocated `*.test.ts` files across `lib/` and `*.test.mjs` files in `scripts/`, executed with Vitest (`pnpm test`, which excludes `work/**`).
- **Linting**: `pnpm lint` runs ESLint 9 (`eslint-config-next/core-web-vitals` + `typescript`, ignoring `.next/**`, `coverage/**`, `work/**`, `next-env.d.ts`).
- **Full pre-merge / post-edit check**:
  ```bash
  pnpm check   # runs pnpm test && pnpm lint && pnpm build
  ```
- **Publisher dry runs**: Always test insight and news payloads with `--dry-run` before writing to Redis:
  ```bash
  pnpm insight:publish -- reports/market-insights/YYYY-MM-DD.md --dry-run
  pnpm news:publish -- reports/market-news/YYYY-MM-DD.json --dry-run
  ```

## Docker Compose & local development

- **Full self-contained stack (`redis` + `app` on port `3000`)**:
  ```bash
  docker compose --env-file .env.local up --build -d --wait
  ```
  `Dockerfile` copies `data/` into the standalone runner stage and starts `server.js` with `--no-experimental-require-module` for Node 22 compatibility with Next.js standalone tracing.
- **Local dev with Docker Redis**:
  ```bash
  pnpm redis:up
  pnpm dev
  ```
- **Optional ngrok alpha tunnel** (when `APP_URL` is configured in `.env.local`):
  ```bash
  pnpm alpha:tunnel
  ```

## Known codebase notes

- **Weekly review history module**: [lib/review-history.ts](../lib/review-history.ts) and [components/weekly-history-panel.tsx](../components/weekly-history-panel.tsx) implement full versioned weekly review snapshots (`macro-monitor-history-v1`), comparison, outcome scoring, and Markdown export, while `components/macro-dashboard.tsx` currently mounts a lighter local observations dialog (`macro-monitor-state-v1`).
