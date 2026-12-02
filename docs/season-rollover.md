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
2. **Session times.** `F1_RACES_2026` in `apps/backend/convex/seed.ts` is the
   shape to copy: every session of every round as a UTC timestamp. The
   calendar in `calendar2027.ts` has race dates only, so this waits on F1
   publishing session times.
3. **The grid.** Declare the new season's pairings beside
   `TEAMMATE_PAIRINGS_2026` in `packages/shared/src/teams.ts`. Round-scoped
   helpers there (`pairingsForRound`, `currentPairings`,
   `driverStintsForSeason`, `roundsWithSeatMoves`) read the 2026 list and
   need a season before a second list exists. `seatMovesForRound` already
   takes one, and `LINEUP_SEASON` is the season the list describes.
   `seed.ts` writes `season: 2026` on races, stints and matchups; the new
   seeders need their own season.
4. **Circuits.** Every round of `calendar2027.ts` resolves to a circuit and a
   flag (`calendar2027.test.ts`). A new venue needs an entry in
   `packages/shared/src/circuits.ts` and `raceCountries.ts`.

## On the day picks open

1. Seed races, drivers, stints and matchups for the new season, on dev first.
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

- Selling stops nowhere on its own: between the last race and the day the
  constant moves, `/pricing` still sells the finished season's pass.
- `calendar2027.ts` and the `/f1-2027-calendar` page are named for one season.
