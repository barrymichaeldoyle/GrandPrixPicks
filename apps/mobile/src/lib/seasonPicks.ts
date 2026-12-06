/**
 * Season picks and default picks on mobile (`docs/season-picks.md`).
 *
 * Every surface is gated on the backend's answer
 * (`seasonPicks.getSeasonPicksStatus`), never on `SEASON_PICKS_ANNOUNCED_AT`
 * from the bundle: a value compiled into a binary only changes with a store
 * release. The answer carries the announcement time as well, compared here
 * with the device clock, because a cached query does not move with time.
 */

import { SEASON_PICKS_TOP5_TITLE } from '@grandprixpicks/shared/seasonPicksSurfaces';

export type SeasonPicksStatus = {
  announced: boolean;
  announcedAt: number;
  season: number | null;
  lockAt: number | null;
  isLocked: boolean;
};

/**
 * Whether the announced surfaces may render. False while the status is
 * loading, unannounced, or for a guest: nothing shows and no space is kept.
 */
export function seasonPicksAnnounced(
  status: SeasonPicksStatus | null | undefined,
  isSignedIn: boolean,
  now: number,
): boolean {
  return Boolean(
    isSignedIn && status && (status.announced || now >= status.announcedAt),
  );
}

/**
 * Whether season picks are locked. The server's answer was right when the
 * query ran; the device clock catches a lock that landed since (a Convex query
 * re-runs on data changes, not on the passage of time). Saving stays the
 * server's call either way.
 */
export function seasonPicksLocked(
  status: { lockAt: number | null; isLocked: boolean },
  now: number,
): boolean {
  return status.isLocked || (status.lockAt !== null && now >= status.lockAt);
}

/**
 * Whether the Leaderboard offers the "Season picks" view: once announced and
 * locked. Before the lock nobody's picks are public, so it would be an empty
 * board.
 */
export function seasonPicksBoardVisible(
  status: SeasonPicksStatus | null | undefined,
  now: number,
): boolean {
  return Boolean(
    status &&
    (status.announced || now >= status.announcedAt) &&
    status.season !== null &&
    seasonPicksLocked(status, now),
  );
}

/**
 * What VoiceOver reads for a season picks board row. Rank and points are
 * null until the season's first result.
 */
export function seasonPicksRowLabel(entry: {
  rank: number | null;
  name: string;
  points: number | null;
  isViewer: boolean;
  topFiveCodes: ReadonlyArray<string>;
}): string {
  return [
    entry.rank === null ? null : `Rank ${entry.rank}`,
    entry.isViewer ? `${entry.name}, you` : entry.name,
    entry.topFiveCodes.length > 0
      ? `${SEASON_PICKS_TOP5_TITLE}: ${entry.topFiveCodes.join(', ')}`
      : null,
    entry.points === null
      ? null
      : `${entry.points} ${entry.points === 1 ? 'point' : 'points'}`,
  ]
    .filter(Boolean)
    .join('. ');
}
