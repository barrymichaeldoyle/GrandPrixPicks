# Season rollover

What has to happen between the last race of one season and the first of the
next. Written on 2026-12-02 for the move from 2026 to 2027. Each step names the
file that owns it, so a change there knows to update this.

## What moves on its own

- **The season the app is in.** `getCurrentSeason`
  (`apps/backend/convex/lib/season.ts`) is the season of the next race still
  to lock, or of the latest race when there is none. Seeding the first race of
  a new season moves picks, leagues and the season board to it.
- **What has already happened.** `getLastRacedSeason` (same file) is the
  season of the race that started most recently. The season recap
  (`seasonWrapUp.ts`), the default championship table
  (`f1Standings.getF1Championship`) and the weekend board
  (`races.getWeekendLeaderboardRace`) use it, so they stay on the old season
  until the new one has raced.
- **The landing page.** With no upcoming race it shows `OffSeasonHero`, which
  counts down to the opener in `apps/web/src/lib/calendar2027.ts` and takes
  addresses for one email (`seasonReminders.ts`).

## Before seeding the new season

1. **Check the recap went out.** `notificationCampaigns` should hold
   `season_recap:<old season>`. It is sent by a cron three hours after the
   final race's result is published. Seeding early no longer stops it, but
   check before anything else changes.
2. **Session times.** Add the season's list beside `F1_RACES_2026` in
   `apps/backend/convex/seed.ts` and register it in `RACE_CALENDARS`: every
   session of every round as a UTC timestamp, every slug ending in the
   season. The calendar in `calendar2027.ts` has race dates only, so this
   waits on F1 publishing session times (not out as of 2026-12-05).
3. **The grid.** Declare the new season's pairings beside
   `TEAMMATE_PAIRINGS_2026` in `packages/shared/src/teams.ts` and register
   them in `PAIRINGS_BY_SEASON`. Add any new driver to `F1_DRIVERS_2026` in
   `seed.ts` (the roster is not season-scoped). The helpers
   (`pairingsForRound`, `driverStintsForSeason`, `roundsWithSeatMoves`,
   `seatMovesForRound`) all take the season. `currentPairings` and the
   seeders' default follow `LINEUP_SEASON`, which moves on the day picks
   open.
4. **Circuits.** Every round of `calendar2027.ts` resolves to a circuit and a
   flag (`calendar2027.test.ts`). A new venue needs an entry in
   `packages/shared/src/circuits.ts` and `raceCountries.ts`.

## On the day picks open

1. Seed the new season, on dev first: `seed:seedRaces '{"season":2027}'`,
   then `seed:applyLineup '{"season":2027}'` (roster, stints, matchups).
   Each refuses a season with nothing declared instead of writing nothing.
   Then move `LINEUP_SEASON` to the new season so the defaults and
   `currentPairings` follow.
2. **Season Pass.** Create the new season's price in Paddle, set
   `PADDLE_SEASON_PASS_PRICE_ID`, and move `SEASON_PASS_SEASON`
   (`packages/shared/src/seasonPass.ts`) to the new season. The pricing page,
   checkout route, webhook and settings page all read that one constant. A
   pass covers one season: `resolvePlan` checks it against `getCurrentSeason`,
   so last season's holders are on the free plan from the moment the new
   season is seeded, and the pricing page should be selling the new pass by
   then.
3. **Web constants.** `CURRENT_SEASON` in `apps/web/src/lib/site.ts` (titles,
   descriptions, JSON-LD) and `SEASON` in `apps/web/src/routes/f1-standings.tsx`.
   Move the standings page only once the new season has a result to show.
4. **Tell the waiting list.**
   `scripts/gpp.mjs run seasonReminders:sendPicksOpen '{"season":2027}' --prod --apply`.
   It refuses until the next race open for picks is in that season, sends 100
   at a time, and never writes to an address twice. Run it again while it
   returns `remaining: true`.

## Known gaps

- Between the last race and the day `SEASON_PASS_SEASON` moves, no pass is
  on sale. `billing.isSeasonPassOnSale` is false once a season's final race
  has started, so `/pricing` says the season has finished and the checkout
  route (`server/routes/api/paddle/checkout.post.ts`) refuses. Selling next
  season's pass earlier means doing step 2 above earlier: the query answers
  true as soon as that season has a race seeded.
- `calendar2027.ts` and the `/f1-2027-calendar` page are named for one season.
