/**
 * Season picks (a pre-season prediction of the drivers' championship) and
 * default picks (a player's standing weekend pick), keyed by season.
 *
 * Behaviour lives in `apps/backend/convex/seasonPicks.ts` and
 * `apps/backend/convex/defaultPicks.ts`; `docs/season-picks.md` describes it.
 */

/**
 * Whether season picks and default picks are announced to players.
 *
 * Off until the January 2027 announcement email. While it is off no surface
 * on web may show or link to either feature: the season picks card on the
 * dashboard, the season picks board on `/leaderboard` and the default picks
 * section in `/settings` all check it, and so does the dashboard's SSR read
 * (`home.getDashboardPageData`), so flag-off costs no extra query. Flipping it
 * is the one-line launch change; `docs/season-picks.md` lists what else
 * happens that day.
 *
 * The mobile app must never read it: it has no over-the-air updates, so a
 * value compiled into a binary only changes with an App Store release. It
 * asks `seasonPicks.getSeasonPicksStatus`, which returns this value from the
 * deployed backend.
 *
 * Web components read it through `useSeasonPicksAnnounced()`
 * (`apps/web/src/lib/seasonPicksFlag.tsx`), whose provider lets tests and
 * stories render the announced state without changing this value.
 *
 * Not a gate on the backend's behaviour: default picks still apply from
 * `DEFAULT_PICKS_FIRST_SEASON` regardless, and the "picked by default" marker
 * on picks is shown whenever such a pick exists.
 */
export const SEASON_PICKS_ANNOUNCED: boolean = false;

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
