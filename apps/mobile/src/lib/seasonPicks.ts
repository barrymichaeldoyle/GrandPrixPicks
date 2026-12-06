/**
 * Season picks and default picks on mobile (`docs/season-picks.md`).
 *
 * Every surface is gated on the backend's answer
 * (`seasonPicks.getSeasonPicksStatus`), never on `SEASON_PICKS_ANNOUNCED`
 * from the bundle: the app has no over-the-air updates, so a constant compiled
 * in could only change with an App Store release. The backend deploys with the
 * push that flips the constant.
 */

export type SeasonPicksStatus = {
  announced: boolean;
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
): boolean {
  return Boolean(isSignedIn && status?.announced);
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
    status?.announced &&
    status.season !== null &&
    seasonPicksLocked(status, now),
  );
}

/**
 * Where Home shows the season picks card, as web's dashboard decides it
 * (`DashboardPage`): while picks are open it leads, ahead of the weekend or
 * the finished season; once locked, a player who made picks reads them under
 * the lead card until the new season's first weekend, after which the board
 * is where they live. Null: no card.
 */
export function seasonPicksCardPlacement({
  mine,
  now,
  weekendRace,
}: {
  mine:
    | { season: number; lockAt: number; isLocked: boolean; hasPicks: boolean }
    | null
    | undefined;
  now: number;
  /** The race on the weekend card; null when there is none. */
  weekendRace: { season: number; round: number } | null;
}): 'lead' | 'follow' | null {
  if (!mine) {
    return null;
  }
  if (!seasonPicksLocked(mine, now)) {
    return 'lead';
  }
  if (!mine.hasPicks) {
    return null;
  }
  if (
    weekendRace === null ||
    (weekendRace.season === mine.season && weekendRace.round <= 1)
  ) {
    return 'follow';
  }
  return null;
}

/** The board's status line, as web's `SeasonPicksBoard` prints it. */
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

// ───────────────────────── The grid as duel matchups ─────────────────────────

type GridDriver = {
  _id: string;
  code: string;
  displayName: string;
  number?: number | null;
  team?: string | null;
  nationality?: string | null;
};

export type SeasonGridLike<D extends GridDriver = GridDriver> = {
  teams: ReadonlyArray<{ team: string; driver1Id: string; driver2Id: string }>;
  drivers: ReadonlyArray<D>;
};

/** One duel per team, keyed by team name (there are no `h2hMatchups` rows). */
export type TeamMatchup<D extends GridDriver = GridDriver> = {
  _id: string;
  team: string;
  driver1: D;
  driver2: D;
};

/**
 * The grid's teams as the duel components' matchups, so season picks and
 * default picks reuse `H2HMatchupGrid` and `H2HPicksBar` as they are. Those
 * components only use `_id` as a key, which is why the team name serves.
 */
export function gridAsMatchups<D extends GridDriver>(
  grid: SeasonGridLike<D>,
): TeamMatchup<D>[] {
  const byId = new Map(grid.drivers.map((driver) => [driver._id, driver]));
  return grid.teams.flatMap(({ team, driver1Id, driver2Id }) => {
    const driver1 = byId.get(driver1Id);
    const driver2 = byId.get(driver2Id);
    return driver1 && driver2 ? [{ _id: team, team, driver1, driver2 }] : [];
  });
}

/** Stored `{ team, driverId }` picks as selections keyed by team. */
export function selectionsByTeam(
  picks: ReadonlyArray<{ team: string; driverId: string }>,
): Record<string, string> {
  return Object.fromEntries(picks.map((pick) => [pick.team, pick.driverId]));
}

/** A tap on a duel: the driver, or the team left out on a second tap. */
export function toggleTeamSelection(
  selections: Record<string, string>,
  team: string,
  driverId: string,
): Record<string, string> {
  const next = { ...selections };
  if (next[team] === driverId) {
    delete next[team];
  } else {
    next[team] = driverId;
  }
  return next;
}

/** Selections back to what the save mutations take, in grid order. */
export function teamChoices<Id extends string>(
  grid: { teams: ReadonlyArray<{ team: string }> },
  selections: Record<string, string>,
): Array<{ team: string; driverId: Id }> {
  return grid.teams.flatMap(({ team }) => {
    const driverId = selections[team];
    return driverId ? [{ team, driverId: driverId as Id }] : [];
  });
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
      ? `Championship Top 5: ${entry.topFiveCodes.join(', ')}`
      : null,
    entry.points === null
      ? null
      : `${entry.points} ${entry.points === 1 ? 'point' : 'points'}`,
  ]
    .filter(Boolean)
    .join('. ');
}
