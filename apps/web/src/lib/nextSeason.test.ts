import { describe, expect, it } from 'vitest';

import { CALENDAR_2027 } from './calendar2027';
import { NEXT_CALENDAR_LAST_RACE_DATE, upcomingSeason } from './nextSeason';

const calendarSeason = Number(CALENDAR_2027[0]!.raceDate.slice(0, 4));
const lastRace = Date.parse(`${NEXT_CALENDAR_LAST_RACE_DATE}T00:00:00Z`);

describe('upcomingSeason', () => {
  it('follows the calendar it summarises', () => {
    expect(NEXT_CALENDAR_LAST_RACE_DATE).toBe(CALENDAR_2027.at(-1)!.raceDate);
    expect(
      CALENDAR_2027.every(
        (round) => Number(round.raceDate.slice(0, 4)) === calendarSeason,
      ),
    ).toBe(true);
  });

  it('is the calendar season through the winter, across the new year', () => {
    expect(upcomingSeason(Date.UTC(calendarSeason - 1, 11, 14))).toBe(
      calendarSeason,
    );
    // January: still waiting for the same season, not the one after it.
    expect(upcomingSeason(Date.UTC(calendarSeason, 0, 10))).toBe(
      calendarSeason,
    );
  });

  it('moves on once the calendar has run out', () => {
    expect(upcomingSeason(lastRace - 1)).toBe(calendarSeason);
    expect(upcomingSeason(lastRace)).toBe(calendarSeason + 1);
  });
});
