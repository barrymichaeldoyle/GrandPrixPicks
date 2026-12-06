/**
 * Season picks (a pre-season prediction of the drivers' championship) and
 * default picks (a player's standing weekend pick), keyed by season.
 *
 * Behaviour lives in `apps/backend/convex/seasonPicks.ts` and
 * `apps/backend/convex/defaultPicks.ts`; `docs/season-picks.md` describes it.
 */

/**
 * When season picks and default picks are announced to players: New Year's
 * Day 2027, the moment 2027 season picks open (`SEASON_PICKS_OPEN_AT`).
 *
 * Before it no surface on web may show or link to either feature: the season
 * picks card on the dashboard, the season picks board on `/leaderboard` and
 * the default picks section in `/settings` all check `seasonPicksAnnounced`,
 * and so does the dashboard's SSR read (`home.getDashboardPageData`). From it
 * on they all appear by themselves: nobody has to deploy on the day.
 *
 * It is a time, not a flag, so every reader compares it with its own clock.
 * A Convex query re-runs when the data it read changes, not when time passes,
 * so a cached server answer can still say "not yet" after the moment; that is
 * why `seasonPicks.getSeasonPicksStatus` returns this time as well, and the
 * mobile app (which never reads this module from its bundle, as a binary only
 * changes with a store release) compares it with the device clock.
 *
 * Web components read it through `useSeasonPicksAnnounced()`
 * (`apps/web/src/lib/seasonPicksFlag.tsx`), whose provider lets tests and
 * stories render either state.
 *
 * Not a gate on the backend's behaviour: default picks still apply from
 * `DEFAULT_PICKS_FIRST_SEASON` regardless, and the "picked by default" marker
 * on picks is shown whenever such a pick exists.
 */
export const SEASON_PICKS_ANNOUNCED_AT: number = Date.parse(
  '2027-01-01T00:00:00Z',
);

/** Whether season picks and default picks are announced at `now`. */
export function seasonPicksAnnounced(now: number): boolean {
  return now >= SEASON_PICKS_ANNOUNCED_AT;
}

/**
 * When each season's season picks freeze, as an ISO timestamp (UTC).
 *
 * Before pre-season testing, because testing is the first time anyone sees the
 * new cars run: a prediction made after it is made with information a
 * prediction made in January did not have. 2027 testing is 24-27 February in
 * Bahrain, so the lock is the start of its first day. A season missing from
 * this map has no season picks at all: saving is refused.
 */
const SEASON_PICKS_LOCK_AT: Readonly<Record<number, string>> = {
  2027: '2027-02-24T00:00:00Z',
};

/**
 * When each season's season picks open for saving, as an ISO timestamp (UTC).
 *
 * 2027 opens on New Year's Day, giving players eight weeks before the lock at
 * testing. Before it `saveMySeasonPicks` refuses. The landing page's
 * off-season hero shows this date as one of its start lights.
 */
const SEASON_PICKS_OPEN_AT: Readonly<Record<number, string>> = {
  2027: '2027-01-01T00:00:00Z',
};

/** When a season's season picks open in ms epoch, or null if it has none. */
export function seasonPicksOpenAt(season: number): number | null {
  const iso = SEASON_PICKS_OPEN_AT[season];
  return iso === undefined ? null : Date.parse(iso);
}

/**
 * When a season's weekend picks open: the moment its season picks lock.
 *
 * A player is never choosing between a season prediction and round 1 at the
 * same time, so round 1 (and with it every weekend of the season) only opens
 * once season picks have locked at the start of testing. A season with no
 * season picks has no such gate (null): its weekends open as soon as they are
 * the next race.
 */
export function weekendPicksOpenAt(season: number): number | null {
  return seasonPicksLockAt(season);
}

/** The lock for a season's season picks in ms epoch, or null if it has none. */
export function seasonPicksLockAt(season: number): number | null {
  const iso = SEASON_PICKS_LOCK_AT[season];
  return iso === undefined ? null : Date.parse(iso);
}

/** Seasons with season picks, oldest first. */
export function seasonPicksSeasons(): number[] {
  return Object.keys(SEASON_PICKS_LOCK_AT)
    .map(Number)
    .sort((a, b) => a - b);
}

/**
 * The season a caller means when it names none: the earliest season whose
 * season picks are still open, else the latest one that has them. Null when no
 * season has season picks.
 */
export function defaultSeasonPicksSeason(now: number): number | null {
  const seasons = seasonPicksSeasons();
  const open = seasons.find((season) => (seasonPicksLockAt(season) ?? 0) > now);
  return open ?? seasons[seasons.length - 1] ?? null;
}

/**
 * The first season default picks exist in.
 *
 * Everything about default picks (creating one from a player's first weekend
 * pick, writing it into a session at its lock) checks this first. It is 2027
 * because the feature is built for that season and announced in January 2027:
 * the final 2026 weekend must lock and score exactly as every 2026 weekend
 * before it did, with no defaults created or applied.
 */
export const DEFAULT_PICKS_FIRST_SEASON = 2027;

/** Whether default picks are created and applied in `season`. */
export function defaultPicksApplyTo(season: number): boolean {
  return season >= DEFAULT_PICKS_FIRST_SEASON;
}
