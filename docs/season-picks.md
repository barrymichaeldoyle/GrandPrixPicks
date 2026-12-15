# Season picks and default picks

Two features for the 2027 season, built on 2026-12-05. Both are **unannounced**
until someone throws the switch: the backend exists and is tested, but no page,
push, bell or feed event links to them or is triggered by them until a player
has a 2027 default (the default picks lines in the weekend emails and on the
dashboard), and nothing about 2026 behaves differently.

## Launching them (by hand)

Nothing turns them on by the date. Season picks open for saving on 1 January
(`seasonPicksOpenAt`), but the surfaces wait for the switch, because the
season's other work may not be ready on the day:

1. Set `SEASON_PICKS_ANNOUNCED_AT` in `packages/shared/src/seasonPicks.ts`
   (null today) to the moment to announce, e.g.
   `Date.parse('2027-01-03T08:00:00Z')`, or a time already past to announce
   at once, and push. The push deploys web and Convex together; the mobile
   app follows the backend live (below).
2. Once it has passed, send the two emails (next section). Both refuse while
   the switch is off.

Until then every "when do they open" surface says "open on 1 Jan" before
that day and "open soon" after it (`seasonPicksPhase`), and the recap says
"open in January". To take them back down, set it to null and push.

Three places say when they open, without linking to them, so players know to
come back:

- The season recap email (`SeasonRecapEmail`, `nextSeasonLine`) adds "2027
  season picks open in January ... We'll email you when they open" for a
  player with season update emails on (`wantsSeasonPicksOpenEmail`), until
  the switch is thrown.
- The recap page (`/p/:username/season`, `NextSeasonPicks`) says the month
  they open and the day they lock once the season is complete, until the
  switch is thrown; only the signed-in owner is told
  about the email, or pointed at settings if season update emails are off.
- The off-season landing hero (`seasonPicksSentence`) and the panel that
  closes the public pages (`offSeasonPicksCtaCopy`).

The **season picks open email** (`seasonPicksOpen.ts`, `SeasonPicksOpenEmail`)
is the promise kept. It is **sent by hand**, not by a cron, so it cannot go
out before the season's work is ready:

    scripts/gpp.mjs run seasonPicksOpen:inspect '{"season":2027}' --prod
    scripts/gpp.mjs run seasonPicksOpen:send '{"season":2027}' --prod --apply

`send` refuses before `seasonPicksOpenAt` (`not_open`), while the switch is
off (`not_announced`) and from the lock (`locked`), and fires once: it inserts the `season_picks_open:<season>`
campaign row and fans out a `season_open` notification email to every player
with an email and season update emails on (family players never). It links to
the dashboard, where season picks are made. A queued email still unsent at the
lock is cancelled. Unsubscribe category: `season_updates`.

The waiting list gets its one email the same day, also by hand:
`seasonReminders:sendPicksOpen '{"season":2027}'`. Run between the opening and
the lock, that email is about season picks; an address it reaches is not
written to again when round 1 opens.

The **lock reminder** (`seasonPicksLock.ts`) is the last call: "2027 season
picks lock in 24 hours", to every account that has not made season picks for
the season (family players never). Unlike the opening email it is **not** sent
by hand: a 15-minute cron (`seasonPicksLock.tick`) starts it 24 hours before
`SEASON_PICKS_LOCK_AT`, refusing while the switch is off and from two hours
before the lock, once per season behind the `season_picks_lock:<season>`
campaign. A player with an app or web push and season update pushes on
(`wantsPushSeasonUpdates`) gets a push; everyone else with season update
emails on gets a `season_lock` notification email, cancelled at send time if
they have picked since. Both link to the dashboard. Check the audience, or
start it by hand if the cron missed its window:

    scripts/gpp.mjs run seasonPicksLock:inspect '{"season":2027}' --prod
    scripts/gpp.mjs run seasonPicksLock:send '{"season":2027}' --prod --apply

Product terms: **season picks** is the pre-season prediction; **default picks**
is a player's standing pick for any session they do not pick themselves.

## Season picks

Module: `apps/backend/convex/seasonPicks.ts`. Table: `seasonPicks` (one row
per player per season, index `by_user_season`).

- **What a player picks.** A Top 5 of the drivers' championship (five distinct
  drivers from the season's round-1 grid, P1 first), and for each team which
  driver finishes ahead of their team-mate. Teams can be left out. The grid is
  the season's declared pairings in `packages/shared/src/teams.ts`
  (`TEAMMATE_PAIRINGS_2027`), resolved against the roster by driver code
  (`lib/seasonPicks.ts` `loadDeclaredPairings`), not `h2hMatchups`: season
  picks open before the season is seeded. The team-mate each pick is made
  against is filled in by the server.
- **Opening.** `SEASON_PICKS_OPEN_AT` in the same file: 2027 opens at
  2027-01-01T00:00:00Z. Before it `saveMySeasonPicks` refuses ("Season picks
  are not open yet"). The surfaces appear at the same moment
  (`SEASON_PICKS_ANNOUNCED_AT`, below).
- **Weekends wait for the lock.** A season's weekend picks open when its
  season picks lock (`weekendPicksOpenAt`), enforced in
  `loadNextUpcomingRace`: round 1 is not the next race, and cannot be picked,
  until testing starts. Players never choose between the two at once.
- **The lock.** `SEASON_PICKS_LOCK_AT` in `packages/shared/src/seasonPicks.ts`,
  keyed by season. 2027 locks at 2027-02-24T00:00:00Z, the start of
  pre-season testing in Bahrain. Before it a player can save and edit
  (`saveMySeasonPicks`); from it on the mutation refuses, for good. A season
  missing from the map has no season picks.
- **Privacy.** Before the lock nobody but the owner can read a player's
  season picks: the board returns no entries and no count, and no query
  reads another player's picks. Gated on the lock, never on results, as consensus is. Blocked users
  are hidden from each other.
- **Scoring.** Its own board (`getSeasonPicksBoard`), never added to the
  weekly season leaderboard. The Top 5 is scored with `scoreTopFive` (the
  weekly rules: 5 exact, 3 one place out, 1 in the top five) against the whole
  drivers' championship order from `f1Standings.loadChampionship`, so a pick
  one place out earns 3 even when that driver is sixth. Each team-mate pick is
  1 point when the picked driver is above that team-mate in the table, with
  the table's own tie rules (points, countback, name). Max 25 + 11.
  - Scores are **null** while the season has no published championship
    session (`hasResults: false`). From the first result they are "as it
    stands"; `isFinal` turns true when every non-cancelled race of the season
    is scored. Equal points share a rank.
  - **Derived on read, not stored.** One read is the season's rows, their
    users and one pass over the season's results. Storing scores would mean
    rescoring every row on every publish and amendment for a board read far
    less often. The board is capped at 2000 rows.

## Default picks

Module: `apps/backend/convex/defaultPicks.ts`. Table: `defaultPicks` (one row
per player per season: `topFive`, `duels`, `source`).

The whole mechanism is gated on `DEFAULT_PICKS_FIRST_SEASON` (2027) in
`packages/shared/src/seasonPicks.ts`. For an earlier season nothing creates a
default and no lock applies one (`defaultPicks.test.ts`, "2026 is untouched").

### How a default is made

1. **From season picks** (`source: 'season_picks'`). Saving season picks
   creates the default as a copy. While season picks are still editable the
   default **mirrors** them: each save replaces any default that was made
   automatically (`season_picks` or `first_weekend`). Once the player edits
   the default directly it is `manual` and season picks stop touching it.
   Editing the default never changes season picks.
2. **From the first weekend** (`source: 'first_weekend'`). With no default, the
   first Top 5 the player saves in the season (`predictions.submitPrediction`)
   becomes it. Its duels come from the first duel picks they save
   (`h2h.submitH2HPredictions`), taken from that one save. After that, later
   weekends never change it: a one-off punt must not become the standing pick.
   `randomizePredictions` does not create a default: a random draw is not a
   pick the player chose.
3. **Edited** (`source: 'manual'`) with `updateMyDefaultPicks`, at any time.
   Validated against the season's declared grid in any round. Only sessions
   that lock after the edit use it.

Each duel is stored as `{ team, driverId, teammateId }`: the team-mate at the
time of choosing is what lets the pick follow a seat.

### Applied at the lock

`inAppNotifications.notifyUsersSessionLocked`, the per-session lock job
scheduled by `scheduleSessionLockNotifications`, schedules
`defaultPicks.applyDefaultPicksForSession` once the session's lock has passed
(also when the job runs past its 15-minute bell window). For every default in
the race's season, batched 50 players per transaction:

- **Top 5.** A player with any Top 5 row for the session is skipped.
  Otherwise the default is inserted into `predictions` with
  `source: 'default'`, exactly as saved, including a driver who is not on that
  round's grid (never drop a saved pick; that slot scores 0).
- **Duels.** A player with any duel row for the session is skipped (a partial
  set of their own is left as it is). Otherwise each of the round's
  `h2hMatchups` gets the default for its team (`lib/seasonPicks.ts`
  `resolveDuelDefault`): the picked driver if they are in the duel; if they
  have gone and their team-mate is still there, whoever took their seat
  (`lib/lineups.ts` `successorPick`, as `seed:migrateOrphanedH2HPicks` does);
  if both seats changed, the duel is left unpicked.

Rows are never written before a lock, so an open session never reads as
picked. Re-running finds the rows it wrote and does nothing. It sends no
notification. To run it by hand after a missed lock job:
`npx convex run defaultPicks:applyDefaultPicksForSession '{"raceId":"…","sessionType":"quali"}'`.

### Marked, scored, and kept out of counts

`predictions.source` and `h2hPredictions.source` are `'default'` on rows
written this way and absent on every pick a player saved.

**Scored and counted on leaderboards** like any pick: scoring
(`results.ts`), live scoring (`liveScoring.ts`), standings, weekend boards,
results push and the results email all treat them as picks.

**Kept out of** everything that says a player picked:

- Consensus and its entrant count (`consensus.sessionConsensus`, so also the
  consensus social posts).
- `session_locked` feed events (`feed.writeFeedEventsForSessionLock`,
  `feed.backfillSessionLockFeedEvents`) and the session-locked bell and push
  (`inAppNotifications.notifyUsersSessionLocked`).
- League members' "has picked" flags (`leagues.ts` member list).
- The ops weekend view's picker counts (`ops.raceState` reports
  `top5FromDefaults` / `h2hFromDefaults` separately).
- Reminder and nudge eligibility (`lib/ownPicks.ts`, used by
  `lib/notificationEligibility.hasStartedWeekend`, the signup nudge in
  `notifications.ts` and `notificationEmails.ts`, and the lapsed-player lead).
- The duel gate "Submit your top 5 predictions first" and the first duel
  save's cascade to every open session (`h2h.submitH2HPredictions`).

**Exposed for the UI**:

- `defaultPicks.getMyDefaultAppliedForRace` → `{ top5, h2h }` session lists.
- `predictions.myWeekendPredictions` → `defaultSessions` (also in the
  dashboard SSR payload, which reuses it).
- `predictions.myPredictionHistory` and `getUserPredictionHistory` →
  `isDefault` per session.

**Said in the messages**, only when a default applies; for everyone else
nothing changes (`notificationEmails.defaultPicks.test.ts`,
`emails/notificationEmailRender.test.tsx`):

- The weekend results email (`ResultsEmailShell` `notice`): payload
  `defaultPicks: { sessions, wholeWeekend, settingsUrl }`. Under the intro:
  "Your default picks were used this weekend." when every session of the
  weekend used them, else "Your default picks were used for Qualifying." (the
  sessions named), then the link "Change your default picks" to
  `/settings#default-picks` (`DefaultPicksSection`). A session counts when
  either its Top 5 or its duels came from the default.
- The pick reminder (`PredictionReminderEmail` `defaultPicksLine`): payload
  `hasDefaultPicks: true` when the season takes defaults and the reader has a
  full default Top 5. Under the deadline: "Your default picks will be used for
  any session you don't pick." The mail's button is still the way to pick.
- The dashboard's locked-session line (`DashboardPicksSummary`): "Your default
  picks were used. Points land once the results are published." instead of
  "Locked in. …" when either half of the session came from the default.
- The results push ("Your session score is ready.") and the results bell
  ("Qualifying results are in") make no claim about who picked, so they are
  the same for everyone.

## API

| Function                                  | Args                                                  | Returns                                                                                         |
| ----------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `seasonPicks.getSeasonPicksStatus`        | none                                                  | `{ announced, season, lockAt, isLocked }` (season and lock null while unannounced)              |
| `seasonPicks.getMySeasonPicks`            | `season?`                                             | `{ season, lockAt, isLocked, picks }` or null                                                   |
| `seasonPicks.saveMySeasonPicks`           | `season?, topFive, teammatePicks: {team, driverId}[]` | `{ season, updatedAt }`                                                                         |
| `seasonPicks.getSeasonPicksBoard`         | `season?`                                             | `{ season, lockAt, isLocked, hasResults, isFinal, roundsScored, roundsTotal, entries }` or null |
| `defaultPicks.getMyDefaultPicks`          | `season?`                                             | `{ season, appliesInSeason, defaultPicks }` or null                                             |
| `defaultPicks.updateMyDefaultPicks`       | `season?, topFive, duels: {team, driverId}[]`         | `{ season, updatedAt }`                                                                         |
| `defaultPicks.getMyDefaultAppliedForRace` | `raceId`                                              | `{ top5, h2h }` or null                                                                         |

With no `season`, season picks use the earliest season still open, else the
latest one (`defaultSeasonPicksSeason`); default picks use the calendar's
season, never earlier than `DEFAULT_PICKS_FIRST_SEASON`.

## Web surfaces

All behind `seasonPicksAnnounced(now)` (`packages/shared/src/seasonPicks.ts`:
true once `SEASON_PICKS_ANNOUNCED_AT` is set and has passed), read in
components through `useSeasonPicksAnnounced`
(`apps/web/src/lib/seasonPicksFlag.tsx`):

- `DashboardSeasonPicksCard`: make, edit and review season picks on the
  dashboard. It leads while picks are open.
- `GuestSeasonPicks` (`apps/web/src/routes/-home/GuestSeasonPicks.tsx`), in
  the off-season landing hero while `seasonPicksPhase` says open: a signed-out
  visitor makes season picks in the same overlay and `PicksEditor` before
  having an account. Saving keeps them in `localStorage`
  (`gpp:web:season-picks:<season>`, `apps/web/src/lib/seasonPicksDraft.ts`),
  flags them with the source `landing_season_picks` and opens the
  email-and-code dialog; `PendingPickSubmitter` saves them through
  `saveMySeasonPicks` once the visitor is signed in, and they land on the
  dashboard card. A refused save (the lock passing mid-sign-up) keeps the
  draft, which the editor restores on the next open. Until December 2026
  the hero's button was a sign-in.
- `PicksCallToAction` closes the public pages (data pages and guides).
  Between seasons it says when season picks open (`offSeasonPicksCtaCopy`);
  before they open a signed-out reader gets the reminder form in the panel
  itself, and while they are open everyone gets a button to the landing page.
- `SeasonPicksContent`: the board, as the "Season picks" view of
  `/leaderboard`, from the lock onwards.
- `DefaultPicksSection`: the default picks editor in `/settings`.
- The TRMNL off-season screen (`buildOffSeason` in
  `apps/web/src/lib/trmnl/payload.ts`): "Make your season picks" and a QR code
  to the home page while `seasonPicksPhase` says open, through the same
  switch. `docs/trmnl-plugin-specification.md`, section 4.

Not behind the flag, because it shows nothing until a default row exists:
`DefaultPicksLabel` marks a pick written from the default, the default picks
lines in the results and reminder emails and on the dashboard ("Said in the
messages" above), and
`getCurrentWeekend`'s `hasTop5` / `hasH2H` and the web's `ownPicks` helpers
count only picks the player made.

## Mobile surfaces

The app never reads `SEASON_PICKS_ANNOUNCED_AT` from its bundle: a value
compiled into a binary only changes with a store release. It asks
`seasonPicks.getSeasonPicksStatus` instead (no table read, no viewer, one
cached answer for every client), through `useSeasonPicksStatus`
(`apps/mobile/src/lib/useSeasonPicksStatus.ts`). A Convex query re-runs on
data changes, not on the clock, so the answer carries `announcedAt` and
`lockAt` and the app compares them with the device clock. While the switch
is off `announcedAt` is `Number.MAX_SAFE_INTEGER`, which no clock reaches, so
an installed build that compares it never opens early. The backend deploys
with the push that throws the switch, so the app follows it live. The Home
gantry (`StartLights`) asks too, signed in or not, for its season picks
light and sentence (`announcedAtFromStatus`). Signed-in only: a guest asks nothing and sees none of these. While the
answer loads or says unannounced, nothing renders and no space is kept. The
gating and placement rules are in `apps/mobile/src/lib/seasonPicks.ts`
(unit-tested).

Behind the announcement:

- `SeasonPicksCard` (`components/home/SeasonPicksCard.tsx`) on Home, which is
  where picks are made on mobile. Same placement as web: above the weekend (or
  the finished season) while picks are open; after the lock, read-only under it
  for a player who made picks, until the new season's first weekend has
  passed. Make, edit and review in `SeasonPicksEditor`
  (`components/seasonPicks/`): `DraggableTop5`, then `H2HMatchupGrid` keyed by
  team, in the picks modal. Read-only as `SeasonPicksSummary`, the weekend
  card's two bars.
- The "Season picks" view of the Leaderboard screen (`SeasonPicksBoard`), from
  the lock on: "Scored from the first 2027 race", "As it stands after N of M
  rounds" or "Final". The scope switch hides while it is shown, as on web.
- `DefaultPicksSettings` (`components/settings/`) in Settings, with web's
  copy.

Not behind it, as on web: `DefaultPicksLabel` on the weekend card
(`WeekendPicksCard`, both halves, with "Your default picks were used. Points
land once the results are published." under a locked, unscored session) and on
the race page's results (`SessionResultsCard`); and the picks screen
(`PicksConnectedScreen`) decides cascade and first save from the player's own
picks only (`packages/shared/src/ownPicks.ts`, shared with web). Not labelled on mobile: the results sheet's
"Your P3" markers and the feed's scored cards, which carry no marker on web
either.

## Still to do

- The surfaces do not wait for either email: they appear at
  `SEASON_PICKS_ANNOUNCED_AT`, once it is set. The grid needs nothing seeded (season picks
  resolve `TEAMMATE_PAIRINGS_2027` against the roster by code); the 2027
  stints and matchups were seeded on 2026-12-06 for round 1's duels.
- Mobile ships in the next App Store release (see "Mobile surfaces"); until
  a player has that build, the app shows none of it, and a default-written
  pick reads there as one of their own.
- `/settings#default-picks` renders only from `SEASON_PICKS_ANNOUNCED_AT`.
  The results email's default picks line only appears once a player has a
  default, which needs the switch thrown, so its link always lands.
- Profile stats and the season recap read scores and every prediction, so a
  weekend played only through default picks counts as a weekend played.
