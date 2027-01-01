/**
 * The declared grid season picks and default picks are made from
 * (`seasonPicks.getSeasonPicksGrid`), shaped for the duel components both apps
 * already have. Generic over the id type so web keeps its Convex `Id` brands.
 */

import { followedH2HPick, impliedH2HWinner } from './h2hInference';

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

/**
 * The team-mate picks an editor shows: taps first, then what was saved, then
 * what the Top 5 answers (`impliedH2HWinner`).
 *
 * Derived from the current Top 5 rather than copied into state, so going back
 * and changing it moves the picks it answers. A saved pick moves only if it
 * agreed with the Top 5 it was saved with (`followedH2HPick`); a hedge stays.
 * `inferredTeams` are the ones the Top 5 is answering now.
 */
export function deriveTeamSelections<Id extends string>({
  matchups,
  topFive,
  tapped,
  saved,
  savedTopFive,
}: {
  matchups: ReadonlyArray<{
    team: string;
    driver1: { _id: Id };
    driver2: { _id: Id };
  }>;
  topFive: ReadonlyArray<Id>;
  /** Picks made by hand since the editor opened. */
  tapped: Readonly<Record<string, Id | undefined>>;
  /** Picks the editor opened with, and the Top 5 they came with. */
  saved: Readonly<Record<string, Id | undefined>>;
  savedTopFive: ReadonlyArray<Id>;
}): { selections: Record<string, Id>; inferredTeams: Set<string> } {
  const selections: Record<string, Id> = {};
  const inferredTeams = new Set<string>();
  for (const { team, driver1, driver2 } of matchups) {
    const savedPick = saved[team];
    const own = tapped[team];
    if (own) {
      selections[team] = own;
      continue;
    }
    const fromTopFive = savedPick
      ? followedH2HPick({
          driver1Id: driver1._id,
          driver2Id: driver2._id,
          savedWinnerId: savedPick,
          previousTopFive: savedTopFive,
          nextTopFive: topFive,
        })
      : impliedH2HWinner(driver1._id, driver2._id, topFive);
    if (fromTopFive) {
      selections[team] = fromTopFive;
      inferredTeams.add(team);
    } else if (savedPick) {
      selections[team] = savedPick;
    }
  }
  return { selections, inferredTeams };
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
