import type { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { gridAsMatchups as teamMatchups } from '@grandprixpicks/shared/seasonPicksGrid';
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
 * The shared `gridAsMatchups` typed as the web duel components' matchups.
 *
 * There are no `h2hMatchups` rows for a season that has not been seeded, so
 * each matchup is keyed by its team name instead. Those components only use
 * `_id` as a key for selections and React, never to read a row, which is what
 * makes the cast safe. Selections passed alongside are keyed by team.
 */
export function gridAsMatchups(grid: SeasonGrid): H2HMatchup[] {
  return teamMatchups(grid).map((matchup) => ({
    ...matchup,
    _id: matchup._id as Id<'h2hMatchups'>,
  }));
}
