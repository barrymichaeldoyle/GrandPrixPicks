/**
 * Season picks (a pre-season prediction of the drivers' championship) and
 * default picks (a player's standing weekend pick), keyed by season.
 *
 * Behaviour lives in `apps/backend/convex/seasonPicks.ts` and
 * `apps/backend/convex/defaultPicks.ts`; `docs/season-picks.md` describes it.
 */

/**
 * When season picks and default picks are announced to players, or null while
 * they are not. **This is the switch, and it is thrown by hand**: set it to a
 * time (now, or a moment to come) and push. Nothing turns them on by the date
 * alone, because the season's work may not be ready on the day its season
 * picks open. For 2027 it was thrown on 22 December 2026.
 *
 * Until it is set and has passed no surface may show or link to either
 * feature: the season picks card on the dashboard, the season picks board on
 * `/leaderboard`, the default picks section in `/settings`, the dashboard's
 * SSR read (`home.getDashboardPageData`), the "season picks are open" copy and
 * light on the off-season gantry, and the two picks-open emails
 * (`seasonPicksOpen:send`, `seasonReminders:sendPicksOpen`), which refuse.
 *
 * Once set it is a time, so every reader compares it with its own clock. A
 * Convex query re-runs when the data it read changes, not when time passes,
 * so a cached server answer can still say "not yet" after the moment; that is
 * why `seasonPicks.getSeasonPicksStatus` returns this time as well, and the
 * mobile app (which never reads this module from its bundle, as a binary only
 * changes with a store release) compares it with the device clock. While it
 * is null that answer carries a time no clock reaches.
 *
 * Web components read it through `useSeasonPicksAnnounced()`
 * (`apps/web/src/lib/seasonPicksFlag.tsx`), whose provider lets tests and
 * stories render either state.
 *
 * Not a gate on the backend's behaviour: default picks still apply from
 * `DEFAULT_PICKS_FIRST_SEASON` regardless, and the "picked by default" marker
 * on picks is shown whenever such a pick exists.
 */
export const SEASON_PICKS_ANNOUNCED_AT: number | null = Date.parse(
  '2026-12-22T00:00:00Z',
);

/**
 * Whether season picks and default picks are announced at `now`. Tests pass
 * `announcedAt` to see the announced state while the switch is off.
 */
export function seasonPicksAnnounced(
  now: number,
  announcedAt: number | null = SEASON_PICKS_ANNOUNCED_AT,
): boolean {
  return announcedAt !== null && now >= announcedAt;
}

/**
 * When each season's season picks freeze, as an ISO timestamp (UTC).
 *
 * Before pre-season testing, because testing is the first time anyone sees the
 * new cars run: a prediction made after it is made with information a
 * prediction made over the winter did not have. 2027 testing is 24-27 February in
 * Bahrain, so the lock is the start of its first day. A season missing from
 * this map has no season picks at all: saving is refused.
 */
const SEASON_PICKS_LOCK_AT: Readonly<Record<number, string>> = {
  2027: '2027-02-24T00:00:00Z',
};

/**
 * When each season's season picks open for saving, as an ISO timestamp (UTC).
 *
 * 2027 opened on 22 December 2026, as soon as all 22 seats were settled, so
 * the season recap and the landing page could ask for picks instead of an
 * email address. Before it `saveMySeasonPicks` refuses. The landing page's
 * off-season hero shows this date as one of its start lights.
 */
const SEASON_PICKS_OPEN_AT: Readonly<Record<number, string>> = {
  2027: '2026-12-22T00:00:00Z',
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
 * because the feature is built for that season:
 * the final 2026 weekend must lock and score exactly as every 2026 weekend
 * before it did, with no defaults created or applied.
 */
export const DEFAULT_PICKS_FIRST_SEASON = 2027;

/** Whether default picks are created and applied in `season`. */
export function defaultPicksApplyTo(season: number): boolean {
  return season >= DEFAULT_PICKS_FIRST_SEASON;
}
