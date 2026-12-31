import { describe, expect, it } from 'vitest';

import { placeName, shortRaceName, weekendDates } from './raceNames';

describe('race names', () => {
  it('shortens for a row and drops the words for a title', () => {
    expect(shortRaceName('Abu Dhabi Grand Prix')).toBe('Abu Dhabi GP');
    expect(placeName('Abu Dhabi Grand Prix')).toBe('Abu Dhabi');
  });

  it.each(['British', 'Dutch', 'Italian', 'Japanese'])(
    'keeps GP on a race named after a people: %s',
    (people) => {
      expect(placeName(`${people} Grand Prix`)).toBe(`${people} GP`);
    },
  );
});

describe('weekendDates', () => {
  it('names the month once inside one month', () => {
    expect(weekendDates('2026-12-06T13:00:00Z', 'Asia/Dubai')).toBe(
      '4 to 6 Dec',
    );
  });

  it('names both months across a month end', () => {
    expect(weekendDates('2026-11-01T19:00:00Z', 'America/Mexico_City')).toBe(
      '30 Oct to 1 Nov',
    );
  });

  it('counts days at the track, not in UTC', () => {
    // Saturday night in Las Vegas is Sunday morning in UTC.
    expect(weekendDates('2026-11-22T04:00:00Z', 'America/Los_Angeles')).toBe(
      '19 to 21 Nov',
    );
  });
});
