import { describe, expect, it } from 'vitest';

import {
  type Championship,
  type DriverRow,
  countbackLabel,
  gapLabel,
  roundCode,
  summarySentence,
  teamHistoryNote,
  tieGroups,
} from './standings';
import { isSeasonComplete } from './standingsPartialRound';

function driver(row: Partial<DriverRow>): DriverRow {
  return {
    displayName: 'Driver',
    points: 0,
    countback: null,
    teamHistory: [],
    ...row,
  } as DriverRow;
}

describe('roundCode', () => {
  it('takes the Grand Prix name, not the word "Grand"', () => {
    expect(roundCode('Bahrain Grand Prix')).toBe('BAH');
    expect(roundCode('Las Vegas Grand Prix')).toBe('LAS');
  });
});

describe('gapLabel', () => {
  it('marks the leader rather than printing a zero gap', () => {
    expect(gapLabel(null)).toBe('—');
    expect(gapLabel(0)).toBe('—');
  });

  it('signs a real gap so it reads as points behind', () => {
    expect(gapLabel(59)).toBe('+59');
  });
});

describe('countbackLabel', () => {
  it('names the finish in the words the sport uses', () => {
    expect(countbackLabel(1, 2)).toBe('wins');
    expect(countbackLabel(1, 1)).toBe('win');
    expect(countbackLabel(2, 3)).toBe('second places');
  });

  it('falls back to a position once past the words we have', () => {
    expect(countbackLabel(12, 2)).toBe('P12 finishes');
  });
});

describe('tieGroups', () => {
  it('explains which finish separated two drivers level on points', () => {
    const groups = tieGroups(
      [
        driver({
          displayName: 'Russell',
          points: 183,
          countback: { finishPosition: 1, count: 2 },
        }),
        driver({
          displayName: 'Hamilton',
          points: 183,
          countback: { finishPosition: 1, count: 1 },
        }),
      ],
      (row) => row.displayName,
    );

    expect(groups).toEqual([
      {
        points: 183,
        names: ['Russell', 'Hamilton'],
        note: 'Russell is ahead on countback: 2 wins to 1.',
      },
    ]);
  });

  it('admits when the countback cannot separate them either', () => {
    const groups = tieGroups(
      [
        driver({ displayName: 'Russell', points: 183 }),
        driver({ displayName: 'Hamilton', points: 183 }),
      ],
      (row) => row.displayName,
    );
    expect(groups[0].note).toBeNull();
  });

  it('says nothing about drivers nobody is level with', () => {
    expect(
      tieGroups(
        [
          driver({ displayName: 'Russell', points: 184 }),
          driver({ displayName: 'Hamilton', points: 183 }),
        ],
        (row) => row.displayName,
      ),
    ).toEqual([]);
  });
});

describe('teamHistoryNote', () => {
  it('has nothing to say about a driver who stayed put', () => {
    expect(
      teamHistoryNote(
        driver({
          teamHistory: [{ team: 'Mercedes', fromRound: 1, toRound: null }],
        }),
      ),
    ).toBeNull();
  });

  it('states both seats and the rounds each one covers', () => {
    expect(
      teamHistoryNote(
        driver({
          displayName: 'Lawson',
          teamHistory: [
            { team: 'Racing Bulls', fromRound: 1, toRound: 11 },
            { team: 'Red Bull Racing', fromRound: 12, toRound: null },
          ],
        }),
      ),
    ).toBe(
      'Lawson: Rounds 1–11 at Racing Bulls, round 12 onwards at Red Bull.',
    );
  });
});

describe('summarySentence', () => {
  function standings(overrides: Partial<Championship>): Championship {
    return {
      roundsScored: 14,
      roundsTotal: 24,
      drivers: [],
      constructors: [],
      ...overrides,
    } as Championship;
  }

  it('leads with the drivers gap and follows with the constructors', () => {
    expect(
      summarySentence(
        standings({
          drivers: [
            driver({ displayName: 'Antonelli', points: 242, gapToLeader: 0 }),
            driver({ displayName: 'Russell', points: 183, gapToLeader: 59 }),
          ],
          constructors: [
            { team: 'Mercedes', points: 425, gapToLeader: 0 },
            { team: 'Ferrari', points: 338, gapToLeader: 87 },
          ] as unknown as Championship['constructors'],
        }),
      ),
    ).toBe(
      "After 14 of 24 rounds, Antonelli leads Russell by 59 points. Mercedes lead Ferrari by 87 in the constructors' championship.",
    );
  });

  it('names the next round sprint once it is in the table', () => {
    expect(
      summarySentence(
        standings({
          nextRound: {
            name: 'Singapore Grand Prix',
          } as Championship['nextRound'],
          nextRoundCounted: ['sprint'],
          drivers: [
            driver({ displayName: 'Antonelli', points: 325, gapToLeader: 0 }),
            driver({ displayName: 'Russell', points: 236, gapToLeader: 89 }),
          ],
        }),
      ),
    ).toBe(
      'After 14 of 24 rounds and the Singapore GP sprint, Antonelli leads Russell by 89 points.',
    );
  });

  it('has nothing to summarise before a round is scored', () => {
    expect(summarySentence(standings({ roundsScored: 0 }))).toBeNull();
  });

  it('keeps calling it a lead while a round is still to run', () => {
    expect(
      summarySentence(
        standings({
          roundsScored: 22,
          roundsTotal: 23,
          nextRound: {
            name: 'Abu Dhabi Grand Prix',
          } as Championship['nextRound'],
          nextRoundCounted: [],
          drivers: [
            driver({ displayName: 'Antonelli', points: 400, gapToLeader: 0 }),
            driver({ displayName: 'Verstappen', points: 310, gapToLeader: 90 }),
          ],
        }),
      ),
    ).toBe('After 22 of 23 rounds, Antonelli leads Verstappen by 90 points.');
  });

  it('names the champions once the last round is in', () => {
    expect(
      summarySentence(
        standings({
          season: 2026,
          roundsScored: 23,
          roundsTotal: 23,
          nextRound: null,
          drivers: [
            driver({ displayName: 'Antonelli', points: 420, gapToLeader: 0 }),
            driver({
              displayName: 'Verstappen',
              points: 319,
              gapToLeader: 101,
            }),
          ],
          constructors: [
            { team: 'Mercedes', points: 700, gapToLeader: 0 },
            { team: 'Ferrari', points: 511, gapToLeader: 189 },
          ] as unknown as Championship['constructors'],
        }),
      ),
    ).toBe(
      "Antonelli won the 2026 drivers' championship by 101 points from Verstappen. Mercedes won the constructors' championship by 189 points from Ferrari.",
    );
  });

  it('names a champion level on points without a gap', () => {
    expect(
      summarySentence(
        standings({
          season: 2026,
          roundsScored: 23,
          roundsTotal: 23,
          nextRound: null,
          drivers: [
            driver({ displayName: 'Russell', points: 300, gapToLeader: 0 }),
            driver({ displayName: 'Hamilton', points: 300, gapToLeader: 0 }),
          ],
        }),
      ),
    ).toBe("Russell won the 2026 drivers' championship on 300 points.");
  });
});

describe('isSeasonComplete', () => {
  it('is true only once no round is left to score', () => {
    const base = { roundsScored: 23, roundsTotal: 23 };
    expect(isSeasonComplete({ ...base, nextRound: null })).toBe(true);
    expect(
      isSeasonComplete({ ...base, roundsScored: 22, nextRound: { round: 23 } }),
    ).toBe(false);
    expect(
      isSeasonComplete({ roundsScored: 0, roundsTotal: 23, nextRound: null }),
    ).toBe(false);
    expect(
      isSeasonComplete({ roundsScored: 0, roundsTotal: 0, nextRound: null }),
    ).toBe(false);
  });
});

describe('tieGroups on zero points', () => {
  it('leaves the drivers who have not scored alone', () => {
    expect(
      tieGroups(
        [
          driver({ displayName: 'Russell', points: 0 }),
          driver({ displayName: 'Hamilton', points: 0 }),
        ],
        (row) => row.displayName,
      ),
    ).toEqual([]);
  });
});
