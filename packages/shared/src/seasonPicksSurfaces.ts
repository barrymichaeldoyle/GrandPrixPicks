/**
 * Season picks surfaces both apps render the same way: the card's placement
 * on web's dashboard and mobile's Home, the board's status line and the Top 5
 * heading. Apart from `seasonPicks.ts`, which the web client entry already
 * carries, so these load only with the surfaces that use them.
 */

/** The heading season picks give their Top 5, on every surface. */
export const SEASON_PICKS_TOP5_TITLE = 'Championship Top 5';

/**
 * Where the season picks card sits on web's dashboard and mobile's Home:
 * while picks are open it leads, ahead of the weekend or the finished season;
 * once locked, a player who made picks reads them under the lead card until
 * the new season's first weekend, after which the board is where they live.
 * Null: no card.
 *
 * `locked` is the caller's clock-based answer (a Convex query re-runs on data
 * changes, not on the passage of time), so a page left open across the lock
 * moves the card the moment the card itself turns read-only.
 */
export function seasonPicksCardPlacement({
  mine,
  locked,
  weekendRace,
}: {
  /** `seasonPicks.getMySeasonPicks`; null or undefined: no card. */
  mine: { season: number; picks: unknown } | null | undefined;
  locked: boolean;
  /** The race on the weekend card; null when there is none. */
  weekendRace: { season: number; round: number } | null | undefined;
}): 'lead' | 'follow' | null {
  if (!mine) {
    return null;
  }
  if (!locked) {
    return 'lead';
  }
  if (mine.picks == null) {
    return null;
  }
  if (
    weekendRace == null ||
    (weekendRace.season === mine.season && weekendRace.round <= 1)
  ) {
    return 'follow';
  }
  return null;
}

/** The season picks board's status line. */
export function seasonPicksBoardStatus(board: {
  season: number;
  hasResults: boolean;
  isFinal: boolean;
  roundsScored: number;
  roundsTotal: number;
}): string {
  if (!board.hasResults) {
    return `Scored from the first ${board.season} race`;
  }
  if (board.isFinal) {
    return 'Final';
  }
  return `As it stands after ${board.roundsScored} of ${board.roundsTotal} rounds`;
}
