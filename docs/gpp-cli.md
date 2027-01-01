# gpp CLI

`scripts/gpp.mjs` (also `pnpm gpp`) is an operator CLI written for agents
first. Every command prints the fewest lines that answer its question, and
`--json` prints the full return value when the short form is not enough.

It exists because agent sessions were paying for whole documents to answer
one-line questions. A scan of 152 sessions (30 Aug to 29 Sep 2026) found
`raceNews:list --prod` was the single most-called Convex function (135 calls,
39 sessions, 318k characters of output), and that prod state checks were
spread across half a dozen `races:*`, `results:*` and `convex data` calls.

## Commands

```bash
scripts/gpp.mjs race [slug] [--prod]            # weekend at a glance
scripts/gpp.mjs news list [slug|global] [--prod] [--days N]  # one line per item
scripts/gpp.mjs news show <slug|global> <key> [--prod]       # one item in full
scripts/gpp.mjs news scan [slug] [--prod] [--days N] [--all]
scripts/gpp.mjs news social <selection.json>|check [--prod] [--apply]
scripts/gpp.mjs news publish <file> [--prod] [--apply]
scripts/gpp.mjs news retract <slug> <key> [--prod] [--apply]
scripts/gpp.mjs news move <from> <to> <key>... [--prod] [--apply]
scripts/gpp.mjs social stats [--days N]
scripts/gpp.mjs page <url|/path> [--prod] [--grep re] [--full]
scripts/gpp.mjs run <module:fn> [json] [--prod] [--apply]
scripts/gpp.mjs schema [table...] [--full]
scripts/gpp.mjs usage [--days N] [--skill name] [--session id,...]
```

- **Writes rehearse by default.** `publish` and `move` dry-run, and `retract`
  shows the item, until given `--apply`. The safe call is the short one.
- **`news publish` refuses a repeat.** A new key that cites the same source
  article as a live story about the same people or teams is refused before
  the first write, naming the key to update instead. A similar headline from
  another outlet within a week prints `POSSIBLE DUPLICATE`: update that key or
  skip the story unless it is a new development. A story that really is new
  says so with `"notDuplicateOf": ["<key>"]`. See `scripts/news-duplicates.mjs`.
- **`news social`** previews one or two editorially selected X posts from a
  published news batch, checks the live story revisions and Buffer queue, and
  spaces posts 20–30 minutes apart (25 by default). Post text carries no URL:
  the story's card is attached as the image and `link` goes in a reply, or
  `quote` (an X post URL) makes it a quote post of the source instead. Two
  routine posts a channel day, counting the app's own results posts; a third is
  skipped unless confirmed grid penalties carry a reviewed `dailyCapException`
  reason. `--apply` schedules them
  and cancels superseded or expired queued news owned by this workflow.
  `news social check` checks the existing news queue without selecting posts.
  A durable ledger reconciles interrupted creates and prevents repeated
  revisions. See `docs/news-social.md` for selection files and corrections.
- **`social stats`** reads the X channel's sent posts for the window from
  Buffer and prints impressions, likes, reposts, replies and clicks by post
  kind, plus the three best posts. It asks the Buffer CLI for named fields
  only: a bare `metadata` expands to every network's fields and fails once
  Buffer removes one. See `docs/news-social.md`.
- **`race`** with no slug shows the weekend players are on: the locked race
  inside its 72-hour grace window, otherwise the next upcoming one (the same
  rule as `races.getQuickPickRace`). Per session: lock time, Top 5 and H2H
  picker counts, and result status (scoring, amendments, next recheck, last
  recheck error).
- **Off-season.** No weekend is open from 72 hours after the last race until
  the next season opens for weekend picks. `race` then prints
  `off-season`, the last race, the next one and when weekend picks open, and
  exits 0. `news list` with no slug then lists global news, and `news scan`
  with no slug reads around the race ahead and the one behind: a seven-day
  window, both races' filed news and global news checked for repeats, and a
  reminder to file as `"global": true`. In season, both default to the race
  `race` shows. The logic is `scripts/off-season.mjs`.
- **`news publish`** reads a JSON file holding one item or an array. An array
  runs one item at a time in file order, so stories publish before the grid
  that links to them. `sourcePublishedAt` and `feedVisibleAt` take an ISO 8601
  timestamp with an explicit offset (or epoch ms); the dry run echoes
  `sourcePublished` as a full UTC ISO string and reports validation problems in
  the preview. An item with `"global": true` (a story about no race) goes to
  `globalNews:publish` instead, and is refused locally if it carries a
  race-only field. `topic` is checked against `NEWS_TOPICS`
  (`packages/shared/src/newsTopics.ts`, which the CLI imports directly) before
  any call, each result line shows the story's topic, and a story that would
  have none gets a `NO TOPIC` line. A story that would render without a team
  colour (no `team`, stored or given, and no `driverCodes`) but whose text
  names exactly one team, or a roster driver of one team, gets a
  `NO TEAM: it names ... Add "team": "..."` line (`scripts/news-team.mjs`).
  The global result line shows the team a real run would store. Editorial rules live in the
  `publish-race-news` skill.
- **`news list`** shows each item's topic first among its tags (`no topic`
  when it has none); `news show` prints the whole row, `topic` included. The slug
  `global` reads the stories about no race: `news list global` covers the last
  30 days unless given `--days`, and `news show global <key>` is the read-back
  after publishing one.
- **`news scan`** fetches eight F1 RSS feeds (list in `NEWS_FEEDS`) and prints
  the unfiled stories, two lines each: score, date, outlets, headline, tags,
  then the URL. The window starts a day before the race's newest item, and
  never goes back more than a week. Dropped: stories older than that,
  URLs already used as a `sourceUrl` (race or global news), listings and media
  (`NEWS_NOISE`), and clusters with a headline that overlaps a filed item.
  A matching cluster that first broke more than 12 hours after that item's
  source is kept and tagged `newer than <key>`: it is usually a development
  (a possible penalty confirmed), which is a republish under that key. The
  header line counts each group, so a quiet result can be told apart from a
  broken feed. Stories that name the previous round's venue and not this
  one's print in a separate "last round" section, and are checked against
  that round's filed news too: early in race week they are most of the feeds,
  and they belong under the previous slug. It exists to replace web-search sweeps. In September a pure
  news check averaged 27 turns and 9 searches, and search results were a
  third of its tool output, paid again on every later turn.
- **`page`** fetches the server-rendered HTML and prints the head (title,
  description, canonical, robots, and an article's `published` date) and the
  headings and text of `<main>`, one
  block per line. It answers "is the text there" without a screenshot, and
  shows exactly what a crawler or a signed-out visitor gets. It cannot judge
  layout: use a browser for that. `/path` means `http://localhost:3000` (the
  name Vite always answers, given its `--host ::`), and `--prod` means
  grandprixpicks.com. A full URL is fetched with a browser user agent,
  because Motorsport.com and Autosport return a 403 to anything else; our own
  pages, given as a `/path`, keep the plain `gpp-cli` one.
- **`schema`** reads `apps/backend/convex/schema.ts` locally. With no table it
  prints every table and its index names, one line each; with tables, just
  their definitions, without comment lines unless given `--full`. `schema.ts`
  is over 1,200 lines and was read 94 times in the September scan, usually for
  one table.
- **`usage`** reads this repo's Claude Code transcripts and ranks tool calls by
  how much output they returned, with per-session turns and model tokens.
  `--skill publish-race-news` limits it to sessions that ran that skill, and
  `--session` to transcript ids by prefix. Re-run it to see whether a change to the
  tooling moved anything. Screenshots are counted but not sized.

## How it talks to Convex

It runs `apps/backend/node_modules/.bin/convex run` from `apps/backend`, so
dev and prod credentials work as they do for `npx convex run`. The compact
views are internal queries in `apps/backend/convex/ops.ts`; writes call the
existing `raceNews:*` mutations unchanged.

`ops:*` reaches prod with the next push to `main`. Until then the CLI says so,
and `scripts/gpp.mjs run --prod raceNews:*` still reaches the functions directly.

## `run`: any function, args checked first

`run <module:function> [json]` calls any Convex function, but first checks the
args against the deployment's live function spec (`convex function-spec`,
cached 10 minutes in the temp dir and refetched once if a check fails, in case
a deploy added the argument). An extra field, a missing one or a wrong type
fails locally with what the function does take:

```
gpp: globalNews:listForOperators would reject these args:
  args: extra field `limit` is not in the validator
globalNews:listForOperators takes {}
```

Queries run straight away. A mutation or action on `--prod` prints what it
would run until given `--apply`, even one whose own args carry `"dryRun": true`.
If the spec cannot be read, `run` refuses rather than sending an unchecked call.

It exists because Convex reports every prod `ArgumentValidationError` to
Sentry, and most of the six such issues from 6 to 21 Nov 2026 were agents
guessing args in a raw `npx convex run --prod`. A PreToolUse hook
(`.claude/hooks/block-raw-convex-run.mjs`, registered in `.claude/settings.json`)
now blocks those calls and points here. Dev calls pass; they do not reach
Sentry. Through the network-secret proxy, `run` reads the spec from the
proxy's `/api/query` instead, since `convex function-spec` takes no `--url`.

## Adding a command

Add one when `usage` shows the same question costing real output across
several sessions, not before. Keep the default output to what answers the
question, put the shape in an `ops.ts` internal query rather than trimming a
big result in the CLI, and make any write rehearse unless given `--apply`.
