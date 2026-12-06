import { describe, expect, it } from 'vitest';

import {
  gridAsMatchups,
  seasonPicksAnnounced,
  seasonPicksBoardStatus,
  seasonPicksBoardVisible,
  seasonPicksCardPlacement,
  seasonPicksLocked,
  seasonPicksRowLabel,
  selectionsByTeam,
  teamChoices,
  toggleTeamSelection,
} from './seasonPicks';

const LOCK = Date.UTC(2027, 1, 24);
const BEFORE = LOCK - 1;

const announced = {
  announced: true,
  season: 2027,
  lockAt: LOCK,
  isLocked: false,
};
const unannounced = {
  announced: false,
  season: null,
  lockAt: null,
  isLocked: false,
};

describe('seasonPicksAnnounced', () => {
  it('shows nothing while loading, unannounced or signed out', () => {
    expect(seasonPicksAnnounced(undefined, true)).toBe(false);
    expect(seasonPicksAnnounced(null, true)).toBe(false);
    expect(seasonPicksAnnounced(unannounced, true)).toBe(false);
    expect(seasonPicksAnnounced(announced, false)).toBe(false);
  });

  it('shows the surfaces once the server says announced', () => {
    expect(seasonPicksAnnounced(announced, true)).toBe(true);
  });
});

describe('seasonPicksLocked', () => {
  it('takes the server answer or the device clock, whichever says locked', () => {
    expect(seasonPicksLocked(announced, BEFORE)).toBe(false);
    expect(seasonPicksLocked(announced, LOCK)).toBe(true);
    expect(seasonPicksLocked({ ...announced, isLocked: true }, BEFORE)).toBe(
      true,
    );
    expect(seasonPicksLocked(unannounced, LOCK)).toBe(false);
  });
});

describe('seasonPicksBoardVisible', () => {
  it('only once announced and locked', () => {
    expect(seasonPicksBoardVisible(undefined, LOCK)).toBe(false);
    expect(seasonPicksBoardVisible(unannounced, LOCK)).toBe(false);
    expect(seasonPicksBoardVisible(announced, BEFORE)).toBe(false);
    expect(seasonPicksBoardVisible(announced, LOCK)).toBe(true);
  });
});

describe('seasonPicksCardPlacement', () => {
  const mine = { season: 2027, lockAt: LOCK, isLocked: false, hasPicks: false };

  it('has no card without the query answer', () => {
    expect(
      seasonPicksCardPlacement({ mine: null, now: BEFORE, weekendRace: null }),
    ).toBeNull();
  });

  it('leads while picks are open, picked or not', () => {
    expect(
      seasonPicksCardPlacement({ mine, now: BEFORE, weekendRace: null }),
    ).toBe('lead');
    expect(
      seasonPicksCardPlacement({
        mine: { ...mine, hasPicks: true },
        now: BEFORE,
        weekendRace: { season: 2026, round: 24 },
      }),
    ).toBe('lead');
  });

  it('drops out after the lock for a player who made none', () => {
    expect(
      seasonPicksCardPlacement({ mine, now: LOCK, weekendRace: null }),
    ).toBeNull();
  });

  it('follows the lead card after the lock until round 1 is past', () => {
    const picked = { ...mine, hasPicks: true };
    expect(
      seasonPicksCardPlacement({ mine: picked, now: LOCK, weekendRace: null }),
    ).toBe('follow');
    expect(
      seasonPicksCardPlacement({
        mine: picked,
        now: LOCK,
        weekendRace: { season: 2027, round: 1 },
      }),
    ).toBe('follow');
    expect(
      seasonPicksCardPlacement({
        mine: picked,
        now: LOCK,
        weekendRace: { season: 2027, round: 2 },
      }),
    ).toBeNull();
  });
});

describe('seasonPicksBoardStatus', () => {
  const board = {
    season: 2027,
    hasResults: true,
    isFinal: false,
    roundsScored: 3,
    roundsTotal: 24,
  };

  it('matches web', () => {
    expect(seasonPicksBoardStatus({ ...board, hasResults: false })).toBe(
      'Scored from the first 2027 race',
    );
    expect(seasonPicksBoardStatus(board)).toBe(
      'As it stands after 3 of 24 rounds',
    );
    expect(seasonPicksBoardStatus({ ...board, isFinal: true })).toBe('Final');
  });
});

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
});

describe('seasonPicksRowLabel', () => {
  it('reads rank, player, picks and points', () => {
    expect(
      seasonPicksRowLabel({
        rank: 2,
        name: 'max',
        points: 1,
        isViewer: true,
        topFiveCodes: ['NOR', 'VER'],
      }),
    ).toBe('Rank 2. max, you. Championship Top 5: NOR, VER. 1 point');
  });

  it('leaves out rank and points before the first result', () => {
    expect(
      seasonPicksRowLabel({
        rank: null,
        name: 'max',
        points: null,
        isViewer: false,
        topFiveCodes: [],
      }),
    ).toBe('max');
  });
});
