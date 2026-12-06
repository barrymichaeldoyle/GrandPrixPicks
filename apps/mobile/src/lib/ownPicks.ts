import type { SessionType } from '@grandprixpicks/shared/sessions';

/**
 * Picks a session's lock wrote from the player's default picks
 * (`docs/season-picks.md`, "Applied at the lock") are scored like any pick,
 * but the player did not make them. These helpers keep them out of every
 * "has this player picked" decision on mobile, the way web's
 * `lib/ownPicks.ts` and the backend's `lib/ownPicks.ts` do.
 *
 * No default is applied before 2027, so until then each returns what it was
 * given.
 */

type BySession<T> = Partial<Record<SessionType, T | null>>;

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
): { top5: boolean; h2h: boolean } {
  return {
    top5: top5Sessions?.includes(session) ?? false,
    h2h: h2hSessions?.includes(session) ?? false,
  };
}

export const DEFAULT_PICKS_USED_LINE =
  'Your default picks were used. Points land once the results are published.';

/**
 * The line under a locked, unscored session whose picks came from default
 * picks, as web's dashboard (`DashboardPicksSummary`) prints it. Null
 * otherwise: mobile's card has no "Locked in" line for picks the player made.
 */
export function defaultPicksSessionLine({
  editable,
  hasResult,
  hasCard,
  defaultApplied,
}: {
  editable: boolean;
  hasResult: boolean;
  hasCard: boolean;
  defaultApplied: { top5: boolean; h2h: boolean } | undefined;
}): string | null {
  if (editable || hasResult || !hasCard) {
    return null;
  }
  return defaultApplied?.top5 || defaultApplied?.h2h
    ? DEFAULT_PICKS_USED_LINE
    : null;
}
