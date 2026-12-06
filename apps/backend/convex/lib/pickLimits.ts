/**
 * Bounds for `.take()` reads over picks and duels, declared once so every
 * module reading the same rows takes the same number.
 */

/**
 * Pairings on track in a single round: one per team, so this bounds a race's
 * duel grid and everything derived from it.
 */
export const MAX_H2H_MATCHUPS = 16;

/**
 * Matchup ROWS in a season, which is a different number: every mid-season
 * driver swap retires a pairing and opens another, so the table grows over the
 * year even though a round still only has one pairing per team. Season-wide
 * reads must take this many or a `.take()` would truncate real pairings before
 * the round filter ever sees them.
 */
export const MAX_MATCHUP_ROWS_PER_SEASON = 48;

const MAX_SESSIONS_PER_WEEKEND = 4;

/** One H2H pick per duel per session. */
export const MAX_H2H_PREDICTIONS_PER_RACE =
  MAX_H2H_MATCHUPS * MAX_SESSIONS_PER_WEEKEND;

/**
 * Top 5 rows one player can hold for a weekend: at most one per session (four),
 * read with headroom.
 */
export const MAX_TOP5_PREDICTIONS_PER_RACE = 8;
