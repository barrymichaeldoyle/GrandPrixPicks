import { describe, expect, it } from 'vitest';

import { preSeasonTestingSentences } from './preSeasonTesting';

const feb20 = Date.UTC(2026, 1, 20, 7);

const summary = {
  daysRun: 6,
  daysScheduled: 6,
  drivers: [
    {
      displayName: 'Charles Leclerc',
      bestLapSeconds: 91.992,
      bestLapOn: feb20,
    },
    { displayName: 'Kimi Antonelli', bestLapSeconds: 92.803, bestLapOn: feb20 },
  ],
  teams: [
    { team: 'McLaren', laps: 1810 },
    { team: 'Aston Martin', laps: 332 },
  ],
};

describe('preSeasonTestingSentences', () => {
  it('reports a finished test in the past tense', () => {
    expect(preSeasonTestingSentences(summary)).toEqual([
      'Charles Leclerc set the fastest lap of testing, 1:31.992 on 20 February.',
      'McLaren ran the most laps, 1,810, and Aston Martin the fewest, 332.',
      "Teams choose their own fuel loads and tyres in testing and don't publish them, so lap times are only a rough guide to pace.",
    ]);
  });

  it('says how far in a test still running is', () => {
    const [fastest, laps] = preSeasonTestingSentences({
      ...summary,
      daysRun: 2,
    });
    expect(fastest).toBe(
      'After 2 of 6 days, Charles Leclerc has the fastest lap, 1:31.992 on 20 February.',
    );
    expect(laps).toMatch(/^McLaren has run the most laps/);
  });

  it('leaves out what it cannot say', () => {
    expect(
      preSeasonTestingSentences({
        ...summary,
        drivers: [
          {
            displayName: 'Charles Leclerc',
            bestLapSeconds: null,
            bestLapOn: null,
          },
        ],
        teams: [{ team: 'Ferrari', laps: 40 }],
      }),
    ).toHaveLength(1);
  });
});
