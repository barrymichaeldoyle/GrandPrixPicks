/**
 * The off-season start gantry, shared by web's landing hero
 * (`apps/web/src/routes/-home/OffSeasonHero.tsx`) and mobile's Home
 * (`apps/mobile/src/components/home/StartLights.tsx`): one light per milestone
 * on the way to the next season's round 1, lit once that milestone has passed.
 */
import {
  SEASON_PICKS_ANNOUNCED_AT,
  seasonPicksAnnounced,
  seasonPicksLockAt,
  seasonPicksOpenAt,
} from './seasonPicks';

/** One light on the gantry. */
export type StartLight = {
  key: string;
  label: string;
  /** "1 Jan", or null for a milestone that has no single day. */
  date: string | null;
  lit: boolean;
};

/** Round 1 as the gantry needs it. */
export type SeasonOpener = {
  season: number;
  round: number;
  /** "Bahrain", as the calendar names it, without "Grand Prix". */
  name: string;
  slug: string;
  /** ISO date of race day. */
  raceDate: string;
};

/**
 * The next season's round 1. Web's `CALENDAR_2027` is the calendar itself;
 * this is its first round on its own so mobile can read it, and a web test
 * holds the two together.
 */
export const NEXT_SEASON_OPENER: SeasonOpener = {
  season: 2027,
  round: 1,
  name: 'Bahrain',
  slug: 'bahrain',
  raceDate: '2027-03-14',
};

const DAY_MS = 24 * 60 * 60 * 1000;

const DAY_MONTH = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "1 Jan", in UTC like every season picks time. */
export function formatDayMonth(at: number): string {
  return DAY_MONTH.format(at);
}

/** Midnight UTC at the start of an ISO race day. */
export function raceDayAt(raceDate: string): number {
  return Date.parse(`${raceDate}T00:00:00Z`);
}

/** Whole days from `now` to an ISO race day, rounded up. */
export function daysUntilRaceDay(raceDate: string, now: number): number {
  return Math.ceil((raceDayAt(raceDate) - now) / DAY_MS);
}

/**
 * The milestones between seasons, one light each, lit once passed: the
 * calendar and the grid (both published before the gantry shows), season
 * picks opening (the championship Top 5 and every team-mate battle, made
 * before a wheel turns), testing (when those picks lock and round 1 opens)
 * and round 1 itself. A season without season picks has fewer lights.
 */
export function startLights(
  now: number,
  season: number,
  opener: Pick<SeasonOpener, 'name' | 'raceDate'> | null,
  announcedAt: number | null = SEASON_PICKS_ANNOUNCED_AT,
): StartLight[] {
  const lights: StartLight[] = [
    { key: 'calendar', label: 'Calendar out', date: null, lit: true },
    { key: 'grid', label: 'Grid set', date: null, lit: true },
  ];
  const openAt = seasonPicksOpenAt(season);
  if (openAt !== null) {
    const opensAt = seasonPicksOpensAt(now, openAt, announcedAt);
    lights.push({
      key: 'picks',
      label: 'Season picks',
      date: opensAt === null ? null : formatDayMonth(opensAt),
      lit: now >= openAt && seasonPicksAnnounced(now, announcedAt),
    });
  }
  const lockAt = seasonPicksLockAt(season);
  if (lockAt !== null) {
    lights.push({
      key: 'testing',
      label: 'Testing',
      date: formatDayMonth(lockAt),
      lit: now >= lockAt,
    });
  }
  if (opener) {
    const raceDay = raceDayAt(opener.raceDate);
    lights.push({
      key: 'round-1',
      label: opener.name,
      date: formatDayMonth(raceDay),
      lit: now >= raceDay,
    });
  }
  return lights;
}

/**
 * When season picks will appear: the later of their opening and the
 * announcement (`SEASON_PICKS_ANNOUNCED_AT`). Null when the opening has passed
 * and the switch has not been thrown, as nobody can say the day.
 */
function seasonPicksOpensAt(
  now: number,
  openAt: number,
  announcedAt: number | null,
): number | null {
  if (announcedAt !== null) {
    return Math.max(openAt, announcedAt);
  }
  return now < openAt ? openAt : null;
}

/** Where a season's season picks stand between seasons. */
export type SeasonPicksPhase = {
  /** `soon` until they open (and are announced), `open` until they lock. */
  phase: 'soon' | 'open';
  /** "1 Jan", or null once that day has passed without the announcement. */
  opens: string | null;
  /** "24 Feb" */
  locks: string;
};

/**
 * Where a season's season picks stand, for the gantry's copy and the web
 * header's button: null once locked or for a season without them.
 */
export function seasonPicksPhase(
  now: number,
  season: number,
  announcedAt: number | null = SEASON_PICKS_ANNOUNCED_AT,
): SeasonPicksPhase | null {
  const openAt = seasonPicksOpenAt(season);
  const lockAt = seasonPicksLockAt(season);
  if (openAt === null || lockAt === null || now >= lockAt) {
    return null;
  }
  const opensAt = seasonPicksOpensAt(now, openAt, announcedAt);
  return {
    phase:
      now >= openAt && seasonPicksAnnounced(now, announcedAt) ? 'open' : 'soon',
    opens: opensAt === null ? null : formatDayMonth(opensAt),
    locks: formatDayMonth(lockAt),
  };
}

/**
 * The gantry's sentence about season picks, split so a surface can set the
 * lead in a stronger colour. Null when there is nothing to say (after the
 * lock): the surface then says what the game is instead.
 */
export function seasonPicksSentence(
  phase: SeasonPicksPhase | null,
  season: number,
): { lead: string; rest: string } | null {
  if (phase?.phase === 'soon') {
    return {
      lead: phase.opens
        ? `Season picks open on ${phase.opens}`
        : 'Season picks open soon',
      rest: `: predict the ${season} championship Top 5 and every team-mate battle before testing.`,
    };
  }
  if (phase?.phase === 'open') {
    return {
      lead: 'Season picks are open',
      rest: ` until testing starts on ${phase.locks}: predict the ${season} championship Top 5 and every team-mate battle.`,
    };
  }
  return null;
}
