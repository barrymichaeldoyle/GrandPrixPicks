import { describe, expect, it } from 'vitest';

import { weekendDates } from './weekendDates';

function at(iso: string) {
  return Date.parse(iso);
}

describe('weekendDates', () => {
  it('runs from the first session to the race', () => {
    expect(
      weekendDates(
        {
          fp1StartAt: at('2026-12-04T09:30:00Z'),
          raceStartAt: at('2026-12-06T13:00:00Z'),
        },
        'Asia/Dubai',
      ),
    ).toBe('4 to 6 December');
  });

  it('names both months when the weekend crosses one', () => {
    expect(
      weekendDates(
        {
          fp1StartAt: at('2026-10-30T18:30:00Z'),
          raceStartAt: at('2026-11-01T20:00:00Z'),
        },
        'America/Mexico_City',
        { month: 'short', year: true },
      ),
    ).toBe('30 Oct to 1 Nov 2026');
  });

  it("uses the track's day, not the reader's", () => {
    expect(
      weekendDates(
        { raceStartAt: at('2026-11-22T04:00:00Z') },
        'America/Los_Angeles',
      ),
    ).toBe('21 November');
  });
});
