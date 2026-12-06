import { describe, expect, it } from 'vitest';

import {
  gridAsMatchups,
  selectionsByTeam,
  teamChoices,
  toggleTeamSelection,
} from './seasonPicksGrid';

function driver(id: string) {
  return { _id: id, code: id, displayName: id };
}

describe('grid helpers', () => {
  const grid = {
    teams: [
      { team: 'McLaren', driver1Id: 'NOR', driver2Id: 'PIA' },
      { team: 'Ferrari', driver1Id: 'LEC', driver2Id: 'HAM' },
      { team: 'Ghost', driver1Id: 'X', driver2Id: 'Y' },
    ],
    drivers: ['NOR', 'PIA', 'LEC', 'HAM'].map(driver),
  };

  it('keys a duel by team and skips a team missing a driver', () => {
    expect(gridAsMatchups(grid).map((m) => [m._id, m.driver1._id])).toEqual([
      ['McLaren', 'NOR'],
      ['Ferrari', 'LEC'],
    ]);
  });

  it('round-trips selections in grid order', () => {
    const selections = selectionsByTeam([
      { team: 'Ferrari', driverId: 'HAM' },
      { team: 'McLaren', driverId: 'PIA' },
    ]);
    expect(teamChoices(grid, selections)).toEqual([
      { team: 'McLaren', driverId: 'PIA' },
      { team: 'Ferrari', driverId: 'HAM' },
    ]);
  });

  it('leaves a team out on a second tap', () => {
    const once = toggleTeamSelection({}, 'McLaren', 'NOR');
    expect(once).toEqual({ McLaren: 'NOR' });
    expect(toggleTeamSelection(once, 'McLaren', 'PIA')).toEqual({
      McLaren: 'PIA',
    });
    expect(toggleTeamSelection(once, 'McLaren', 'NOR')).toEqual({});
  });

  it('skips a team cleared to undefined', () => {
    expect(teamChoices(grid, { McLaren: undefined, Ferrari: 'LEC' })).toEqual([
      { team: 'Ferrari', driverId: 'LEC' },
    ]);
  });
});
