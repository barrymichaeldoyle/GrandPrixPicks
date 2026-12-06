/**
 * The declared grid season picks and default picks are made from
 * (`seasonPicks.getSeasonPicksGrid`), shaped for the duel components both apps
 * already have. Generic over the id type so web keeps its Convex `Id` brands.
 */

type GridDriver = {
  _id: string;
  code: string;
  displayName: string;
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
 * default picks reuse the weekend's duel grid as it is. Those components only
 * use `_id` as a key for selections and React, never to read a row, which is
 * why the team name serves. A team missing a driver is skipped.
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
export function selectionsByTeam<Id extends string>(
  picks: ReadonlyArray<{ team: string; driverId: Id }>,
): Record<string, Id> {
  return Object.fromEntries(picks.map((pick) => [pick.team, pick.driverId]));
}

/** A tap on a duel: the driver, or the team left out on a second tap. */
export function toggleTeamSelection<
  S extends Readonly<Record<string, string | undefined>>,
>(selections: S, team: string, driverId: NonNullable<S[string]>): S {
  const next: Record<string, string | undefined> = { ...selections };
  if (next[team] === driverId) {
    delete next[team];
  } else {
    next[team] = driverId;
  }
  return next as S;
}

/** Selections back to what the save mutations take, in grid order. */
export function teamChoices<Id extends string = string>(
  grid: { teams: ReadonlyArray<{ team: string }> },
  selections: Readonly<Record<string, string | undefined>>,
): Array<{ team: string; driverId: Id }> {
  return grid.teams.flatMap(({ team }) => {
    const driverId = selections[team];
    return driverId ? [{ team, driverId: driverId as Id }] : [];
  });
}
