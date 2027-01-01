import { describe, expect, it } from 'vitest';

import {
  deriveTeamSelections,
  gridAsMatchups,
  selectionsByTeam,
  teamChoices,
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

  it('skips a team cleared to undefined', () => {
    expect(teamChoices(grid, { McLaren: undefined, Ferrari: 'LEC' })).toEqual([
      { team: 'Ferrari', driverId: 'LEC' },
    ]);
  });
});

describe('deriveTeamSelections', () => {
  const matchups = [
    { team: 'McLaren', driver1: { _id: 'NOR' }, driver2: { _id: 'PIA' } },
    { team: 'Ferrari', driver1: { _id: 'LEC' }, driver2: { _id: 'HAM' } },
    { team: 'Williams', driver1: { _id: 'ALB' }, driver2: { _id: 'SAI' } },
  ];
  const empty = { tapped: {}, saved: {}, savedTopFive: [] };

  it('fills in the teams the Top 5 answers and leaves the rest open', () => {
    const result = deriveTeamSelections({
      ...empty,
      matchups,
      topFive: ['PIA', 'NOR', 'HAM'],
    });
    expect(result.selections).toEqual({ McLaren: 'PIA', Ferrari: 'HAM' });
    expect([...result.inferredTeams]).toEqual(['McLaren', 'Ferrari']);
  });

  it('keeps a tap over the Top 5', () => {
    const result = deriveTeamSelections({
      ...empty,
      matchups,
      topFive: ['PIA', 'NOR'],
      tapped: { McLaren: 'NOR' },
    });
    expect(result.selections).toEqual({ McLaren: 'NOR' });
    expect(result.inferredTeams.size).toBe(0);
  });

  it('moves a saved pick with the Top 5 it agreed with, never a hedge', () => {
    const result = deriveTeamSelections({
      matchups,
      tapped: {},
      // McLaren agreed with the saved Top 5; Ferrari went against it.
      saved: { McLaren: 'NOR', Ferrari: 'HAM', Williams: 'SAI' },
      savedTopFive: ['NOR', 'PIA', 'LEC'],
      topFive: ['PIA', 'NOR', 'LEC'],
    });
    expect(result.selections).toEqual({
      McLaren: 'PIA',
      Ferrari: 'HAM',
      Williams: 'SAI',
    });
    expect([...result.inferredTeams]).toEqual(['McLaren']);
  });

  it('keeps a saved pick when the Top 5 stops answering it', () => {
    const result = deriveTeamSelections({
      matchups,
      tapped: {},
      saved: { Ferrari: 'LEC' },
      savedTopFive: ['LEC'],
      topFive: ['NOR'],
    });
    expect(result.selections.Ferrari).toBe('LEC');
  });
});
