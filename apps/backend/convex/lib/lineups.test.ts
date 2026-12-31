import { describe, expect, test } from 'vitest';

import type { Id } from '../_generated/dataModel';
import type { Stint } from './lineups';
import {
  annotateRosterForRound,
  driverNumbersForRound,
  rosterForRound,
  successorPick,
  teamForRound,
} from './lineups';

function driverId(value: string) {
  return value as Id<'drivers'>;
}

function stint(
  driver: string,
  team: string,
  fromRound: number,
  toRound?: number,
): Stint {
  return {
    _id: `stint-${driver}-${fromRound}` as Id<'driverTeamStints'>,
    _creationTime: 0,
    driverId: driverId(driver),
    season: 2026,
    team,
    fromRound,
    toRound,
    createdAt: 0,
    updatedAt: 0,
  };
}

// The Dutch GP (round 12) lineup change: Hadjar is injured, Lawson moves up
// from Racing Bulls to Red Bull, Tsunoda takes the vacated Racing Bulls seat.
const stints = new Map<string, Stint[]>([
  ['ver', [stint('ver', 'Red Bull Racing', 1)]],
  ['had', [stint('had', 'Red Bull Racing', 1, 11)]],
  [
    'law',
    [stint('law', 'Racing Bulls', 1, 11), stint('law', 'Red Bull Racing', 12)],
  ],
  ['tsu', [stint('tsu', 'Racing Bulls', 12)]],
  ['lin', [stint('lin', 'Racing Bulls', 1)]],
]);

const grid = [
  { _id: driverId('ver'), code: 'VER', team: 'Red Bull Racing' },
  { _id: driverId('had'), code: 'HAD', team: 'Red Bull Racing' },
  { _id: driverId('law'), code: 'LAW', team: 'Red Bull Racing' },
  { _id: driverId('tsu'), code: 'TSU', team: 'Racing Bulls' },
  { _id: driverId('lin'), code: 'LIN', team: 'Racing Bulls' },
];

function codesIn(round: number) {
  return rosterForRound(grid, stints, round).map((driver) => driver.code);
}

describe('teamForRound', () => {
  test('answers with the car the driver was actually in', () => {
    expect(teamForRound(stints, 'law', 11)).toBe('Racing Bulls');
    expect(teamForRound(stints, 'law', 12)).toBe('Red Bull Racing');
  });

  test('returns null for a round the driver was not racing', () => {
    expect(teamForRound(stints, 'had', 12)).toBeNull();
    expect(teamForRound(stints, 'tsu', 11)).toBeNull();
  });

  test('returns null for a driver with no stints at all', () => {
    expect(teamForRound(stints, 'nobody', 12)).toBeNull();
  });
});

describe('rosterForRound', () => {
  test('drops the injured driver and admits his replacement', () => {
    expect(codesIn(11)).toEqual(['VER', 'HAD', 'LAW', 'LIN']);
    expect(codesIn(12)).toEqual(['VER', 'LAW', 'TSU', 'LIN']);
  });

  test('reports the team each driver drove for in that round', () => {
    // Lawson's driver row says Red Bull today; round 11 must still say Racing
    // Bulls, which is what keeps an old race page in the right colours.
    const round11 = rosterForRound(grid, stints, 11);
    expect(round11.find((d) => d.code === 'LAW')?.team).toBe('Racing Bulls');

    const round12 = rosterForRound(grid, stints, 12);
    expect(round12.find((d) => d.code === 'LAW')?.team).toBe('Red Bull Racing');
  });

  test('keeps every driver in a season with no stints, so an un-backfilled deployment still serves a grid', () => {
    const withUnknown = [
      ...grid,
      { _id: driverId('new'), code: 'NEW', team: 'Haas' },
    ];
    const roster = rosterForRound(withUnknown, new Map(), 12);
    expect(roster.map((d) => d.code)).toContain('NEW');
    expect(roster.find((d) => d.code === 'NEW')?.team).toBe('Haas');
  });

  test('drops a driver with no stint once the season has a line-up', () => {
    // Next season's grid is seeded months early; a driver without a seat in
    // it must not reach that season's pick pool.
    const withUnknown = [
      ...grid,
      { _id: driverId('new'), code: 'NEW', team: 'Haas' },
    ];
    const roster = rosterForRound(withUnknown, stints, 12);
    expect(roster.map((d) => d.code)).not.toContain('NEW');
  });
});

describe('successorPick', () => {
  const oldRedBull = { driver1Id: driverId('ver'), driver2Id: driverId('had') };
  const newRedBull = { driver1Id: driverId('ver'), driver2Id: driverId('law') };
  const oldRacingBulls = {
    driver1Id: driverId('law'),
    driver2Id: driverId('lin'),
  };
  const newRacingBulls = {
    driver1Id: driverId('tsu'),
    driver2Id: driverId('lin'),
  };

  test('keeps a pick on a driver who is still in the duel', () => {
    expect(successorPick(oldRedBull, newRedBull, driverId('ver'))).toBe('ver');
    expect(successorPick(oldRacingBulls, newRacingBulls, driverId('lin'))).toBe(
      'lin',
    );
  });

  test('moves a pick to whoever took the seat', () => {
    // The point Barry made: backing Lawson in the Racing Bulls car is backing
    // that seat, so it becomes Tsunoda rather than following Lawson to Red Bull.
    expect(successorPick(oldRacingBulls, newRacingBulls, driverId('law'))).toBe(
      'tsu',
    );
    expect(successorPick(oldRedBull, newRedBull, driverId('had'))).toBe('law');
  });

  test('does not depend on the successor listing drivers in the same order', () => {
    const reversed = {
      driver1Id: driverId('lin'),
      driver2Id: driverId('tsu'),
    };
    expect(successorPick(oldRacingBulls, reversed, driverId('law'))).toBe(
      'tsu',
    );
    expect(successorPick(oldRacingBulls, reversed, driverId('lin'))).toBe(
      'lin',
    );
  });

  test('falls back to slot position when both seats change at once', () => {
    const bothNew = {
      driver1Id: driverId('alo'),
      driver2Id: driverId('str'),
    };
    expect(successorPick(oldRacingBulls, bothNew, driverId('law'))).toBe('alo');
    expect(successorPick(oldRacingBulls, bothNew, driverId('lin'))).toBe('str');
  });
});

describe('annotateRosterForRound', () => {
  test('keeps everyone, flagging who is in a car', () => {
    const round12 = annotateRosterForRound(grid, stints, 12);
    expect(round12.map((d) => d.code)).toEqual([
      'VER',
      'HAD',
      'LAW',
      'TSU',
      'LIN',
    ]);
    expect(Object.fromEntries(round12.map((d) => [d.code, d.racing]))).toEqual({
      VER: true,
      HAD: false,
      LAW: true,
      TSU: true,
      LIN: true,
    });
  });

  test('is the same set as rosterForRound once the non-racers are dropped', () => {
    for (const round of [11, 12]) {
      expect(
        annotateRosterForRound(grid, stints, round)
          .filter((d) => d.racing)
          .map((d) => d.code),
      ).toEqual(rosterForRound(grid, stints, round).map((d) => d.code));
    }
  });

  test('reports the driver last known team for someone not racing', () => {
    // Hadjar is out for round 12 but must still be nameable, because saved
    // picks and past results reference him.
    const had = annotateRosterForRound(grid, stints, 12).find(
      (d) => d.code === 'HAD',
    );
    expect(had?.racing).toBe(false);
    expect(had?.team).toBe('Red Bull Racing');
  });
});

describe('driverNumbersForRound', () => {
  // Haas, late 2026: Ocon to round 18, Hirakawa #50 at round 19, Câmara from
  // round 20, possibly also as #50.
  const haas = new Map<string, Stint[]>([
    ['oco', [stint('oco', 'Haas', 1, 18)]],
    ['hir', [stint('hir', 'Haas', 19, 19)]],
    ['cam', [stint('cam', 'Haas', 20)]],
    ['bea', [stint('bea', 'Haas', 1)]],
  ]);
  const roster = [
    { _id: driverId('oco'), number: 31 },
    { _id: driverId('hir'), number: 50 },
    { _id: driverId('cam'), number: 50 },
    { _id: driverId('bea'), number: 87 },
  ];

  test('gives a shared number to whoever held it that round', () => {
    expect(driverNumbersForRound(roster, haas, 19, 2026).get(50)).toBe('hir');
    expect(driverNumbersForRound(roster, haas, 20, 2026).get(50)).toBe('cam');
  });

  test('maps an unshared number even outside its stint', () => {
    // Rechecking round 18 still resolves Ocon, and an FP1 stand-in with no
    // stint keeps resolving by number alone.
    expect(driverNumbersForRound(roster, haas, 18, 2026).get(31)).toBe('oco');
    expect(driverNumbersForRound(roster, haas, 20, 2026).get(31)).toBe('oco');
    expect(
      driverNumbersForRound(
        [{ _id: driverId('res'), number: 99 }],
        new Map(),
        5,
        2026,
      ).get(99),
    ).toBe('res');
  });

  test('leaves a shared number out when no holder is racing that round', () => {
    // Unmapped is a loud roster gap; guessing would misattribute a result.
    expect(driverNumbersForRound(roster, haas, 18, 2026).has(50)).toBe(false);
  });

  test('skips drivers without a number', () => {
    const map = driverNumbersForRound(
      [{ _id: driverId('cam') }, { _id: driverId('bea'), number: 87 }],
      haas,
      20,
      2026,
    );
    expect([...map]).toEqual([[87, 'bea']]);
  });

  test('resolves a past round by the number the driver raced under then', () => {
    // Norris is #4 on the roster from 2027 but ran 2026 as #1, and Câmara
    // moved from #51 to #50, which Hirakawa also holds.
    const grid = [
      { _id: driverId('nor'), code: 'NOR', number: 4 },
      { _id: driverId('hir'), code: 'HIR', number: 50 },
      { _id: driverId('cam'), code: 'CAM', number: 50 },
    ];
    const stints2026 = new Map<string, Stint[]>([
      ['nor', [stint('nor', 'McLaren', 1)]],
      ['hir', [stint('hir', 'Haas', 19, 19)]],
      ['cam', [stint('cam', 'Haas', 20)]],
    ]);
    const stints2027 = new Map<string, Stint[]>([
      ['nor', [stint('nor', 'McLaren', 1)]],
      ['cam', [stint('cam', 'Haas', 1)]],
    ]);

    const round22 = driverNumbersForRound(grid, stints2026, 22, 2026);
    expect(round22.get(1)).toBe('nor');
    expect(round22.get(51)).toBe('cam');
    expect(round22.get(50)).toBe('hir');
    expect(round22.has(4)).toBe(false);

    const opener = driverNumbersForRound(grid, stints2027, 1, 2027);
    expect(opener.get(4)).toBe('nor');
    expect(opener.get(50)).toBe('cam');
    expect(opener.has(1)).toBe(false);
    expect(opener.has(51)).toBe(false);
  });
});
