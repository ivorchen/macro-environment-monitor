# Production Release & Rollout Policy

All production releases—both **Cloudflare Workers** and **Docker**—must follow this workflow without exception.

## Mandatory Rules

1. **Merge to `main` only.** All feature branches, bug fixes, and patches must be merged into `main` first. Never deploy directly from a feature branch or an unmerged commit.
2. **Release via semantic version tags on `main`.** Production Cloudflare Worker deployments are triggered **only** when a semantic version tag matching `vMAJOR.MINOR.PATCH` (for example, `v0.1.0`, `v0.1.1`, `v0.2.0`) is created on a commit that is an ancestor of `origin/main` and pushed to GitHub.
3. **Never deploy manually with `wrangler deploy` for production rollouts.** Let [`.github/workflows/cloudflare.yml`](../.github/workflows/cloudflare.yml) run `Validate Worker` and `Deploy production Worker` from the pushed release tag.
4. **Build production Docker images from a clean `main` checkout** after release changes are merged and pushed to `main`.

## Step-by-Step Production Rollout

### 1. Merge changes into `main`

Ensure local validation passes before merging:

```bash
pnpm check
pnpm worker:build
pnpm exec tsc --noEmit
```

Merge your PR or changes into `main` and push `main` to `origin`. Pushes and pull requests to `main` automatically run the `Validate Worker` job (tests, lint, Worker build, typecheck, and `wrangler deploy --dry-run`) without deploying.

### 2. Create and push a semantic version tag on `main`

Check the latest existing version tag, then create an annotated tag on the latest `origin/main` commit:

```bash
git fetch origin main --tags
git tag --list 'v*' --sort=-v:refname | head -n 5

# Example: bump to v0.1.0 (or next PATCH / MINOR / MAJOR)
git tag -a v0.1.0 origin/main -m "Release v0.1.0"
git push origin v0.1.0
```

### 3. Automated Cloudflare Workers deployment

Pushing `vX.Y.Z` triggers [`.github/workflows/cloudflare.yml`](../.github/workflows/cloudflare.yml):

1. **`Validate Worker`** runs `pnpm test`, `pnpm lint`, `pnpm worker:build`, `tsc --noEmit`, and `pnpm worker:deploy --dry-run`.
2. **`Deploy production Worker`** runs only when:
   - The event is a tag push matching `v*.*.*`
   - Repository variable `CLOUDFLARE_DEPLOY_ENABLED` is `true`
   - The tag strictly matches `^v[0-9]+\.[0-9]+\.[0-9]+$`
   - The tagged commit is verified to be on `origin/main` (`git merge-base --is-ancestor "$GITHUB_SHA" origin/main`)
3. Wrangler builds for `CLOUDFLARE_APP_URL` and deploys to the `cloudflare-production` environment with `CLOUDFLARE_PROVIDER_SECRETS_JSON`.

### 4. Production Docker rollout (optional / self-hosted)

From a clean checkout of `main` (at the same release commit/tag):

```bash
docker compose --env-file .env.local up --build -d --wait
```

## Versioning Convention

Follow [Semantic Versioning](https://semver.org/):

- **`vMAJOR.MINOR.PATCH`** (always prefixed with lowercase `v`, e.g., `v0.1.0`):
  - **PATCH** (`v0.1.1`): bug fixes, provider fallbacks, documentation or config fixes
  - **MINOR** (`v0.2.0`): backwards-compatible new dashboard features, indicators, or API capabilities
  - **MAJOR** (`v1.0.0`): breaking model, API, or architecture changes
