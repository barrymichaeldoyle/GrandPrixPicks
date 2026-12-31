import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalAction, internalMutation, query } from './_generated/server';
import { fetchJson, isMissingSessionResults } from './openF1Results';
import {
  driverNumbersForRound,
  loadStintsForSeason,
  teamForRound,
} from './lib/lineups';
import {
  parseOpenF1PracticeDrivers,
  readableOpenF1Name,
} from './practiceResults';

/**
 * Pre-season testing, from OpenF1, for the season opener's page.
 *
 * OpenF1 lists each test as a meeting named "Pre-Season Testing" whose
 * sessions are "Day 1", "Day 2" and so on, typed as practice. Each day's
 * `session_result` carries every driver's best lap and lap count, which is
 * all this keeps: a best lap and a mileage are facts, where anything that
 * reads pace into testing needs fuel loads nobody publishes.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** OpenF1 needs a few minutes after the flag to settle a day's result. */
const SETTLE_DELAY = 10 * MINUTE;
/** Late corrections land within hours; after this a day is left alone. */
const REFRESH_WINDOW = 36 * HOUR;

type OpenF1Meeting = {
  meetingKey: number;
  name: string;
  startsAt: number;
};

type OpenF1TestSession = {
  sessionKey: number;
  name: string;
  startsAt: number;
  endsAt: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The season's testing meetings, in date order. */
export function parseTestingMeetings(value: unknown): OpenF1Meeting[] {
  if (!Array.isArray(value)) {
    throw new Error('OpenF1 meetings response was not an array');
  }
  return value
    .flatMap((item) => {
      if (
        !isRecord(item) ||
        typeof item.meeting_key !== 'number' ||
        typeof item.meeting_name !== 'string' ||
        typeof item.date_start !== 'string' ||
        item.is_cancelled === true ||
        !/testing/i.test(item.meeting_name)
      ) {
        return [];
      }
      const startsAt = Date.parse(item.date_start);
      return Number.isFinite(startsAt)
        ? [{ meetingKey: item.meeting_key, name: item.meeting_name, startsAt }]
        : [];
    })
    .sort((a, b) => a.startsAt - b.startsAt);
}

/** A testing meeting's running days, in date order. */
export function parseTestSessions(value: unknown): OpenF1TestSession[] {
  if (!Array.isArray(value)) {
    throw new Error('OpenF1 sessions response was not an array');
  }
  return value
    .flatMap((item) => {
      if (
        !isRecord(item) ||
        typeof item.session_key !== 'number' ||
        typeof item.session_name !== 'string' ||
        typeof item.date_start !== 'string' ||
        typeof item.date_end !== 'string' ||
        item.is_cancelled === true
      ) {
        return [];
      }
      const startsAt = Date.parse(item.date_start);
      const endsAt = Date.parse(item.date_end);
      return Number.isFinite(startsAt) && Number.isFinite(endsAt)
        ? [
            {
              sessionKey: item.session_key,
              name: item.session_name,
              startsAt,
              endsAt,
            },
          ]
        : [];
    })
    .sort((a, b) => a.startsAt - b.startsAt);
}

/**
 * A day's running. Unlike a practice result, a test day lists all 22 race
 * drivers whether they drove or not: teams share one car between two drivers
 * and split the days, so the one sitting out has no position and no laps.
 * They are dropped. A driver with laps but no timed lap is kept for the laps.
 */
export function parseTestDayResults(value: unknown) {
  if (!Array.isArray(value)) {
    throw new Error('OpenF1 test day result response was not an array');
  }
  const rows = value.flatMap((item) => {
    if (!isRecord(item) || typeof item.driver_number !== 'number') {
      return [];
    }
    const laps =
      typeof item.number_of_laps === 'number' &&
      Number.isFinite(item.number_of_laps)
        ? item.number_of_laps
        : 0;
    const best =
      typeof item.duration === 'number' && Number.isFinite(item.duration)
        ? item.duration
        : undefined;
    if (laps === 0 && best === undefined) {
      return [];
    }
    return [
      {
        driverNumber: item.driver_number,
        lapCount: laps,
        ...(best !== undefined ? { bestLapSeconds: best } : {}),
      },
    ];
  });
  if (rows.length === 0) {
    throw new Error('OpenF1 has no running for this test day yet');
  }
  return rows;
}

/** "Day 2" is day 2; a name without a number falls back to date order. */
function dayNumberFor(session: OpenF1TestSession, index: number): number {
  const match = /day\s*(\d+)/i.exec(session.name);
  return match ? Number(match[1]) : index + 1;
}

async function fetchOrEmpty(url: URL): Promise<unknown> {
  try {
    return await fetchJson(url);
  } catch (error) {
    // OpenF1 answers an empty filter with a 404, which is what a season
    // whose tests are not listed yet looks like.
    if (isMissingSessionResults(error)) {
      return [];
    }
    throw error;
  }
}

async function fetchDayEntries(sessionKey: number) {
  const resultUrl = new URL('https://api.openf1.org/v1/session_result');
  resultUrl.searchParams.set('session_key', String(sessionKey));
  const rows = parseTestDayResults(await fetchJson(resultUrl));
  const driversUrl = new URL('https://api.openf1.org/v1/drivers');
  driversUrl.searchParams.set('session_key', String(sessionKey));
  const drivers = new Map(
    parseOpenF1PracticeDrivers(await fetchJson(driversUrl)).map((driver) => [
      driver.driverNumber,
      driver,
    ]),
  );
  return rows.map((row) => {
    const driver = drivers.get(row.driverNumber);
    return {
      driverNumber: row.driverNumber,
      code: driver?.code ?? String(row.driverNumber),
      displayName: driver?.displayName ?? `Car ${row.driverNumber}`,
      ...(driver?.team ? { team: driver.team } : {}),
      ...(row.bestLapSeconds !== undefined
        ? { bestLapSeconds: row.bestLapSeconds }
        : {}),
      lapCount: row.lapCount,
    };
  });
}

const dayValidator = v.object({
  openF1MeetingKey: v.number(),
  openF1SessionKey: v.number(),
  testNumber: v.number(),
  dayNumber: v.number(),
  startsAt: v.number(),
  endsAt: v.number(),
});

const entryValidator = v.object({
  driverNumber: v.number(),
  code: v.string(),
  displayName: v.string(),
  team: v.optional(v.string()),
  bestLapSeconds: v.optional(v.number()),
  lapCount: v.optional(v.number()),
});

/** Record the schedule, and a day's classification where one was fetched. */
export const upsertTestDays = internalMutation({
  args: {
    season: v.number(),
    days: v.array(
      v.object({
        day: dayValidator,
        entries: v.optional(v.array(entryValidator)),
      }),
    ),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const now = Date.now();
    for (const { day, entries } of args.days) {
      const existing = await ctx.db
        .query('preSeasonTestDays')
        .withIndex('by_openF1SessionKey', (q) =>
          q.eq('openF1SessionKey', day.openF1SessionKey),
        )
        .unique();
      if (existing) {
        await ctx.db.patch('preSeasonTestDays', existing._id, {
          ...day,
          ...(entries ? { entries } : {}),
          updatedAt: now,
        });
      } else {
        await ctx.db.insert('preSeasonTestDays', {
          season: args.season,
          ...day,
          entries: entries ?? [],
          updatedAt: now,
        });
      }
    }
    return null;
  },
});

/**
 * Hourly. Outside January to March there is no testing, so it returns
 * without calling OpenF1. Inside, it lists the season's tests and fetches
 * each day that finished within the last 36 hours.
 *
 * `season` with `all` backfills every day of a past season.
 */
export const pollPreSeasonTesting = internalAction({
  args: { season: v.optional(v.number()), all: v.optional(v.boolean()) },
  returns: v.object({ days: v.number(), fetched: v.number() }),
  handler: async (ctx, args) => {
    const now = Date.now();
    if (args.season === undefined && new Date(now).getUTCMonth() > 2) {
      return { days: 0, fetched: 0 };
    }
    const season = args.season ?? new Date(now).getUTCFullYear();

    const meetingsUrl = new URL('https://api.openf1.org/v1/meetings');
    meetingsUrl.searchParams.set('year', String(season));
    const meetings = parseTestingMeetings(await fetchOrEmpty(meetingsUrl));

    const days: Array<{
      day: {
        openF1MeetingKey: number;
        openF1SessionKey: number;
        testNumber: number;
        dayNumber: number;
        startsAt: number;
        endsAt: number;
      };
      entries?: Awaited<ReturnType<typeof fetchDayEntries>>;
    }> = [];
    let fetched = 0;
    for (const [testIndex, meeting] of meetings.entries()) {
      const sessionsUrl = new URL('https://api.openf1.org/v1/sessions');
      sessionsUrl.searchParams.set('meeting_key', String(meeting.meetingKey));
      const sessions = parseTestSessions(await fetchOrEmpty(sessionsUrl));
      for (const [index, session] of sessions.entries()) {
        const day = {
          openF1MeetingKey: meeting.meetingKey,
          openF1SessionKey: session.sessionKey,
          testNumber: testIndex + 1,
          dayNumber: dayNumberFor(session, index),
          startsAt: session.startsAt,
          endsAt: session.endsAt,
        };
        const due =
          now >= session.endsAt + SETTLE_DELAY &&
          (args.all === true || now <= session.endsAt + REFRESH_WINDOW);
        if (!due) {
          days.push({ day });
          continue;
        }
        try {
          days.push({
            day,
            entries: await fetchDayEntries(session.sessionKey),
          });
          fetched += 1;
        } catch (error) {
          // One bad day must not hold up the schedule or the other days.
          console.error(
            `Could not fetch ${season} testing, test ${day.testNumber} day ${day.dayNumber}:`,
            error instanceof Error ? error.message : String(error),
          );
          days.push({ day });
        }
      }
    }

    if (days.length > 0) {
      await ctx.runMutation(internal.preSeasonTesting.upsertTestDays, {
        season,
        days,
      });
    }
    return { days: days.length, fetched };
  },
});

type TestDay = Pick<
  Doc<'preSeasonTestDays'>,
  'startsAt' | 'endsAt' | 'entries'
>;

type DriverIdentity = {
  displayName: string;
  team: string | null;
};

/**
 * Every driver's best lap and total laps across all of a season's testing,
 * and each team's total. Fastest first; a driver with no timed lap goes last.
 *
 * `identify` gives the roster's name and team for a car number, where it
 * knows one. OpenF1's own names cover anyone else.
 */
export function summarisePreSeasonTesting(
  days: readonly TestDay[],
  identify: (driverNumber: number) => DriverIdentity | null,
) {
  const ordered = [...days].sort((a, b) => a.startsAt - b.startsAt);
  const run = ordered.filter((day) => day.entries.length > 0);
  if (run.length === 0) {
    return null;
  }

  const drivers = new Map<
    number,
    {
      driverNumber: number;
      code: string;
      displayName: string;
      team: string | null;
      bestLapSeconds: number | null;
      bestLapOn: number | null;
      laps: number;
    }
  >();
  // OpenF1 says "Haas F1 Team" where the roster says "Haas". A driver on no
  // roster takes the roster's name for the team OpenF1 put them in, so their
  // laps join that team's total instead of a second Haas.
  const rosterTeamByFeedName = new Map<string, string>();
  for (const day of run) {
    for (const entry of day.entries) {
      const team = identify(entry.driverNumber)?.team;
      if (entry.team && team) {
        rosterTeamByFeedName.set(entry.team, team);
      }
    }
  }

  for (const day of run) {
    for (const entry of day.entries) {
      const known = identify(entry.driverNumber);
      const current = drivers.get(entry.driverNumber) ?? {
        driverNumber: entry.driverNumber,
        code: entry.code,
        displayName:
          known?.displayName ?? readableOpenF1Name(entry.displayName),
        team:
          known?.team ??
          (entry.team
            ? (rosterTeamByFeedName.get(entry.team) ?? entry.team)
            : null),
        bestLapSeconds: null,
        bestLapOn: null,
        laps: 0,
      };
      current.laps += entry.lapCount ?? 0;
      if (
        entry.bestLapSeconds !== undefined &&
        (current.bestLapSeconds === null ||
          entry.bestLapSeconds < current.bestLapSeconds)
      ) {
        current.bestLapSeconds = entry.bestLapSeconds;
        current.bestLapOn = day.startsAt;
      }
      drivers.set(entry.driverNumber, current);
    }
  }

  const rows = [...drivers.values()].sort(
    (a, b) =>
      (a.bestLapSeconds ?? Infinity) - (b.bestLapSeconds ?? Infinity) ||
      b.laps - a.laps,
  );
  const teamLaps = new Map<string, number>();
  for (const row of rows) {
    if (row.team) {
      teamLaps.set(row.team, (teamLaps.get(row.team) ?? 0) + row.laps);
    }
  }

  return {
    daysRun: run.length,
    daysScheduled: ordered.length,
    firstDayAt: ordered[0]!.startsAt,
    lastDayAt: ordered.at(-1)!.startsAt,
    drivers: rows,
    teams: [...teamLaps]
      .map(([team, laps]) => ({ team, laps }))
      .sort((a, b) => b.laps - a.laps),
  };
}

/**
 * The season's testing for its opener's page, or null on any other race and
 * before a day has run.
 */
export const getForRaceSlug = query({
  args: { raceSlug: v.string() },
  handler: async (ctx, args) => {
    const race = await ctx.db
      .query('races')
      .withIndex('by_slug', (q) => q.eq('slug', args.raceSlug))
      .unique();
    if (!race || race.round !== 1) {
      return null;
    }
    const days = await ctx.db
      .query('preSeasonTestDays')
      .withIndex('by_season_and_startsAt', (q) => q.eq('season', race.season))
      .take(12);
    if (!days.some((day) => day.entries.length > 0)) {
      return null;
    }

    // The roster as round 1 will have it, so the names and team colours match
    // the rest of the page. A test driver on no roster keeps OpenF1's.
    const [roster, stints] = await Promise.all([
      ctx.db.query('drivers').take(40),
      loadStintsForSeason(ctx, race.season),
    ]);
    const byNumber = driverNumbersForRound(roster, stints, 1, race.season);
    const byId = new Map(roster.map((driver) => [driver._id, driver]));
    const summary = summarisePreSeasonTesting(days, (number) => {
      const driverId = byNumber.get(number);
      const driver = driverId ? byId.get(driverId) : undefined;
      return driver
        ? {
            displayName: driver.displayName,
            team: teamForRound(stints, driver._id, 1) ?? driver.team ?? null,
          }
        : null;
    });
    return summary ? { season: race.season, ...summary } : null;
  },
});
