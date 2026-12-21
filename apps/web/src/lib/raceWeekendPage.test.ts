import { describe, expect, it } from 'vitest';

import {
  hasWeekendPage,
  raceAliases,
  resolveRaceAlias,
  retiredRaceTarget,
  slugHasWeekendPage,
  weekendStatusLine,
} from './raceWeekendPage';

describe('weekend page gate', () => {
  it('starts with the 2027 season', () => {
    expect(hasWeekendPage({ season: 2026 })).toBe(false);
    expect(hasWeekendPage({ season: 2027 })).toBe(true);
    expect(slugHasWeekendPage('qatar-2026')).toBe(false);
    expect(slugHasWeekendPage('australia-2027')).toBe(true);
    expect(slugHasWeekendPage('australia')).toBe(false);
  });
});

describe('raceAliases', () => {
  it('answers to the race, its circuit and its city', () => {
    expect([...raceAliases('australia-2027')].sort()).toEqual([
      'albert-park',
      'australia',
      'melbourne',
    ]);
  });

  it('follows the circuit when the race is run somewhere else', () => {
    expect(raceAliases('bahrain-2026').has('sepang')).toBe(true);
    expect(raceAliases('bahrain-2027').has('sakhir')).toBe(true);
  });
});

describe('retiredRaceTarget', () => {
  const races = [
    { slug: 'bahrain-2026', season: 2026, status: 'finished' },
    { slug: 'madrid-2026', season: 2026, status: 'finished' },
    { slug: 'netherlands-2026', season: 2026, status: 'finished' },
    { slug: 'bahrain-2027', season: 2027, status: 'upcoming' },
    { slug: 'spain-2027', season: 2027, status: 'upcoming' },
  ];

  it('sends a 2026 page to the same venue on the 2027 calendar', () => {
    expect(retiredRaceTarget(races[0], races)).toEqual({
      raceSlug: 'bahrain-2027',
    });
    expect(retiredRaceTarget(races[1], races)).toEqual({
      raceSlug: 'spain-2027',
    });
  });

  it('sends a venue that is off the calendar to /races', () => {
    expect(retiredRaceTarget(races[2], races)).toBe('/races');
  });

  it('keeps 2026 live until a weekend page exists, and never retires one', () => {
    expect(retiredRaceTarget(races[0], races.slice(0, 3))).toBeNull();
    expect(retiredRaceTarget(races[3], races)).toBeNull();
  });

  it('never retires a seeded test scenario race', () => {
    const scenario = {
      slug: 'scenario-race-partial-results-sprint-pw-race',
      season: 2026,
      status: 'upcoming',
    };
    expect(retiredRaceTarget(scenario, [...races, scenario])).toBeNull();
  });
});

describe('resolveRaceAlias', () => {
  const races = [
    { slug: 'australia-2026', status: 'finished', raceStartAt: 1 },
    { slug: 'australia-2027', status: 'upcoming', raceStartAt: 3 },
    { slug: 'qatar-2026', status: 'finished', raceStartAt: 2 },
    { slug: 'portugal-2027', status: 'cancelled', raceStartAt: 4 },
  ];

  it('picks the next edition at the venue', () => {
    expect(resolveRaceAlias('melbourne', races)).toBe('australia-2027');
    expect(resolveRaceAlias('Albert-Park', races)).toBe('australia-2027');
  });

  it('falls back to the most recent edition', () => {
    expect(resolveRaceAlias('lusail', races)).toBe('qatar-2026');
  });

  it('never resolves a cancelled race, an unknown name or a dated slug', () => {
    expect(resolveRaceAlias('portugal', races)).toBeNull();
    expect(resolveRaceAlias('narnia', races)).toBeNull();
    expect(resolveRaceAlias('australia-2025', races)).toBeNull();
  });
});

describe('weekendStatusLine', () => {
  const HOUR = 3_600_000;
  const race = {
    status: 'upcoming',
    fp1StartAt: 100 * HOUR,
    fp2StartAt: 104 * HOUR,
    fp3StartAt: 124 * HOUR,
    qualiStartAt: 128 * HOUR,
    raceStartAt: 152 * HOUR,
  };

  it('counts down to the next session', () => {
    expect(weekendStatusLine({ race, now: 50 * HOUR })).toBe(
      'Practice 1 in 2d 2h',
    );
    expect(weekendStatusLine({ race, now: 127 * HOUR + 0.5 * HOUR })).toBe(
      'Qualifying in 30m',
    );
  });

  it('says when a session is on', () => {
    expect(weekendStatusLine({ race, now: 100.5 * HOUR })).toBe(
      'Practice 1 is on',
    );
    expect(weekendStatusLine({ race, now: 153 * HOUR })).toBe(
      'Grand Prix is on',
    );
  });

  it('waits for the result, then names the winner', () => {
    expect(weekendStatusLine({ race, now: 160 * HOUR })).toBe(
      'Waiting for the official result',
    );
    expect(
      weekendStatusLine({
        race: { ...race, status: 'finished' },
        now: 160 * HOUR,
        winner: 'Kimi Antonelli',
      }),
    ).toBe('Kimi Antonelli won');
  });

  it('says a cancelled race was called off', () => {
    expect(
      weekendStatusLine({ race: { ...race, status: 'cancelled' }, now: 0 }),
    ).toBe('Called off');
  });
});
