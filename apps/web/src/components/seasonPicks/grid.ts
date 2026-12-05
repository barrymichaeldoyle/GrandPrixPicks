import type { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import type { FunctionReturnType } from 'convex/server';

import type { H2HMatchup } from '@/components/H2HMatchupGrid';

/** `seasonPicks.getSeasonPicksGrid`: the declared grid a season is picked from. */
export type SeasonGrid = FunctionReturnType<
  typeof api.seasonPicks.getSeasonPicksGrid
>;

/** What the save mutations take for one team's duel. */
export type TeamChoice = { team: string; driverId: Id<'drivers'> };

/** One duel pick per team, by team name. */
export type TeamSelections = Record<string, Id<'drivers'> | undefined>;

/**
 * The grid's teams as the duel components' matchups, so season picks and
 * default picks reuse `H2HMatchupGrid` and `H2HPicksBar` as they are.
 *
 * There are no `h2hMatchups` rows for a season that has not been seeded, so
 * each matchup is keyed by its team name instead. Those components only use
 * `_id` as a key for selections and React, never to read a row, which is what
 * makes the cast safe. Selections passed alongside are keyed by team.
 */
export function gridAsMatchups(grid: SeasonGrid): H2HMatchup[] {
  const byId = new Map(grid.drivers.map((driver) => [driver._id, driver]));
  return grid.teams.flatMap(({ team, driver1Id, driver2Id }) => {
    const driver1 = byId.get(driver1Id);
    const driver2 = byId.get(driver2Id);
    return driver1 && driver2
      ? [{ _id: team as Id<'h2hMatchups'>, team, driver1, driver2 }]
      : [];
  });
}

/** Stored `{ team, driverId }` picks as selections keyed by team. */
export function selectionsByTeam(
  picks: readonly { team: string; driverId: Id<'drivers'> }[],
): TeamSelections {
  return Object.fromEntries(picks.map((pick) => [pick.team, pick.driverId]));
}

/** Selections back to what the save mutations take, in grid order. */
export function teamChoices(
  grid: SeasonGrid,
  selections: TeamSelections,
): TeamChoice[] {
  return grid.teams.flatMap(({ team }) => {
    const driverId = selections[team];
    return driverId ? [{ team, driverId }] : [];
  });
}
