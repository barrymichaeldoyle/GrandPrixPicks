# Season rollover

What has to happen between the last race of one season and the first of the
next. Written on 2026-12-02 for the move from 2026 to 2027. Each step names the
file that owns it, so a change there knows to update this.

## What moves on its own

- **The season the app is in.** `getCurrentSeason`
  (`apps/backend/convex/lib/season.ts`) is the season of the next race still
  to lock, or of the latest race when there is none. Seeding the first race of
  a new season moves picks, leagues and the season board to it.
- **Boards and stats.** `getReportingSeason` (same file) is the open round's
  season while one is open, otherwise the season that raced last. The season,
  friends and H2H leaderboards, profile stats and the recap's default season
  read it, so seeding
  next year in December leaves them on the finished season instead of an
  empty one. They move when round 1 opens for picks. Before 2026-12-09 they
  read `getCurrentSeason`, and seeding 2027 emptied the season board on prod
  for an hour.
- **What has already happened.** `getLastRacedSeason` (same file) is the
  season of the race that started most recently. The season recap
  (`seasonWrapUp.ts`) and the weekend board
  (`races.getWeekendLeaderboardRace`) use it, so they stay on the old season
  until the new one has raced.
- **Results tables.** `getClassifiedSeason` (same file) is the newest season
  with a published result for the sessions a table counts. The team-mate
  battles (`h2h.getTeammateBattles`, every session), the qualifying
  championship (qualifying and sprint qualifying) and the championship table
  (`f1Standings.getF1Championship`, races and sprints) read it, and their
  pages take the year for titles and copy from the payload. They keep last
  season's final tables through the weeks round 1 is open but unrun (24
  February to Bahrain qualifying in 2027), then each moves with the first
  session it counts. Before 2026-12-12 the first two read
  `getReportingSeason` and would have shown an empty 2027 from the day picks
  opened, and `/f1-standings` was pinned to 2026 by a constant.
- **The landing page.** With no upcoming race it shows `OffSeasonHero`, a
  start gantry whose lights mark the milestones to the opener in
  `apps/web/src/lib/calendar2027.ts`, and takes addresses for one email
  (`seasonReminders.ts`). The panel that closes the public pages
  (`PicksCallToAction`) takes them too, before season picks open, and both
  report `season_reminder_joined` with their `placement`. While season picks
  are open the hero lets a signed-out visitor make them before signing up
  (`GuestSeasonPicks`, `docs/season-picks.md`).
- **When round 1 opens.** Not when it is seeded: `loadNextUpcomingRace`
  returns nothing until the season's season picks lock (`weekendPicksOpenAt`,
  the start of testing), so the 2027 rounds can be seeded early.
- **The signed-in dashboard.** `DashboardSeasonCard`
  (`apps/web/src/routes/-dashboard/DashboardSeasonCard.tsx`) takes the picks
  card's place while `seasonRecap.getMyOffSeasonRecap` returns a season: no
  race is open for picks (`loadNextUpcomingRace`), and every non-cancelled
  round of `getLastRacedSeason` is `finished`. A round is only `finished` once
  its race result is published, so the card cannot appear during the final
  weekend. Everything on it is from the season board (Top 5 plus H2H, the
  board `/leaderboard` shows and the one that decides the champion). A
  player who scored sees their "Rank", "Points" and best weekend, their row
  on it as their recap page prints them, with a link to that page and its
  share buttons. A player who did not sees the champion, the board's P1. For the eight
  hours after the final race starts it sits under that race's result in the
  feed, as the picks card would (`picksFollowFeed`), then leads. Seeding the
  next season's first race re-runs the query and the picker leads again.
  The mobile app's Home does the same from the same query (`OffSeasonCard`,
  `apps/mobile/src/components/home/OffSeasonCard.tsx`); a guest there keeps
  `NoUpcomingRaceCard`.
  Beside it, once next season is seeded, `NextSeasonCalendarCard`
  (`apps/web/src/components/dashboard/NextSeasonCalendarCard.tsx`) lists
  next season's first five rounds from `races.listCurrentSeason`, each linking
  to its race page, with "Full calendar" to `/races`. Mobile shows the same
  list under `OffSeasonCard` (`NextSeasonCalendar`). Both go when round 1
  opens and the picker takes over.
  The news under it is the dashboard feed (`FeedContent`): `globalNews`
  stories are authorless `race_news` feed events, which every viewer's feed
  carries, so there is no separate news list. The card is in the SSR payload
  (`home.getDashboardPageData`, field `offSeason`).
- **The season recap.** `seasonRecap.loadSeasonRecap` leads with `combined`:
  the player's row on the season board, read from the same rows
  `/leaderboard`'s season view ranks (`leaderboards.loadCombinedSeasonRows`,
  competition ranking, so players level on points share a place and the next
  place is skipped). Its weekends, best weekend and best session are Top 5
  plus H2H points too, the weekend board's measure
  (`lib/weekendRank.combinedRankWithinRace`), except that the best weekend
  is chosen and printed on qualifying and race points only: sprint sessions
  are left out so a sprint weekend does not win on its extra sessions. `topFive` and `h2h` are the
  detail under it. Every place the recap is expressed uses `combined`: the
  page (`/p/:username/season`), its OG card (`server/routes/og/season.get.ts`),
  the share text (`buildSeasonRecapShareText`), the dashboard card, and the
  season-end email (`notificationEmails.ts`, kind `season_recap`). A player
  who only made duel picks still gets a recap from it.

## Before seeding the new season

1. **Check the recap went out.** `notificationCampaigns` should hold
   `season_recap:<old season>`. It is sent by a cron three hours after the
   final race's result is published. Seeding early no longer stops it, but
   check before anything else changes. `SEASON_RECAP_HOLD=true` on the
   deployment stops the cron so the email can be reviewed first: set on prod
   on 2026-12-06 for the 2026 recap. Remove it with `npx convex env remove
   SEASON_RECAP_HOLD --prod` and the next hourly tick sends.
2. **Session times.** Add the season's list beside `F1_RACES_2026` in
   `apps/backend/convex/seed.ts` and register it in `RACE_CALENDARS`: every
   session of every round as a UTC timestamp, every slug ending in the
   season. The FIA publishes local start times for every session as one
   graphic; convert each with the circuit's zone (`getRaceTimeZoneFromSlug`)
   and watch the footnotes (daylight saving changing mid-weekend, Las Vegas
   running a day early). **Done for 2027 on 2026-12-09** (`F1_RACES_2027`);
   `seed.seasons.test.ts` holds its rounds, slugs, race days and sprint
   weekends to `calendar2027.ts`.
3. **The grid.** Declare the new season's pairings beside
   `TEAMMATE_PAIRINGS_2026` in `packages/shared/src/teams.ts` and register
   them in `PAIRINGS_BY_SEASON`. Add any new driver to `F1_DRIVERS_2026` in
   `seed.ts` (the roster is not season-scoped). The helpers
   (`pairingsForRound`, `driverStintsForSeason`, `roundsWithSeatMoves`,
   `seatMovesForRound`) all take the season. `currentPairings` and the
   seeders' default follow `LINEUP_SEASON`, which moves on the day picks
   open. **Done for 2027 on 2026-12-05** (`TEAMMATE_PAIRINGS_2027`, all 22
   drivers already in the roster), because season picks need the grid before
   the calendar exists. Seeded on dev and prod on 2026-12-06
   (`seed:applyLineup '{"season":2027}'`: 22 stints, 11 matchups, no feed
   events because nobody moves seat), so round 1's duels need nothing more.
   `LINEUP_SEASON` moved to 2027 on 2026-12-09, with the 2027 seed.
4. **Circuits.** Every round of `calendar2027.ts` resolves to a circuit and a
   flag (`calendar2027.test.ts`). A new venue needs an entry in
   `packages/shared/src/circuits.ts` and `raceCountries.ts`.

## When the new season's races are seeded

1. Seed the new season, on dev first: `seed:seedRaces '{"season":2027}'`
   (**done on dev and prod on 2026-12-09**, 24 rounds)
   (round 1 stays closed until testing starts, however early this runs:
   `weekendPicksOpenAt`). For 2027 `seed:applyLineup` has already run; it is
   safe to re-run. Then move `LINEUP_SEASON` to the new season so the defaults and
   `currentPairings` follow.
2. **Web constants.** `CURRENT_SEASON` in `apps/web/src/lib/site.ts` (titles,
   descriptions, JSON-LD) and `SEASON` in `apps/web/src/routes/f1-standings.tsx`.
   Move the standings page only once the new season has a result to show.
3. **Tell the waiting list**, if season picks did not already
   (`docs/season-picks.md`: the waiting list's one email goes out with the
   season picks email when that is sent before the lock).
   `scripts/gpp.mjs run seasonReminders:sendPicksOpen '{"season":2027}' --prod --apply`.
   It refuses until season picks or the next race are open for that season,
   sends 100 at a time, and never writes to an address twice. Run it again
   while it returns `remaining: true`.

## Known gaps

- No Season Pass step: the paid plan was shelved on 2026-12-06 and nothing
  is sold (`docs/pro-subscription-migration.md`). `SEASON_PASS_SEASON` only
  bounds what the dormant Paddle webhook may grant, so it can stay put.
- `calendar2027.ts` and the `/f1-2027-calendar` page are named for one season.

## Season picks and default picks

New for 2027 and not yet announced (announced by hand, on or after
1 January 2027, by setting `SEASON_PICKS_ANNOUNCED_AT`): a pre-season prediction of
the championship, locked at the start of testing, and a per-player default
pick written into any session a player has not picked when it locks. Both are
built and inert for 2026. Behaviour, the lock and what stays unannounced:
[`season-picks.md`](season-picks.md). Each later season needs its own lock
added to `SEASON_PICKS_LOCK_AT` in `packages/shared/src/seasonPicks.ts`, or it
has no season picks.
