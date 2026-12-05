import type { SessionType } from '@/lib/sessions';

/**
 * A weekend's Top 5 picks without the sessions a lock filled from the
 * player's default picks (`docs/season-picks.md`), for every check that asks
 * "has this player picked". Those picks are scored, but the player did not
 * make them, so they must not hide a prompt to pick or count as a weekend
 * entered.
 *
 * Takes `predictions.myWeekendPredictions`' answer as it is; no default rows
 * exist before 2027, so until then this returns the same picks it was given.
 */
export function ownTop5BySession<T>(
  weekend:
    | {
        predictions: Partial<Record<SessionType, T | null>>;
        defaultSessions?: readonly SessionType[];
      }
    | null
    | undefined,
): Partial<Record<SessionType, T | null>> {
  if (!weekend) {
    return {};
  }
  const defaults = weekend.defaultSessions ?? [];
  if (defaults.length === 0) {
    return weekend.predictions;
  }
  return Object.fromEntries(
    Object.entries(weekend.predictions).map(([session, picks]) => [
      session,
      defaults.includes(session as SessionType) ? null : picks,
    ]),
  ) as Partial<Record<SessionType, T | null>>;
}
