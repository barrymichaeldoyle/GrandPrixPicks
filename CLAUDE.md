# Grand Prix Picks

Before writing or changing any user-facing copy, read
`docs/product-voice.md`. Treat its rules and examples as acceptance criteria.
Do not invent helper text, headings, taglines, or explanatory prose unless the
feature requires them.

Before adding a page, a page template or a sitemap entry, read
`docs/seo-content-policy.md`. AdSense rejected the site four times for "low
value content" and we stopped applying in October 2026, but the measured cause
(duplicate and templated pages, not short ones) is a search problem too, so the
answer is still almost never another page.

F1 prediction game where users pick their top 5 drivers for each session of a
race weekend and earn points based on accuracy. Beyond the core Top 5 game it
also has teammate Head-to-Head (H2H) picks, private leagues, an activity feed,
following/followers, and push + in-app notifications. A paid season pass is
built in the backend but shelved: nothing is on sale and its pages are gone.

## Monorepo Layout

pnpm workspace (`pnpm-workspace.yaml`) with `apps/*` and `packages/*`:

```
apps/
  web/        # TanStack Router + Vite web app (SSR via Nitro, deployed to Cloudflare Pages)
  mobile/     # Expo / React Native app (iOS + Android, also runs on web via Expo)
  backend/    # Convex backend (schema, queries/mutations, scoring, emails)
  trmnl/      # TRMNL e-ink plugin: Liquid layouts + settings (no package.json;
              # polls apps/web /api/trmnl/weekend; docs/trmnl-plugin-specification.md)
packages/
  shared/     # Code shared between web + mobile (e.g. session types, scoring constants)
convex/       # Root-level _generated only — actual Convex code lives in apps/backend/convex
```

Workspace package names:

- `@grandprixpicks/web`
- `@grandprixpicks/mobile`
- `@grandprixpicks/backend`
- `@grandprixpicks/shared`

## Tech Stack

### Web (`apps/web`)

- React 19 + TanStack Router (file-based routing) + TanStack Query
- Tailwind CSS 4
- Vite 7 + Nitro (SSR)
- Cloudflare Pages (via Wrangler)
- Sentry error monitoring
- Playwright (E2E), Vitest (unit), Storybook (component)

### Mobile (`apps/mobile`)

- Expo SDK ~58 + React Native 0.88
- React Navigation (native-stack + bottom-tabs)
- `@clerk/expo` for auth
- `react-native-mmkv` for storage, `react-native-nitro-modules`
- `expo-notifications`, `expo-apple-authentication`, `expo-haptics`, `expo-secure-store`
- Available Expo skills: `expo-dev-client`, `expo-deployment`, `expo-module`, `building-native-ui`, `expo-tailwind-setup`, `expo-cicd-workflows`, `upgrading-expo`, `use-dom`, `native-data-fetching`, `expo-api-routes`

### Backend (`apps/backend`)

- Convex (backend-as-a-service with real-time subscriptions)
- Clerk for auth (OpenID Connect, JWT verification)
- React Email for transactional emails
- Paddle for billing (season pass, shelved) — webhook verified in the web server layer
- Expo push + web push for notifications

## Commands (run from repo root)

- `pnpm dev` — Web dev (Vite on port 3000) **plus `convex dev`**, which pushes
  the backend code in this checkout to the dev deployment. `pnpm dev:web` is the
  same command. For Vite alone: `pnpm --filter @grandprixpicks/web dev:vite`.
  Also: `pnpm dev:mobile` (Expo), `pnpm dev:backend` (Convex)
- `pnpm ios` / `pnpm android` — Launch Expo on simulator
- `pnpm build` — Web production build
- `pnpm test` — Vitest across shared, backend and web. Narrow it with
  `pnpm test:shared` / `test:backend` / `test:web`. Mobile is separate
  (`pnpm test:mobile`) because it needs its own environment.
- `pnpm test:e2e` — Playwright (web only)
- `pnpm lint` / `pnpm lint:fix` — oxlint across web + backend + mobile
- `pnpm format` / `pnpm check` — oxfmt (format / check both)
- `pnpm typecheck` — TS across shared, web, backend (mobile has its own `pnpm --filter @grandprixpicks/mobile typecheck`)
- `pnpm knip` — Detect unused code/exports
- `pnpm storybook` — Storybook on port 6006
- `pnpm deploy` / `pnpm deploy:backend` — Cloudflare Pages / Convex prod
  (manual, web-only / backend-only — see Deploys below before reaching for these)
- `scripts/gpp.mjs` — operator CLI with compact output (`docs/gpp-cli.md`).
  Reach for it before raw `convex run`, a screenshot or reading `schema.ts`:
  `race [slug] --prod` for weekend state, `news …` for race news, `page <url>`
  for the SSR text of a page, `schema [table]` for Convex tables, `usage` for
  which tool calls cost the most output.
  For any other prod function, use `run <module:fn> '<json>' --prod`: it checks
  the args against the live spec first, and a hook blocks raw
  `convex run --prod` because a bad call there lands in Sentry.

## Deploys

**A push to `main` deploys everything.** Cloudflare Pages runs
`scripts/cloudflare-build.sh`, which deploys **Convex first**, smoke-tests
OpenF1, runs prod migrations, then builds the web client against the backend
that is already live. Web and backend ship together from one commit, in the
right order, with no manual step. Do not tell the user a backend change is
"still pending" after a normal push, and do not offer to run `pnpm
deploy:backend` for them: that is the same deploy done twice.

The manual scripts are the exception, not the norm:

- `pnpm deploy` builds web locally and uploads it, from whatever branch you are
  on, skipping CI **and** skipping Convex. That is the one path that can leave
  prod web calling functions prod Convex does not have.
- `pnpm deploy:backend` is for deploying Convex by hand when Cloudflare is down.

Verify rather than assume: `npx convex function-spec --prod` shows what is
actually live. Full detail in `docs/convex-cicd.md`.

## Docs

`docs/` describes behaviour the code owns, so it drifts, and it is believed
because it reads like a specification.

- **Where a doc and the code disagree, the code is right and the doc is the
  bug.** Fix it in the same commit. `race-news.md` promised driver badges that
  both news surfaces had already removed, and that sentence cost a request:
  it produced a confident report of a defect that did not exist.
- **A doc describing UI names the component it describes**, so a change to that
  component knows what to update.
- Product vocabulary is another recurring source of drift. Check the code
  before writing player-facing copy.
- Before querying PostHog, read `docs/posthog-queries.md`: it has the SQL call
  shape, the internal-user filter and the event names, so `info execute-sql`
  (42k characters) and `read-data-schema` can usually be skipped.

## Guardrails

Beyond `pnpm lint` / `typecheck` / `test`, three checks are hand-run because
they talk to the network:

- `check:duplication` — the duplication measurement in
  `docs/seo-content-policy.md`. Run before adding any page.
- `check:writeup-links` — every source cited in the race weekend content
  (`packages/shared/src/raceContent`) still resolves.
- `check:external-links` — every outbound URL in web, backend, mobile and shared
  source (`--crawl <origin>` adds links from SSR pages, `--urls <tsv>` a list).

`lint:writeup-sources` runs in `pnpm lint` and is mechanical only: it cannot
tell whether a source supports the claim beside it. That is "Verifying a
claim" in `docs/race-weekend-page.md`.

## Git Workflow

- **Work directly on `main`.** Do not create a feature branch, switch branches,
  or open a PR unless explicitly asked to. This overrides the default "branch
  before committing on the default branch" behaviour.
- If the repo is already on a non-`main` branch, stay on it — don't switch to
  `main` on your own either. Just don't create new branches unprompted.
- Committing and pushing still only happen when explicitly asked.

## Project Structure

### `apps/web/src/`

```
routes/                # TanStack Router file-based routes
  __root.tsx           # Root layout (providers, theme, header/footer)
  index.tsx            # Home page (countdown, season strip, teaser sections)
  races/index.tsx      # Race calendar listing
  races/$raceSlug/     # Race detail — resolved by slug (legacy ids redirect)
    index.tsx          # Route component: loader + RaceDetailPage
    -components/        # Page-private components (RaceEventPage, H2H sections)
    -hooks/             # Page-private hooks (useRaceWeekendData)
  leaderboard.tsx      # Season + weekend standings (Top 5 / H2H / combined)
  leagues/             # Private leagues: index, create, $slug, $slug/settings
  feed.tsx + feed/     # /feed 301s to / (retired); feed.$feedEventId.tsx serves old notification links
  p/$username/         # Public profiles (+ followers / following lists)
  me.tsx               # Redirect to the signed-in user's profile
  settings.tsx         # Account settings (profile, regional, notifications)
  pricing.tsx, pay.tsx, refund-policy.tsx  # 301s only: the paid plan is shelved
  support.tsx          # Support request form
  trmnl.tsx            # TRMNL plugin page: photo, setup, every moment x size (indexed)
  f1-news-api.tsx      # News API landing page: uses, an example, the waiting list (indexed)
  f1-news-api_.keys.tsx  # /f1-news-api/keys: create + revoke your own free API keys (noindex)
  admin/               # Admin routes (race management, result publishing)
  terms.tsx, privacy.tsx
components/            # Shared React components (app-wide)
  PredictionForm/      # Drag-and-drop top-5 driver picker (rows, pool, draft hook)
  RaceScoreCard/       # Per-session picks + results card (composed)
  RaceCard.tsx         # Race display card with countdown
  DriverBadge.tsx      # Team-colored driver display
  H2HMatchupGrid.tsx, H2HPredictionForm.tsx  # Head-to-head UI
  Header.tsx           # Nav bar with mobile menu (dark-only theme)
  admin/, error/, Button/, UpcomingPredictionBanner/   # Grouped components
integrations/          # Provider wrappers (Clerk, Convex, TanStack Query)
hooks/                 # App-wide custom hooks
lib/
  date.ts              # Date formatting utilities
  sessions.ts          # Session types, labels, weekend ordering
  raceSessions.ts      # Per-session lock/start time helpers
  share.ts             # X (Twitter) share-text builders
  og/                  # OG share-card encoding + image templates (Satori→resvg PNG)
  analytics.ts, site.ts, teamColors.ts, ...
router.tsx             # TanStack Router config with Sentry
start.ts               # Server entry with Clerk middleware
routeTree.gen.ts       # Auto-generated (do not edit)

server/                # Nitro server routes & helpers (outside src/)
  routes/og/share.get.ts          # Per-user OG image rendering
  routes/x.get.ts                 # X share-intent redirect
  routes/sitemap.xml.ts
  routes/api/paddle/*             # Paddle webhook (dormant; no checkout)
  routes/api/v1/news/*            # Keyed news API (docs/news-api.md)
  routes/api/clerk/webhook.post.ts
  lib/                            # paddle, clerk, sentry, auth helpers
```

**Route co-location convention**: TanStack treats a leading `-` as "not a
route". Page-private components and hooks live in `-components/` and `-hooks/`
folders next to the route that owns them (see `races/$raceSlug/`). Promote to
top-level `components/` / `hooks/` only when shared across routes.

### `apps/mobile/src/`

```
navigation/            # React Navigation stacks / tabs
screens/               # Top-level screens
components/            # RN components
providers/             # Clerk, Convex, theme providers
integrations/          # Third-party integrations
data/                  # Convex hook wrappers / local data
hooks/                 # (if present) custom hooks
lib/                   # Utilities
theme/                 # Theme tokens / styling
types.ts
```

Mobile entry: `apps/mobile/App.tsx`, `apps/mobile/index.js`, `apps/mobile/app.json`.

### `apps/backend/convex/`

```
schema.ts              # Database schema (see Database Tables below)
lib/
  auth.ts              # getViewer, requireViewer, requireAdmin helpers
  scoring.ts           # scoreTopFive() scoring algorithm
predictions.ts         # Top 5 prediction queries/mutations
results.ts             # Result publishing + auto-scoring (Top 5 + H2H)
races.ts               # Race queries/mutations
drivers.ts             # Driver roster queries
leaderboards.ts        # Season + weekend leaderboards with pagination
h2h.ts                 # Head-to-head matchups, predictions, scoring
leagues.ts             # Private leagues + membership
follows.ts             # Follower / following graph
feed.ts                # Activity feed events
notifications.ts       # Notification scheduling/batching (nudges, milestones)
push.ts, pushNotifications.ts  # Expo + web push delivery / tokens
inAppNotifications.ts  # In-app notification bell feed
billing.ts             # Season pass entitlement (Paddle; dormant, nothing sold)
announcements.ts       # Site-wide admin announcement banner
newsApi.ts             # Keyed news API: read model over raceNews + globalNews, keys, waiting list
newsApiServe.ts        # News API's only public entry: one metered action per endpoint
newsApiAccount.ts      # Self-serve free news API keys: myKeys, createMyKey, revokeMyKey
newsApiTranslations.ts # News API translations: Claude-translated headline + body per language
newsApiWebhooks.ts     # News API webhooks: signed change-feed delivery per endpoint
support.ts             # Support request intake
storeProducts.ts, storeSales.ts  # F1 Store affiliate products + sales (docs/f1-store.md)
accessories.ts         # Helmet accessories: what scores earn, and wearing one
users.ts               # User profile management + deletion
seed.ts                # 2026 season seeding + test data generators
testing.ts, testingScenarios.ts   # Dev/test utilities + scenario catalog
emails/                # React Email templates
_generated/            # Auto-generated types (do not edit)
```

Many modules have co-located `*.test.ts` files (convex-test based).

## Domain Model

### Session Types

- `quali` — Qualifying (every weekend)
- `sprint_quali` — Sprint Qualifying (sprint weekends only)
- `sprint` — Sprint Race (sprint weekends only)
- `race` — Main Race (every weekend)

**Weekend order**: Sprint weekends: sprint_quali → sprint → quali → race. Regular: quali → race.

### Scoring (`apps/backend/convex/lib/scoring.ts`)

Users pick exactly 5 drivers per session. Scoring is **order-sensitive** — a pick's
points depend on its predicted position (slot 1–5) vs the driver's actual finishing
position. Points per pick, evaluated in order:

- **5 pts** — Exact position match
- **3 pts** — Off by exactly 1 position (this wins even when the driver finishes
  just outside the top 5, e.g. predicted P5, finished P6)
- **1 pt** — Driver finished in actual top 5, off by 2+
- **0 pts** — Otherwise (driver not in top 5 and not off-by-one)

Max 25 pts/session. Season leaderboard = sum of all session scores. Scoring is
identical across every session type (quali / sprint_quali / sprint / race) — there
is one `scoreTopFive()` and no per-session branching in the point math.

### Key Business Rules

- Users predict the **next upcoming race only**
- Each session locks independently at its start time
- Cascade mode: one submission applies to all sessions of a weekend
- Specific mode: edit picks for individual sessions
- Admin publishes results per session → auto-calculates all user scores
- Race status: `upcoming` → `locked` → `finished`
- **H2H**: per-session teammate matchups; pick a winner from each pair, 1 pt per
  correct pick. Fully implemented (predictions, scoring, leaderboard, race UI).
- **Lineups are round-scoped**: who drives for whom is a per-round fact, held in
  `driverTeamStints`, and `h2hMatchups` carry `fromRound`/`toRound` to match. A
  mid-season change closes the old records and opens new ones, so past races
  keep the grid, team colours, duels and constructor points they actually had.
  `drivers.team` is the driver's _current_ team, for display only: never use it
  to attribute a past result. Declare changes in `TEAMMATE_PAIRINGS_2026`
  (`packages/shared/src/teams.ts`), then run `convex run seed:applyLineup`.
  Follow it with `seed:migrateOrphanedH2HPicks` (dry-run first): picks already
  made on a retired pairing move to the pairing that replaced it, because a
  duel pick backs a **seat**, not a driver. Never leave players mid-way: a
  stale row makes an incomplete weekend read as complete and disables Save.
- **Leagues**: private leagues with a shareable slug; members get a league-scoped
  leaderboard and feed.
- **Family players**: nickname-only players an account holder picks for
  (children, or someone who doesn't use apps). They are `users` rows with
  `managedBy` set: no login, email or username, kept off every public board,
  feed and notification, visible only in private leagues. Any new public list
  or notification path over users must skip them. `docs/family-players.md`.
- **Season pass**: shelved on 2026-12-06. The per-season entitlement
  (`userSeasonPasses`, `resolvePlan`) and the Paddle webhook remain as dormant
  infrastructure, but nothing is sold and `/pricing`, `/pay` and
  `/refund-policy` redirect away. Every player is on the free league limits.
- **Feed**: activity events (score published, session locked, joined league,
  streak milestone, race news, lineup changes). There is no reactions feature:
  no table, mutation or UI exists for reacting to an event.

### Database Tables (Convex)

The main groups, not the full list (there are over 40 tables). For that, run
`scripts/gpp.mjs schema` (every table and its indexes) or `scripts/gpp.mjs
schema <table>` (one table's fields) instead of reading `schema.ts`.

- **Core game**: `users`, `drivers`, `races`, `predictions`, `results`, `scores`,
  `seasonStandings`, `driverTeamStints`
- **Head-to-head**: `h2hMatchups`, `h2hPredictions`, `h2hResults`, `h2hScores`,
  `h2hSeasonStandings`
- **Social**: `follows`, `feedEvents`, `leagues`, `leagueMembers`
- **Notifications**: `inAppNotifications`, `pushSubscriptions`, `expoPushTokens`
- **Billing / ops**: `userSeasonPasses`, `processedPaddleWebhookEvents`,
  `announcements`, `supportRequests`
- **News**: `raceNews`, `globalNews`, plus the `news*` research pipeline
- **News API**: `newsApiKeys`, `newsApiUsage`, `newsApiWebhooks`,
  `newsApiTranslations`, `newsApiWaitlist` (`docs/news-api.md`)
- **Live and practice results**: `liveClassifications`, `liveSnapshots`,
  `practiceResults`, `openF1ResultPolls`, `practiceResultPolls`

## Data Fetching

No REST API routes. All data flows through Convex:

```tsx
// In route loaders (SSR, web)
const race = await convex.query(api.races.getNextRace);

// In components (real-time, web + mobile)
const predictions = useQuery(api.predictions.myWeekendPredictions, { raceId });
const result = useMutation(api.predictions.submitPrediction);
```

## Code Conventions

- **Named exports only** — default exports banned (lint rule), except route files and config
- **Linter**: oxlint (`.oxlintrc.json`), **Formatter**: oxfmt — use `pnpm lint:fix` / `pnpm format` rather than reordering by hand
- **Path alias** — `@/*` maps to `./src/*` within each app
- Sentry instrumentation (web): wrap server functions with `Sentry.startSpan`
- Convex validators: use `v` from `convex/values`

## Storybook

- Component stories in `*.stories.tsx` files alongside web components

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read the relevant guide at https://docs.convex.dev.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->
