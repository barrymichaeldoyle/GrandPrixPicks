import { describe, expect, it } from 'vitest';

import {
  parseTestDayResults,
  parseTestingMeetings,
  summarisePreSeasonTesting,
} from './preSeasonTesting';

describe('parseTestingMeetings', () => {
  it('keeps the testing meetings, in date order', () => {
    expect(
      parseTestingMeetings([
        {
          meeting_key: 1279,
          meeting_name: 'Australian Grand Prix',
          date_start: '2026-03-06T01:30:00+00:00',
        },
        {
          meeting_key: 1305,
          meeting_name: 'Pre-Season Testing',
          date_start: '2026-02-18T07:00:00+00:00',
        },
        {
          meeting_key: 1304,
          meeting_name: 'Pre-Season Testing',
          date_start: '2026-02-11T07:00:00+00:00',
        },
      ]).map((meeting) => meeting.meetingKey),
    ).toEqual([1304, 1305]);
  });
});

describe('parseTestDayResults', () => {
  it('drops the driver who sat the day out and keeps laps without a time', () => {
    expect(
      parseTestDayResults([
        {
          driver_number: 16,
          position: 1,
          number_of_laps: 132,
          duration: 91.992,
        },
        { driver_number: 6, position: null, number_of_laps: 0, duration: null },
        { driver_number: 1, position: null, number_of_laps: 1, duration: null },
      ]),
    ).toEqual([
      { driverNumber: 16, lapCount: 132, bestLapSeconds: 91.992 },
      { driverNumber: 1, lapCount: 1 },
    ]);
  });

  it('fails a day nobody has run yet', () => {
    expect(() => parseTestDayResults([])).toThrow(/no running/);
  });
});

describe('summarisePreSeasonTesting', () => {
  const day1 = Date.UTC(2027, 1, 24, 7);
  const day2 = Date.UTC(2027, 1, 25, 7);
  const roster = new Map([
    [16, { displayName: 'Charles Leclerc', team: 'Ferrari' }],
    [44, { displayName: 'Lewis Hamilton', team: 'Ferrari' }],
    [87, { displayName: 'Oliver Bearman', team: 'Haas' }],
  ]);
  function identify(number: number) {
    return roster.get(number) ?? null;
  }

  it('takes each driver’s best lap and adds up their laps and their team’s', () => {
    const summary = summarisePreSeasonTesting(
      [
        {
          startsAt: day1,
          endsAt: day1,
          entries: [
            {
              driverNumber: 16,
              code: 'LEC',
              displayName: 'Charles LECLERC',
              bestLapSeconds: 93,
              lapCount: 70,
            },
            {
              driverNumber: 87,
              code: 'BEA',
              displayName: 'Oliver BEARMAN',
              team: 'Haas F1 Team',
              bestLapSeconds: 94,
              lapCount: 100,
            },
            {
              driverNumber: 31,
              code: 'TST',
              displayName: 'Test DRIVER',
              team: 'Haas F1 Team',
              lapCount: 20,
            },
          ],
        },
        {
          startsAt: day2,
          endsAt: day2,
          entries: [
            {
              driverNumber: 44,
              code: 'HAM',
              displayName: 'Lewis HAMILTON',
              bestLapSeconds: 92.5,
              lapCount: 60,
            },
            {
              driverNumber: 16,
              code: 'LEC',
              displayName: 'Charles LECLERC',
              bestLapSeconds: 92,
              lapCount: 50,
            },
          ],
        },
        { startsAt: day2 + 86_400_000, endsAt: day2 + 86_400_000, entries: [] },
      ],
      identify,
    );

    expect(summary).toMatchObject({ daysRun: 2, daysScheduled: 3 });
    expect(
      summary?.drivers.map((driver) => [
        driver.displayName,
        driver.team,
        driver.bestLapSeconds,
        driver.bestLapOn,
        driver.laps,
      ]),
    ).toEqual([
      ['Charles Leclerc', 'Ferrari', 92, day2, 120],
      ['Lewis Hamilton', 'Ferrari', 92.5, day2, 60],
      ['Oliver Bearman', 'Haas', 94, day1, 100],
      ['Test Driver', 'Haas', null, null, 20],
    ]);
    expect(summary?.teams).toEqual([
      { team: 'Ferrari', laps: 180 },
      { team: 'Haas', laps: 120 },
    ]);
  });

  it('is null until a day has run', () => {
    expect(
      summarisePreSeasonTesting(
        [{ startsAt: day1, endsAt: day1, entries: [] }],
        identify,
      ),
    ).toBeNull();
  });
});
