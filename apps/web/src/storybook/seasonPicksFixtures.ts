import type { Id } from '@convex-generated/dataModel';
import { seasonPicksLockAt } from '@grandprixpicks/shared/seasonPicks';

import type { SeasonGrid } from '@/components/seasonPicks/grid';

import { mockDrivers } from './fixtures';

/**
 * A season picks grid built from the Storybook driver fixtures, for the
 * season picks and default picks stories and tests. Eleven pairings, so it
 * has the shape of a real grid; it is not the declared 2027 line-up.
 */
const PAIRS: [string, keyof typeof mockDrivers, keyof typeof mockDrivers][] = [
  ['McLaren', 'NOR', 'PIA'],
  ['Ferrari', 'LEC', 'HAM'],
  ['Red Bull Racing', 'VER', 'TSU'],
  ['Mercedes', 'RUS', 'ANT'],
  ['Aston Martin', 'ALO', 'STR'],
  ['Alpine', 'GAS', 'DOO'],
  ['Williams', 'ALB', 'SAI'],
  ['Racing Bulls', 'LAW', 'HAD'],
  ['Audi', 'HUL', 'BOR'],
  ['Haas', 'OCO', 'BEA'],
  ['Cadillac', 'BOT', 'PER'],
];

export function seasonGridFixture(season = 2027): SeasonGrid {
  return {
    season,
    teams: PAIRS.map(([team, a, b]) => ({
      team,
      driver1Id: mockDrivers[a]._id,
      driver2Id: mockDrivers[b]._id,
    })),
    drivers: PAIRS.flatMap(([team, a, b]) => [
      { ...mockDrivers[a], team },
      { ...mockDrivers[b], team },
    ]),
  };
}

export const SEASON_PICKS_TOP_FIVE: Id<'drivers'>[] = [
  mockDrivers.NOR._id,
  mockDrivers.VER._id,
  mockDrivers.LEC._id,
  mockDrivers.PIA._id,
  mockDrivers.RUS._id,
];

export const SEASON_PICKS_TEAMMATES = [
  {
    team: 'McLaren',
    driverId: mockDrivers.NOR._id,
    teammateId: mockDrivers.PIA._id,
  },
  {
    team: 'Ferrari',
    driverId: mockDrivers.LEC._id,
    teammateId: mockDrivers.HAM._id,
  },
  {
    team: 'Mercedes',
    driverId: mockDrivers.RUS._id,
    teammateId: mockDrivers.ANT._id,
  },
  {
    team: 'Williams',
    driverId: mockDrivers.SAI._id,
    teammateId: mockDrivers.ALB._id,
  },
];

export const SEASON_PICKS_LOCK_AT_2027 = seasonPicksLockAt(2027)!;
