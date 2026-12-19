# Convex CI/CD + Migrations

Production deploys ship the **web client and the Convex backend together** from
a single commit, because the Convex deploy runs _inside_ the Cloudflare Pages
build (the same way our Vercel projects deploy Convex during their build).

## What runs where

1. PR opened/updated:
   - `CI` (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests, and the
     e2e smoke.
   - Cloudflare Pages builds a **preview**. No `CONVEX_DEPLOY_KEY` is set for the
     Preview environment, so the preview build skips the Convex deploy and just
     builds the web app (pointing at prod Convex via `VITE_CONVEX_URL`).
2. `main` push:
   - `CI` runs again.
   - Cloudflare Pages builds **production** via `scripts/cloudflare-build.sh`,
     which activates the Convex functions → runs the OpenF1 smoke test → runs
     prod migrations → builds the web app against that backend → confirms the
     same Convex revision, then publishes. If a deployment check fails, the
     web build is not published.

Immediately after the backend deploy, the build runs a read-only OpenF1 smoke
test inside the production Convex environment. It verifies outbound access,
session discovery, result parsing, DNF handling, and driver-number mappings.
It does not publish results or write database records. A failure stops the web
build. Override its historical fixture when necessary with
`OPENF1_SMOKE_SESSION_KEY`; the session it reads by default is declared once, as
`SMOKE_TEST_SESSION_KEY` in `openF1Results.ts`.

Three answers from OpenF1 are reported as a skip rather than a failure, because
none of them is something a deploy can fix: the live-session block on the free
tier, unavailable paid access, and a session whose classification has not been
published yet (HTTP 404 `No results found.`). The driver-number check is also
skipped for practice sessions, where reserves who are not on the roster are
expected: practice ingestion reads names from OpenF1's own session roster.

There is no GitHub Action that deploys Convex — production Convex deploys happen
only via the Cloudflare Pages build. To deploy Convex by hand (e.g. Cloudflare is
down), run `pnpm deploy:backend` locally.

## Cloudflare Pages configuration

1. **Build command:** `bash scripts/cloudflare-build.sh`
2. **Environment variables:**
   - Set `CONVEX_DEPLOY_KEY` to a Convex **Production Deploy Key**, scoped to the
     **Production** environment only. Do **not** set it for Preview — that guard
     is what stops PR previews from deploying to prod.
   - Keep `VITE_CONVEX_URL` (and the Clerk vars) as they are. On production it is
     overridden by the URL `convex deploy` injects; on preview it points the
     preview client at prod Convex.

## GitHub secrets

No secret is needed for deploying — that is driven by `CONVEX_DEPLOY_KEY` in the
Cloudflare Pages Production environment. The GitHub secrets that remain
(`CLERK_*`, `VITE_CLERK_PUBLISHABLE_KEY`, `CONVEX_DEPLOY_KEY`,
`CONVEX_DEPLOYMENT`, `VITE_CONVEX_URL`) are consumed only by the `web-e2e-smoke`
job in `ci.yml`.

Two more are used after a deploy, by `.github/workflows/purge-edge-cache.yml`.
When Pages reports a `main` deploy live (its "Cloudflare Pages" check run), that
workflow purges the zone's edge cache, so crawlers stop getting the previous
deploy's HTML. It can also be run by hand from the Actions tab.

- `CLOUDFLARE_ZONE_ID`: the grandprixpicks.com zone ID (zone Overview page in
  the Cloudflare dashboard).
- `CLOUDFLARE_CACHE_PURGE_TOKEN`: an API token with one permission,
  Zone > Cache Purge > Purge, for that zone only.

The purge cannot run in `scripts/cloudflare-build.sh`: the build ends before
Pages publishes it, so a purge there would refill the cache from the old
deploy.

## Migration registry

Migrations are defined in:

- `apps/backend/convex/migrations.config.json`

Current entries:

1. `seed:migrateSessionTypes`

To add a new migration:

1. Add an idempotent Convex function (mutation/internalMutation).
2. Append it to `apps/backend/convex/migrations.config.json` in execution order.
3. Merge to `main`; the Cloudflare production build runs it automatically after
   `convex deploy` (via `pnpm cf:postdeploy`).

## Local migration commands

Run all configured migrations:

```bash
pnpm convex:migrations
```

Run on production:

```bash
pnpm convex:migrations:prod
```

Dry run (print commands only):

```bash
pnpm convex:migrations --dry-run --prod
```

Run specific migrations:

```bash
pnpm convex:migrations --only seed:migrateSessionTypes
```

Run the OpenF1 smoke test against the configured development deployment:

```bash
pnpm --filter @grandprixpicks/backend smoke:openf1
```

Run it against production:

```bash
pnpm --filter @grandprixpicks/backend smoke:openf1:prod
```
