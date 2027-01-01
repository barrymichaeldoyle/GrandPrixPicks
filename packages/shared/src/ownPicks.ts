import type { SessionType } from './sessions';

/**
 * Picks a session's lock wrote from the player's default picks
 * (`docs/season-picks.md`, "Applied at the lock") are scored like any pick,
 * but the player did not make them. These helpers keep them out of every
 * "has this player picked" decision on web and mobile, the way the backend's
 * `lib/ownPicks.ts` does.
 *
 * No default is applied before `DEFAULT_PICKS_FIRST_SEASON`, so until then
 * each returns what it was given.
 */

type BySession<T> = Partial<Record<SessionType, T | null>>;

/** Which halves of one session's picks a lock wrote from default picks. */
export type DefaultApplied = { top5: boolean; h2h: boolean };

/**
 * The picks without the sessions listed in `defaultSessions`.
 *
 * Takes `predictions.myWeekendPredictions().predictions` with its
 * `defaultSessions`, or `h2h.myH2HPredictionsForRace` with the `h2h` list of
 * `defaultPicks.getMyDefaultAppliedForRace`.
 */
export function withoutDefaultSessions<T>(
  bySession: BySession<T> | null | undefined,
  defaultSessions: ReadonlyArray<SessionType> | null | undefined,
): BySession<T> {
  if (!bySession) {
    return {};
  }
  if (!defaultSessions || defaultSessions.length === 0) {
    return bySession;
  }
  const own: BySession<T> = {};
  for (const [session, picks] of Object.entries(bySession) as Array<
    [SessionType, T | null]
  >) {
    own[session] = defaultSessions.includes(session) ? null : picks;
  }
  return own;
}

/** Whether any session holds picks. */
export function hasAnySessionPicks<T>(
  bySession: BySession<T> | null | undefined,
): boolean {
  return Object.values(bySession ?? {}).some((picks) => picks != null);
}

/** Which half of one session's picks a lock wrote from default picks. */
export function defaultAppliedForSession(
  session: SessionType,
  top5Sessions: ReadonlyArray<SessionType> | null | undefined,
  h2hSessions: ReadonlyArray<SessionType> | null | undefined,
): DefaultApplied {
  return {
    top5: top5Sessions?.includes(session) ?? false,
    h2h: h2hSessions?.includes(session) ?? false,
  };
}

/** Under a locked, unscored session whose Top 5 came from default picks. */
export const DEFAULT_PICKS_USED_LINE =
  'Your default picks were used. Points land once the results are published.';

/** The same place, when the Top 5 is the player's own and only duels were filled. */
export const TEAMMATES_FILLED_LINE =
  'We filled in your team-mate picks. Points land once the results are published.';

/** What a lock did to a session, or null when the player made every pick. */
export function defaultAppliedLine(
  applied: DefaultApplied | null | undefined,
): string | null {
  if (applied?.top5) {
    return DEFAULT_PICKS_USED_LINE;
  }
  return applied?.h2h ? TEAMMATES_FILLED_LINE : null;
}
