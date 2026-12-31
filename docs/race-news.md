# Race News

Research and publish the stories that help fans follow a race weekend. Cover
both sporting developments and noteworthy event news.

A grid penalty belongs in the activity feed and the write-up. A special livery,
tribute or local celebration can also deserve coverage in the write-up, even
when it has no effect on predictions. Do not discard a useful story because it
does not change a pick.

## Why the mutation is the product

Direct authoring remains available through `npx convex run`, which is useful
for a sourced, already-reviewed item. For discovered stories, the admin area
now configures approved sources and reviews private proposals before a human
edits, rejects, merges or publishes them. Weekend proposals can also be sent
to a private write-up handoff queue. Operators can still list and retract
published items when a correction is needed; the review queue does not replace
the CLI's direct publishing path.

That inverts the usual priority. The function signature, its docstring and its
return value are the interface a person actually touches, and they are designed
to be read by something that will re-run them.

## Editorial rule

**Research the event, not just the picks.**

Every sourced story a fan would want goes through `raceNews`, in one of two
categories:

- `pick_related` (the default) has a real effect on a session and names it in
  a non-empty `affectsSessions`.
- `general` changes no session: an upgrade still being evaluated, a contract,
  the forecast, a livery. It passes `"category": "general"` and an empty
  `affectsSessions`, and publishing rejects one that names sessions.

Both appear in the feed and the write-up unless `feedSelected` or
`writeUpSelected` is set to false. Never invent a qualifying or race impact to
make a story pick-related.

Before finishing a weekend research task, check both sporting and event news
and account for both in the update. For example, Williams unveiling its 1981
colours for Madrid belongs beside the Jarama history; it should not disappear
from the task because the livery does not affect lap time.

It pays for itself downstream: `['race']` on a grid penalty is what lets the
weekend card flag the item on the Race tab and leave Qualifying alone, which is
[the results policy](https://grandprixpicks.com/results-policy) expressed as UI.

## Data

`raceNews`, keyed by `(raceId, key)`.

| field                     | why                                                              |
| ------------------------- | ---------------------------------------------------------------- |
| `raceId`                  | Scopes the item to a weekend, so it retires when the race does   |
| `key`                     | Stable slug, e.g. `antonelli-grid-penalty`. The idempotency key  |
| `headline`, `body`        | One line and one or two sentences on what it means for picks     |
| `affectsSessions`         | Non-empty for `pick_related`, empty for `general`. The UI hook   |
| `driverCodes`             | Optional. Colours the card when every named driver shares a team |
| `team`                    | Optional. Colours the card for a one-team story; wins over codes |
| `topic`                   | What the story is about. Set on every new story. See below       |
| `sourceName`, `sourceUrl` | Attribution, same standard as the write-up pages                 |
| `sourcePublishedAt`       | Optional. When the source published it, shown on the write-up    |
| `startingGrid`            | Optional. The full sourced grid, on the item that announces it   |
| `active`                  | Retraction without deletion, so a mistake leaves a trail         |

### What `driverCodes` and `team` actually do

They set the card's team colour, through one shared rule
(`newsTeam` in `packages/shared/src/newsTeam.ts`), on every surface
(`WeekendNewsSection` on the write-up, `RaceNewsItem` in the feed, the landing
hero). `team` wins when set; otherwise the card takes the team every named
driver drives for; drivers from two teams, or none, leave it neutral. Codes do
not draw driver badges: those were deliberately removed, and the colour is
what replaced them, so a run of news reads as a Ferrari story then a Williams
one rather than as grey blocks.

A one-team story that names no driver on the grid needs `team`, or it stays
grey. Herta is not in `drivers`, so a story about him and Cadillac carries
`"team": "Cadillac"`.

Two things that look like bugs and are not:

- **A driver who is not in the car this round still resolves.** The lookup hits
  the `drivers` table directly, so an injured or replaced driver keeps their
  code. `drivers:listDrivers` is the one that filters to the round's grid, and
  it is a different question: who can be picked. Hadjar was badgeable on the
  card announcing he was out.
- **`drivers.team` is the driver's current team**, so the colour follows the
  seat they hold now, not the one they held when the news broke.

### `topic`

One of `NEWS_TOPICS` in `packages/shared/src/newsTopics.ts`: `penalty`,
`grid`, `technical`, `driver`, `team`, `weather`, `calendar`, `regulation`,
`other`. It is what the news API serves as `topic` and filters on
(`docs/news-api.md`); no page of ours shows it yet. Both publish mutations
take it, a correction that leaves it out keeps the one the story has, and a
value off the list is refused (`raceNews:publish` throws, `globalNews:publish`
reports `valid: false`). `news publish` checks it before calling Convex and
prints `NO TOPIC` when a story would be left without one. Stories published
before the field existed are given one with `newsApi:backfillTopics`.

`key` is the load-bearing field. Agents retry, and the same weekend gets
prompted about more than once, so publishing is an upsert rather than an insert.
Without it, three runs put three Antonelli items in the feed.

Race-independent stories published through `globalNews:publish` can set an
optional `team` to colour their feed card when no driver belongs to the story,
and take `topic` the same way race stories do.
Use the canonical team name from `packages/shared/src/tokens.ts`; leave it
unset for stories about the calendar or Formula 1 as a whole. Corrections keep
the existing team when `team` is omitted. Pass `"dryRun": true` to rehearse one: the
call checks the payload and returns without a write.

## Commands

Day to day, use `scripts/gpp.mjs news list|show|publish|retract|move` (see
`docs/gpp-cli.md`): it prints one line per item, reads the item from a file,
and dry-runs unless given `--apply`. These are the functions underneath it.
`gpp run` checks the args against the live function spec, and a mutation on
prod only prints what it would do until given `--apply` (even one that takes
its own `"dryRun": true`).

```bash
# 1. what is already published for this weekend
scripts/gpp.mjs run --prod raceNews:list '{"raceSlug":"italy-2026"}'

# inspect the operator audit trail, including retracted items
# (takes raceId instead of raceSlug too)
scripts/gpp.mjs run --prod raceNews:listForOperators '{"raceSlug":"italy-2026"}'

# 2. rehearse: write the item to a JSON file and let the CLI send it. The CLI
#    checks the required fields first, so a story with no race is refused with
#    a message instead of a validator error that lands in Sentry.
scripts/gpp.mjs news publish item.json --prod
# the item (same shape for `scripts/gpp.mjs run --prod raceNews:publish`):
'{
  "raceSlug": "italy-2026",
  "key": "antonelli-grid-penalty",
  "headline": "Antonelli takes a grid penalty at Monza",
  "body": "Mercedes has confirmed a full power unit change after the Barcelona and Silverstone failures. Ten places minimum, reported as a back-of-grid start.",
  "affectsSessions": ["race"],
  "topic": "penalty",
  "sourceName": "Formula 1",
  "sourceUrl": "https://www.formula1.com/en/latest/article/...",
  "sourcePublishedAt": "2026-09-03T09:00:00Z",
  "dryRun": true
}'

# 3. publish (same call with --apply)

# 4. corrections and retraction
scripts/gpp.mjs run --prod raceNews:retract '{"raceSlug":"italy-2026","key":"antonelli-grid-penalty"}'

# 5. filed under the wrong race: move in place (no second Discord post)
scripts/gpp.mjs run --prod raceNews:move '{"fromRaceSlug":"bahrain-2026","toRaceSlug":"azerbaijan-2026","keys":["piastri-baku-lockup"],"dryRun":true}'
```

`raceSlug` is the race a story is about, not the next race on the calendar.
Post-race stories belong to the race that just finished. A Baku story filed
under Bahrain sat on the Bahrain write-up with a Bahrain label in the feed.

`list` is the step that prevents duplicates. The `key` makes a repeat safe; `list`
is what stops the agent needing to guess whether it already ran.

## Writing a body

**Report the news; do not instruct the reader.** These bodies have two
surfaces, and the second one is public: the write-up page renders them under
"Weekend news" for anyone arriving from a search, who has no picks
in front of them. So a body opens on what happened, and any line about how to
read the session comes last and only when it changes something. "Treat Russell
as unpenalised at Monza" and "Use FP2 for your first comparison" were both cut
for this. The section carries the scoring-policy note when a story is a grid
penalty (`ScoringPolicyNote`), so an instruction in the prose is the weakest sentence
on the card as well as the one that dates fastest.

The race page shows the newest six stories and puts the rest behind one "N
more" button (`WeekendNewsSection`), and each run of news in the feed folds too
(`NewsGroup`). A story is a row with a picture of who it is about (`NewsArt`,
from `newsSubject` in shared), headline, source and date; a tap opens it. Every
body is in the server HTML, and a `#news-…` link opens its story. The starting
grid is drawn above the news (`WeekendStartingGrid`) and never folds, and a
story a grid row links to stays among the first. When a card says what a
hand-written section of the write-up already says, keep it off the write-up
with `writeUpSelected: false`.

Three more rules, the first two earned the hard way on the Antonelli item.

**Be specific about numbers that came from the source.** "Takes a grid penalty"
is half a story; "at least 10 places, and further if they fit more new parts" is
the fact a player needs to act on.

**Never invent a position.** The first version of that item explained the
mechanic with "if he qualifies P4 he is classified P4, and starts P14". As an
illustration it is clear, and as something skimmed in a feed it is a tip: it
steers people to put Antonelli P4. Describe what a penalty does to a score in
general terms instead, and let the card's "How these are scored" link to
[the results policy](https://grandprixpicks.com/results-policy) carry the detail.

**One source per card.** A record holds one `sourceUrl`, so a fact that link
does not support does not belong in that body. Antonelli's Monza tow arrived
from formula1.com the morning after his penalty had been published against a
Motorsport.com report, and it became `mercedes-monza-qualifying-tow` rather than
a fourth sentence: its own source, and `["quali"]` where the penalty is
`["quali","race"]`.

## The starting grid

Saturday's grid rides on the news item that announces it, as
`[{position, code, note?}]`, rather than getting a table of its own. It is news
in the strict sense this page uses: it changes a race pick, it has a source, it
is corrected in place when the stewards move somebody, and a wrong one has to
come off the feed before lights out. Every one of those behaviours already
exists on a `raceNews` record, and a second table would have been a second copy
of all of them.

It stores codes and positions only, the same split `driverCodes` makes: who
drives for whom is round-scoped, so a stored team would be a second copy of a
moving fact. The write-up resolves it live and the feed event freezes the
resolved rows, exactly as `newsDrivers` does.

`publish` refuses a grid with a gap, a repeated position, the same driver twice
or a code the roster does not know, and reports `gridPositions` on a dry run.
That is the whole point of the validation: a grid one row short renders as a
perfectly tidy table, and the row that is missing is somebody's pick.

If the FIA has yet to publish its provisional grid document, a full grid may be
published from the qualifying classification and documented penalties only when
an official Formula 1 report confirms the resulting order. Label the headline
and write-up snippet **provisional**. Check the FIA grid and subsequent steward
decisions before the race, then correct the same news key in place if needed.

Both surfaces show every place, never behind a disclosure: the write-up because
it is a public page, the grid is what the reader searched for, and a crawler
does not press buttons (on a phone the drawing scrolls sideways); the feed because the grid is the one card a reader
scrolls back to. The feed's table is the compact one, two columns of codes with
no names (`StartingGridTable` with `compact`), so twenty-two rows do not push
the sessions either side of it off the screen.

## Why a driver starts where they do

A grid row's `note` says _what_ ("3-place penalty", "Pit lane"). The story
behind it is usually already published as its own item, so `newsKey` on the
entry points at it and the race page lists the note under the grid as a link to that
story.

```json
{
  "position": 6,
  "code": "PIA",
  "note": "3-place penalty",
  "newsKey": "piastri-monza-grid-penalty"
}
```

**State it; never match on the driver.** Antonelli had three Monza items, and
the first one found by code would have captioned his grid slot with the tow he
was giving Russell. Publishing validates the key against the weekend's active
items and refuses an unknown one, a retracted one, or the grid pointing at
itself. The refusal is a `ConvexError` (`code: GRID_NEWS_KEY_MISSING`), since it
is an operator mistake rather than a fault, and names each row, whether its key
is unpublished or retracted, and the keys that are active. A dry run does not
refuse: it lists the same rows in `missingNewsKeys`.

**Only the key is stored.** The headline the reader sees is resolved from the
item at render, so correcting a penalty story corrects the grid caption with
it. Monza proved why that matters: the grid went out on Saturday evening and
Lawson's story changed on Sunday morning.

**A link needs a note**, because the note is what the reader clicks. That also
covers the case where a driver is exactly where qualifying left them and the
story is why qualifying went badly: give the row its reason too, e.g.
`{"code": "VER", "note": "Rear axle problem", "newsKey": "verstappen-rear-axle-monza"}`.

Set it on the rows that raise the question, not on every row. A driver who
qualified where they start prompts nothing, and a grid where every row is
underlined is a grid nobody reads.

## Two dates, two jobs

`publishedAt` is when we published. `sourcePublishedAt` is when the source did,
and it is the one a reader wants.

They are usually days apart, and within a batch `publishedAt` is worse than
approximate: five items published in one run land two seconds apart, in whatever
order the agent happened to call them. That is fine for what it does, which is
ordering, and useless as a date.

**The write-up page shows `sourcePublishedAt` and nothing else.** It is read
long after the weekend by somebody who arrived from a search, and "Antonelli
takes a penalty" means a different thing on Wednesday than it does an hour
before the race. It renders as a `<time datetime="...">` beside the source, in
UTC: the page is server-rendered into HTML a crawler reads and a cache hands to
everybody, so a viewer-local date would either mismatch on hydration or serve
one visitor's timezone to the next.

**The feed shows arrival time and keeps doing so.** Its stamp answers "what is
new since I last looked", which is when the card appeared, not when the fact
became true. Backdating a Thursday story found on Saturday would file it under
cards the reader has already scrolled past. This is the same reasoning that
freezes `createdAt` on an edit.

**Ordering never uses `sourcePublishedAt`**, on the write-up page or anywhere
else. Sorting one surface by a field that most older items do not have would
shuffle a weekend into an order that is neither chronology nor arrival.

**The feed orders by weekend, then arrival.** Every feed event carries
`feedSort` (`2026-15:1790442838858`), written by `insertFeedEvent` in
`apps/backend/convex/lib/feedSort.ts`, and the feed pages by it. A Baku story
published after the Sepang news started lands at the top of the Baku block,
below every Sepang card, rather than between two Sepang cards with a chequered
split (`WeekendSplit`) either side of it. The card still shows when it arrived.
`groupFeedEvents` (`packages/shared/src/feedGroups.ts`) ends a news run when the
race changes, so a late story never sits under the next weekend's flag. A story
about no race joins the weekend at the top of the feed when it arrives.

Set it from the source's own date line. Prefer an ISO 8601 string with an
explicit offset, for example `"2026-09-28T10:00:00+02:00"`. Milliseconds still
work. Publishing refuses a seconds-epoch value and names the corrected
millisecond figure, because untouched it dates a 2026 penalty to 1970 and
renders as an ordinary date. It also refuses a date more than a day in the
future, and allows anything inside that, since a source stamps its own timezone.
Both refusals include the value and its UTC reading. On a dry run the same
problem is returned as `validationProblem` instead of thrown. The dry run (and
a real publish) echo the stamp back as a full UTC ISO timestamp, for example
`sourcePublished: "2026-09-05T09:30:00.000Z"`, because a wrong but well-formed
timestamp is the one mistake validation cannot catch and nobody proof-reads
`1788680139597`.

Omit it when the source carries no date. Blank is honest; a guess is a date on a
public page that we made up.

## Feed behaviour

News is a `race_news` feed event: **authorless**, like `lineup_change`, which the
feed's scoping already treats as visible to everyone. It is the site talking
rather than a player, and it belongs to nobody's activity.

**Placement is inline and chronological.** An item published between sessions
lands between the result groups either side of it, which is where it is useful
and which gives a weekend's feed some variation instead of an unbroken run of
scores. Pinning it would buy prominence on Friday and look stale by Sunday.

**Corrections edit in place.** Republishing with the same key updates the
existing feed event rather than posting a second one, exactly as
`results_amended` converts a `score_published` when a stewards' decision moves
the classification. "Ten places minimum" becoming "confirmed back of grid" is an
edit, not news.

**A feed card also posts to Discord #news, once.** The moment a card is first
created — not on a correction — `discord.postNews` fires from a scheduled
action, gated on `DISCORD_NEWS_WEBHOOK_URL` (unset in dev). See
`docs/discord-server-setup.md`.

**A published story is in the news API at once.** `GET /api/v1/news` reads
`raceNews` and `globalNews` directly, so there is nothing extra to publish. A
correction updates the same id and a retraction shows in its change feed. It
ignores `feedVisibleAt`, as the write-up does. See `docs/news-api.md`.

**A later round's news can wait its turn.** `feedVisibleAt` (ms epoch) holds the
feed card until a moment you choose, while the write-up page shows the item the
instant it is published. That split is the whole feature: a Madrid story is
worth indexing the day it breaks, and worth nothing to somebody whose picks are
for Monza, so publishing it a week early should not push it above the weekend
they are playing. Omit the field for news about the current weekend and nothing
changes.

The release is a scheduled job per item, cancelled and re-booked when you
republish, and cancelled by `retract`. It re-reads the record when it fires, so
a story corrected twice during its embargo goes out as it finally reads, and it
does nothing for an item that was retracted or has already appeared. An embargo
on an item that is _already_ in the feed is ignored rather than obeyed: taking
something back is what `retract` is for, and a correction must never silently
pull a card. A missed release is recoverable by hand:

```bash
scripts/gpp.mjs run --prod raceNews:releaseToFeed '{"raceId":"jd7...","key":"..."}'
```

## Deliberately not doing

**X coverage is selected after a sweep.** Choose one to three useful posts,
normally 25 minutes apart, and check pending news posts for corrections.
`scripts/gpp.mjs news social` uses Buffer and previews before scheduling.
See [X posts after a news sweep](news-social.md). This is an operator step,
separate from the publication mutation.

**Publishing does not send notifications.** Selected stories can receive an
editorially approved push through `newsNotifications:select`, separately from
publication. News push is opt-in, limited to one story per user per 24 hours,
and respects quiet hours. Preview before selecting, reuse a story key across
related articles, and exclude result spoilers. See [Notifications](notifications.md)
for the commands and delivery policy. News emails remain disabled.

**No cap per weekend.** A busy weekend with several real items is a better feed
than a quiet one, and the editorial rule is the limit that counts.

**No automated ingestion.** No news API filters for "changes an F1 prediction",
so an automated feed would be noise with a source link. The judgement is the
feature.

## Later

**Driver codes are stated, never parsed.** The Antonelli item names Russell in
its body while being a story about Antonelli, so scanning the prose would badge
the wrong driver confidently. They are validated against the roster at publish,
because the alternative is a card that renders one badge short weeks later and
still looks fine. The write-up resolves them live; the feed event stores the
resolved snapshot, frozen, the way `seatMoves` does, because a news item belongs
to one weekend and the seat as it was then is the right one to show against it.

1. **Write-up pages read the same records.** The hand-written "Two things to know
   before FP1" section duplicates facts that will already be in `raceNews`. One
   record, both surfaces.
2. **Session-scoped flag on the weekend card**, using `affectsSessions`.
3. **Opt-in in-app notifications**, if the feed proves it earns attention.
