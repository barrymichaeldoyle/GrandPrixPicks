# Race weekend page (2027 onwards)

From the 2027 season every Grand Prix has **one page**: `/races/<slug>`, e.g.
`/races/australia-2027`. It is the game (picks, duels, scores) and the reading
surface (schedule, weather, news, the track, results) in one place, and it
changes by itself as the weekend moves on. Nobody should need a second page to
follow a race weekend.

This replaces the 2026 arrangement of two pages per race: the game at
`/races/<slug>-2026` (noindex, canonical to the write-up) and a hand-built
write-up route per race (`/f1-2026-*-grand-prix-predictions`). Those were two
URLs for one weekend, a route file and a registry entry per race, and a
schedule that defaulted to track time. Both are gone (below).

Status: agreed 2026-12-06; first slice built the same day (see "Build
order"). Sections marked _(to build)_ name components that do not exist yet;
rename them here when they land.

The gate is `hasWeekendPage` / `slugHasWeekendPage` in
`packages/shared/src/weekendPage.ts` (season 2027 on, re-exported from
`raceContent`), shared by web and mobile. Web-only helpers (aliases, the
status line) are in `apps/web/src/lib/raceWeekendPage.ts`; the sitemap's
indexability and `lastmod` are in `apps/web/src/lib/raceWeekendIndexing.ts`.

On the web the writing and the map are not bundled. The route's loader asks
`apps/web/src/lib/circuitContent.ts` for this race's circuit piece, notes,
map, corner legend and (where there is no piece) the older circuit guide, and
a server function answers with that one circuit. Imported directly, all 24
circuits rode in every visitor's first download, because the route's `head`
reads the piece to decide `noindex`.

**Dependency:** a page exists only once its race is seeded, and seeding waits
on F1 publishing session times (`docs/season-rollover.md`). If the times are
not out by mid-January, the pages cannot be indexed four to six weeks ahead;
decide then whether to seed with provisional times.

## URLs

- **Canonical:** `/races/<slug>-<year>`, the race's own slug. It is the only
  URL in the sitemap, the only one internal links use, and the one every
  notification, feed row, race card and score card already points at.
- **Aliases:** `/races/<alias>` for the country, the city and the circuit
  (`/races/australia`, `/races/melbourne`, `/races/albert-park`) **301** to the
  current edition: the next race at that venue if one is on the calendar,
  otherwise the most recent. Aliases are derived from `circuits.ts`
  (`slug`, `locality`) and the race slug, not hand-kept, so a new venue gets
  them for free. They are never in the sitemap and never linked internally.
  Their value is for people typing or pasting a URL and for any outside link
  that uses one; they add no search ranking of their own.
  Built: `resolveRaceAlias`, used by the `/races/$raceSlug` loader on a miss.
- `/circuits/<slug>` already 301s to a write-up or `/races`; point it at the
  current edition when the 2026 write-ups retire _(to do)_.

The year stays in the canonical because that is how the race is searched for
("australian grand prix 2027"); a page in season N redirects to season N+1
when that one publishes. Words in a URL are close to irrelevant to ranking; the title,
the H1 and internal links are what count, and `/races/...` already has all the
internal links.

## Page, top to bottom

One layout for every race and every phase (`RaceEventPageLayout`; the route's
`buildSections` fills it). Sections appear and disappear with the phase; they
never move. Phase comes from `getRaceWriteupPhase`
(`apps/web/src/lib/raceWriteupPhase.ts`): preview, evidence, race picks, picks
locked, finished, cancelled. The database status is authoritative for finished
and cancelled; a clock crossing the race start only means picks are locked.

1. **Header** (`RaceDetailHeader`). Race name, the host's flag beside the
   weekend's dates (track days, `lib/weekendDates.ts`), and one status line
   from `weekendStatusLine` in `apps/web/src/lib/raceWeekendPage.ts`:
   "Qualifying in 2d 4h", "Practice 2 is on", "Waiting for the official
   result", "Called off". A session counts as on for an hour after its start
   (two for the Grand Prix). While picks are open for a reader without any,
   the line is the next lock and the button is the way in
   (`WeekendPickEntry`, `SignedOutRacePreview`). Before the race the picture
   is the circuit (`CircuitDrawing`); once it has a result, the podium.

2. **Sessions** (`RaceWriteupWeekendSchedule` with `outcomes`, built by
   `weekendOutcomes` in the route). One row per session, practice included:
   - **upcoming:** day and time, plus the forecast once the session is inside
     the forecast window (`weatherNow`, `weatherPresentation`). The yellow row
     is the next session whose picks lock;
   - **live:** a "Live" tag and the top three of the live snapshot's running
     order (`liveScoring.getActiveSnapshot`, scored sessions only);
   - **done:** the top three, opening to the full classification, who did not
     finish, any amendment note and the highlights link
     (`SessionClassification`). The closed row keeps all of it in the HTML.

   A finished weekend leads with the Grand Prix. Every input is a live
   subscription. Session times default to the viewer's time zone, with track
   time one tap away (see "Time zones"). `LiveScoringBoard` follows while a
   scored session runs.

3. **Your weekend.** `WeekendPoints` (points and place), then the picks for
   one session at a time: the picks with their Edit until it is scored, the
   score card and duels after (`H2HResultsSection`). Beside it, **Everyone**
   (`WeekendBoard`). Signed out, the duel results stand alone.

4. **All picks** (`SessionConsensus`). A helmet per player stacked over each
   driver, in finishing order once there is one; past 20 players a helmet is a
   share of them. A visually hidden list carries every name and number. Only
   once that session has locked. Never before: product rule, outranks
   everything.

5. **Starting grid** (`WeekendStartingGrid`), drawn from the news item that
   carries it. See `docs/race-news.md`.

6. **News** (`WeekendNewsSection`), on the reading surface (`night-read`,
   which follows the device's light or dark setting) with everything below it.
   News stays after the race: it is the record of the weekend.

7. **The track** (`TrackStory`, web `components/race-weekend/` and mobile
   `components/races/`; until a circuit has a reviewed piece web falls back to
   the old `CircuitGuide`, mobile shows nothing). Two pieces of hand-written,
   sourced prose (see "Content"):
   - the **circuit piece**: what is specific and interesting about this place,
     kept short. There is no minimum length: a piece says what is worth
     saying about the place and stops;
   - optional **weekend notes**: what is different about this year's event
     (a format change, a tyre rule, last year's result, a resurfacing). Absent
     when there is nothing to say.

   On the web the map stays beside the text (above it on a phone) and marks
   the corners the paragraph being read names (`TrackPanel`,
   `lib/cornerMentions.ts`, from `raceContent/namedCorners.ts`). Enlarged, it
   numbers every corner with a legend. Geometry is
   `packages/shared/src/circuitLaps.ts`; the OpenStreetMap credit stays.

8. **Pre-season testing and the championship**, before the race only.
   `PreSeasonTesting` (web `components/race-weekend/`, mobile
   `components/races/`; sentences from
   `packages/shared/src/preSeasonTesting.ts`) is round 1 only: the fastest
   lap and the mileage, then every driver's best lap behind a disclosure,
   with no positions, because a testing order is not a classification. Data
   from OpenF1's "Pre-Season Testing" meetings, fetched hourly from January to
   March by `preSeasonTesting.pollPreSeasonTesting` into `preSeasonTestDays`.
   `RaceWriteupChampionshipContext` (`f1Standings.getF1Championship`) shows
   only in the last 21 days: outside that window it is the main text two pages
   share, which is the duplication the SEO policy measures.

9. **Next round** (`NextRaceCta`) once the weekend is scored. While picks are
   open the page closes on the pick button instead.

No FAQ section. The 2026 FAQs mostly restated the page, and FAQ rich results
are no longer shown for sites like this one.

## Content

Hand-written content is **data in `packages/shared`**, not React, so web and
mobile render the same words from one file:

```
packages/shared/src/raceContent/
  circuits/<circuit-slug>.ts   # circuit piece, keyed by circuit
  races/<year>/<race-slug>.ts  # weekend notes + facts, keyed by race
  markup.ts                    # parser for the restricted markup below
```

Each file exports `{ body, sources, reviewedAt }`. `body` is a template string
in a deliberately small markup: paragraphs, `## ` subheadings,
`[link text](https://...)`, and `*emphasis*`. Nothing else. The parser in
`markup.ts` turns it into tokens; a test fails the build on any syntax it does
not support (a stray `#`, a table, raw HTML), so a writer cannot introduce
something one app renders and the other does not. Web and mobile each have a
small token renderer (`RaceContent`). Registry and lookups:
`raceContent/index.ts` (`getCircuitPieceForRace`, `getRaceNotes`); a piece
with `reviewedAt: null` is a draft and never renders. `index.test.ts` checks
every registered piece parses and that every inline link is in its `sources`.

`sources` lists every URL the prose relies on; `check:writeup-links` checks
that each one resolves and that a label naming a publisher links to it. `reviewedAt` means every claim was
checked against the raw text of its source, exactly as defined under
"Verifying a claim" below.

The existing `circuitGuides.ts` is retired into the circuit pieces. Its
`predicting` field goes: pages report, they do not tell a player what to pick.

A race with no content file still gets a complete page: header, sessions,
picks, news, results. It just is not in the sitemap (below).

## Time zones

The schedule defaults to the viewer's time zone. The catch: signed-out HTML is
cached at Cloudflare's edge (`project_cf_cache_rules_shape` in memory), so the
server cannot render one visitor's time zone without serving it to the next.

Today `useSessionTimeView` (`apps/web/src/lib/sessionTimeView.ts`) does the
simple version: the server renders track time, and after hydration the browser
switches to the viewer's zone, remembering a "Track time" choice in
localStorage. That flashes track time for a frame. The pre-paint version below
is _(to build)_ only if the flash proves to matter:

- **Signed in:** the cache is bypassed, so the server renders the time zone
  from the player's settings (`users.timezone`), falling back as below.
- **Signed out:** the server renders track time into `<time datetime>`
  elements, and a small inline script placed straight after the schedule
  rewrites them to the browser's `Intl` time zone before first paint. The same
  pattern as the sign-in curtain's head script. The client's first render uses
  the browser zone too, with `suppressHydrationWarning` on those nodes.
- The toggle ("My time" / "Track time") persists in a cookie and the track zone
  is always named beside the times.

Crawlers see track time with an explicit zone, which is correct for structured
data (`SportsEvent` with ISO offsets).

## Search rules

1. **One canonical per race** as above. Aliases are 301s and never compete.
2. **A race page enters the sitemap when its circuit piece has a
   `reviewedAt`.** Before that it is `noindex`: a schedule and an empty
   results table is the thin templated page the site was rejected for.
3. **One edition per venue is live at a time.** When the 2028 page publishes,
   the 2027 page for that venue 301s to it (see "2026 pages"), so the circuit
   piece is never published twice.
4. **Titles follow the phase** (`racePageTitle`): "Australian Grand Prix 2027
   Predictions" until finished, "Australian Grand Prix 2027 Results" after. Metadata never promises what the phase does not show.
5. **`lastmod` moves only on real change** (`sitemap.xml.ts`): the later of
   the content files' `reviewedAt` (`weekendContentReviewedAt`) and the last
   session run. News is not counted: it would cost a query per race on every
   sitemap build. Never touch a date to look fresh.
6. **Measure before scaling:** run `check:duplication` once the first four
   pages are live (locally, then on prod), before the rest are published.
   Nothing crosses 50%; consecutive rounds should sit under 30%.
7. **Server-render everything indexable** (rule 7 of
   `docs/seo-content-policy.md`). Live modules may be client-only; content,
   results and news may not.

## Update schedule

- **December 2026 - January 2027: write every circuit piece**, in calendar
  order, four at a time, each one source-checked before the next batch. All
  24 rounds are live and indexed by the end of January, well ahead of picks
  opening on 24 February.
- **Rolling window: the next four races** get the editorial attention:
  - weekly: a news pass (`publish-race-news` skill);
  - when the tyre nomination and any format or circuit changes are known
    (usually two to three weeks out): weekend notes;
  - re-read the circuit piece once; change it only if something is wrong or
    out of date.
- **Race week:** news daily; sessions, weather and results update themselves.
- **Monday after:** confirm the official classification and penalties, remove
  any unresolved wording from the notes, and stop editing.
- **Off-season:** re-check every circuit piece for the coming season. Bump
  `reviewedAt` only where something changed.

A page far from its race does not need touching to stay useful. "Living" means
the page changes when the weekend gives it something real to show, not that
someone edits it on a schedule.

## 2026 pages

Measured from Search Console on 2026-12-06 (via PostHog): the ten 2026
write-ups took about 530 impressions between them in four months. Austin led
with 227 at average position 14.6. Archives fade to almost nothing within weeks
of their race. The prose is sound and sourced, but the pages are worth little
as search assets after their weekend.

So there is no 2026 archive. The app should feel lean: what a player needs
for the season they are playing, not a back catalogue to dig through.

- **Until each 2027 page publishes,** the 2026 write-ups stay as they are.
  They are the only indexed race content the site has through the off-season.
- **When the 2027 page for the same venue publishes,** both 2026 URLs for that
  venue (`/f1-2026-*-grand-prix-predictions` and `/races/<slug>-2026`) 301 to
  it. A 2026 round with no 2027 edition 301s to `/races`. This reverses the
  2026 doc's "never redirect an old write-up to the next season" rule, which
  assumed write-ups would continue as a template. Whatever small link value
  the old URLs hold moves to the page that will rank, and old notification and
  feed links still land somewhere useful. Once the old page is gone, its
  durable, sourced facts can be reused in the circuit piece without
  duplicating anything.
- **The 2026 season survives as a hall of fame on the leaderboard:** final
  standings for Top 5, H2H and combined, and nothing to drill into. No
  per-weekend 2026 pages, scores or picks.
- When the last 2026 URL has redirected, delete the write-up routes, the
  `raceWriteups` registry, `raceWriteupSeo.ts` and
  `docs/race-writeup-lifecycle.md`, keeping the redirects.

Done 2026-12-19, all 23 venues at once, because every 2027 page went into the
sitemap the day 2027 was seeded. `retiredRaceTarget`
(`apps/web/src/lib/raceWeekendPage.ts`) picks the target: the 2027 page at
the same venue, matched on any name both races answer to (`madrid-2026` finds
`spain-2027` through the Madring, `bahrain-2026` at Sepang finds
`bahrain-2027`), else `/races` (only `netherlands-2026`). The race route's
loader throws the 301 for `/races/<slug>-2026`, the sitemap lists neither,
and `/races` no longer has a 2026 list. Sitemap: 68 URLs at 74% templated
before, 45 at 60% after. The write-up routes and everything only they
used (the `raceWriteups` registry, `raceWriteupSeo.ts`, the Baku crash map,
`docs/race-writeup-lifecycle.md`) were deleted the same day. The old URLs 301
from `apps/web/server/lib/retiredPages.ts`.

The same applies every season: when a new edition publishes, the previous
year's page for that venue redirects to it. So search rule 3 ("the full
circuit piece renders only on the latest edition") holds by construction:
there is only ever one edition live per venue.

## Mobile

`RaceDetailScreen` gets the same sections, from the same Convex queries and
the same `packages/shared/src/raceContent` files. It already had the sessions
(local and track time) and results; for a weekend-page race it now adds the
news (`RaceNews`), `TrackStory`,
`PreSeasonTesting` and `ChampionshipContext` (the same three-week window as
web), in that order, below the kerb. Above it are the sessions, the picks
button or the viewer's picks (`YourPicks`), everyone's scores
(`WeekendTable`) and `AllPicks`. A change to the web page ships to mobile in the
same task.

## Build order

1. Done: content format (`raceContent/markup.ts`, registry, tests).
2. Done: `/races/$raceSlug` for 2027 races adds the header status line, the
   schedule with weather and each session's top three, news, `TrackStory`
   and the championship window to the game surface (`sections` on
   `RaceEventPage`).
3. Done: aliases, `noindex` and sitemap until the circuit piece is reviewed,
   `lastmod`. To do with the 2026 retirement: the `/circuits` redirect.
4. Done: mobile news and track sections.
5. Done: circuit pieces for all 24 rounds, reviewed 2026-12-07, and weekend
   notes for the 2027 races with something of their own: Bahrain and Saudi
   Arabia (back after the 2026 war with Iran), Portugal and Türkiye (returns),
   Belgium (rotation deal), Spain (planned layout changes), and the first
   Sprints at Bahrain, Australia, Japan, Monaco and Abu Dhabi. Each draft came
   with a verbatim quote per claim from saved raw source text, checked
   mechanically before `reviewedAt` was set. `calendar2027.test.ts` fails if
   a round has no reviewed piece; it caught `spain-2027` resolving to
   Barcelona (`circuits.ts` now maps it to the Madring). The sitemap crawl
   cannot see the pages until 2027 is seeded, so the prose was measured
   directly: no circuit piece shares more than 3% of its five-word runs with
   another piece or with the live 2026 pages. Run the full `check:duplication`
   crawl once the pages exist.
6. Done 2026-12-19: 2026 retirement (redirects, sitemap; see "2026 pages").
   To do: delete the dead write-up code, and the 2026 leaderboard as a hall
   of fame.

## Verifying a claim

`reviewedAt` means the hand-written content was substantively checked. It is a
date anyone can type, so it is worth saying what has to be true before you type
it.

On 2026-09-08 an audit of all five write-ups found four fabrications. One
attributed to The Race a claim neither cited article makes, and used it to rule
out the rest of the lap. One gave Sainz "a year to learn the layout in a
simulator, which nobody else on the grid has" — an invented competitive
advantage, on the page whose job is to inform a Top 5, for the local driver a
reader is already tempted to move up. One said Sepang had not been resurfaced
since 2017, in four places including an FAQ answer feeding structured data,
when Dromo resurfaced it in 2016 and relaid Turns 7 to 12 in 2023. A live feed
card carried a medical claim about a named driver that its source did not make.

Every one of them sat next to a citation, and every one would pass
`lint:writeup-sources`. So:

- **Read the cited article, not a summary of it.** During that audit both
  WebFetch's summariser and web search returned confident wrong answers: a
  3.365 km Madring, and "this article does not discuss overtaking" about an
  article that does. Fetch the page, strip the tags, search the text for the
  figure: `scripts/gpp.mjs page <url> --grep '<figure>'` does all three. If it
  comes back with no body text, the site renders in the browser; read it there.
- **Verify the whole sentence, not the half you are editing.** Two of the four
  were found only because someone changed a nearby clause and looked up.
- **Grep the claim across the page before you fix it.** "30 drivers across 10
  teams" was removed from the prose and the stat strip, and a fourth copy
  survived in the FAQ, and so in the FAQPage schema.
- **When a claim cannot be sourced, delete it.** Do not replace it with a
  better guess. A page reads perfectly well without a superlative, and
  "similar to Zandvoort, but longer", which a source actually says, tells a
  reader more than "the longest banked corner in Formula 1", which none does.
- **Check what a number lets a reader compute.** "The Sprint comes four hours
  before Qualifying" invites the reading "four hours between the sessions",
  which is wrong; it starts four hours before. Prefer the specific verb.
- **A superlative needs a scope, and the scope has to be sourced.** The same
  corner was "longest on the calendar" in one place and "longest in Formula 1"
  in another. Those are different assertions.

Run `pnpm --filter @grandprixpicks/web check:writeup-links` before a weekend
when the page gets traffic, and `check:duplication` before adding any page.
