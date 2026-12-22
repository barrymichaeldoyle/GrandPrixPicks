import type { Doc } from '@convex-generated/dataModel';
import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { getCountryCodeForRaceSlug } from '@grandprixpicks/shared/raceCountries';
import {
  seasonPicksLockAt,
  weekendPicksOpenAt,
} from '@grandprixpicks/shared/seasonPicks';
import {
  raceDayAt,
  seasonPicksPhase,
} from '@grandprixpicks/shared/startLights';

import {
  CALENDAR_2027,
  PRESEASON_DATES_2027,
  TESTING_2027,
} from '@/lib/calendar2027';
import { getCircuitLap } from '@grandprixpicks/shared/circuitLaps';
import { TEAM_COLORS } from '@/lib/teamColors';
import { isValidTimeZone } from '@/lib/date';
import { upcomingSeason } from '@/lib/nextSeason';
import { PRACTICE_LABELS } from '@/lib/raceSessions';
import type { SessionType } from '@/lib/sessions';
import {
  getSessionsForWeekend,
  SESSION_LABELS_FULL,
  SESSION_LABELS_SHORT,
} from '@/lib/sessions';
import { siteConfig } from '@/lib/site';
import type {
  MeasurementUnits,
  UnitSystem,
  WeatherForecast,
} from '@/lib/weatherPresentation';
import {
  buildWeatherSessions,
  conditionLabel,
  normalizeConditionCode,
  rainfallFigure,
  sessionWeatherLine,
  summarizeSessionWindow,
  temperatureFigure,
  unitSystemForTrmnl,
  windFigure,
} from '@/lib/weatherPresentation';
import {
  fastestPerPart,
  formatGap,
} from '@grandprixpicks/shared/sessionTiming';

// Re-exported for the plugin's own tests, which pin its rows' timing.
export { fastestPerPart, formatGap };

/**
 * The JSON a TRMNL e-ink display polls. The screen itself is Liquid kept in
 * `apps/trmnl/src`; everything that depends on the clock is decided here.
 *
 * One rule shapes every field: **a screen has to stay true for as long as it
 * sits on the device**, and we never learn how long that is. On-demand refresh
 * fetches this just before a redraw, but the image then stays up until the
 * device's next wake, which is an hour or more on a battery-friendly
 * playlist. So:
 *
 * - Session times are local clock times ("Sat 16:00"), never countdowns. A
 *   countdown is wrong a minute after it is drawn; a clock time is right all
 *   weekend.
 * - Nothing in the payload moves with the clock except at a real boundary (a
 *   session starting, a result landing). TRMNL skips the redraw when
 *   the payload is unchanged, and a redraw costs about five times the battery
 *   of a wake without one. A ticking field would redraw every time and buy
 *   nothing.
 *
 * The plugin is public and viewer-free, and reads as an F1 weekend screen:
 * sessions, results, grid and news. It says nothing about weekend picks. The
 * QR code is how a reader reaches the site: the weekend's write-up when there
 * is one, otherwise the race page, and both carry the picks CTA. The one
 * exception is the off-season while season picks are open, when there is no
 * weekend to send a reader to and the screen asks for them by name
 * (`buildOffSeason`).
 *
 * Keys are snake_case and at the root because that is what Liquid reads
 * without a prefix. The shape is versioned (`v`) because installed copies of a
 * published plugin update their markup when we publish, not when we deploy.
 */
const TRMNL_PAYLOAD_VERSION = 3;

/**
 * How long a finished race keeps the screen before it moves on to the next
 * round. Long enough that a Sunday result is still there on Monday morning.
 */
export const TRMNL_RESULT_HOLD_MS = 36 * 60 * 60 * 1000;

const NEWS_LIMIT = 20;
/**
 * Result rows the payload carries per session. The race and both qualifying
 * sessions carry the whole field, which the full screen shows in two columns:
 * qualifying sets tomorrow's grid, so every place matters. The sprint goes to
 * ten, the points places a fan reads. Each layout shows as many as it has
 * room for.
 */
const RESULT_ROWS: Record<SessionType, number> = {
  race: 30,
  sprint: 10,
  quali: 30,
  sprint_quali: 30,
};
const DAY_MS = 24 * 60 * 60 * 1000;
/** Beyond this, a weekday alone is ambiguous, so the date is added. */
const WEEKDAY_ONLY_WITHIN_MS = 6 * DAY_MS;
/** The race pages' cut-off too (`sessionWeatherLine` in weatherPresentation). */
const RAIN_WORTH_MENTIONING = 20;
/**
 * Practice results are polled from OpenF1 and land within an hour or two, but
 * nothing guarantees they land at all. Past this, a practice row stops saying
 * it is waiting, so a failed poll cannot leave "Awaiting result" on the wall
 * until Monday.
 */
const PRACTICE_RESULT_WAIT_MS = 6 * 60 * 60 * 1000;

/**
 * Where the weekend is, as the QR code's `utm_content`, so PostHog can say
 * which screen gets scanned. It changes only at the same boundaries as the
 * rest of the payload.
 */
type TrmnlPhase = 'build_up' | 'weekend' | 'result';

type RaceForTrmnl = Pick<
  Doc<'races'>,
  | '_id'
  | 'slug'
  | 'name'
  | 'round'
  | 'season'
  | 'status'
  | 'hasSprint'
  | 'fp1StartAt'
  | 'fp2StartAt'
  | 'fp3StartAt'
  | 'sprintQualiStartAt'
  | 'sprintQualiLockAt'
  | 'sprintStartAt'
  | 'sprintLockAt'
  | 'qualiStartAt'
  | 'qualiLockAt'
  | 'raceStartAt'
  | 'predictionLockAt'
>;

type ResultRow = {
  position: number;
  code: string;
  displayName: string;
  /** The team they drove for in this round. */
  team?: string | null;
  /** Set only for a driver who is not a ranked finisher: dnf, dns or dsq. */
  status?: string | null;
  /** Official timing, race and sprint only (`results.timing`). */
  gapToLeaderSeconds?: number | null;
  lapsDown?: number | null;
  durationSeconds?: number | null;
  /** Qualifying only: best lap in Q1, Q2, Q3, null where none was set. */
  qualifyingSeconds?: readonly (number | null)[] | null;
};

type NewsItem = {
  headline: string;
  publishedAt: number;
  /** When a republish last changed the headline: the story moved on. */
  headlineUpdatedAt?: number;
  /** Non-empty for news that changes a session (`pick_related`). */
  affectsSessions?: readonly string[];
  startingGrid?: {
    position: number;
    code: string;
    displayName: string;
    note?: string;
  }[];
};

/**
 * The season's championship tables. Shaped like
 * `f1Standings.getF1Championship`, of which this is a subset.
 */
type ChampionshipInput = {
  season: number;
  roundsScored: number;
  roundsTotal: number;
  drivers: {
    position: number;
    code: string;
    displayName: string;
    points: number;
    team?: string | null;
  }[];
  constructors: { position: number; team: string; points: number }[];
};

type PracticeSummary = {
  sessionType: keyof typeof PRACTICE_LABELS;
  classification: ResultRow[];
};

export type TrmnlInput = {
  now: number;
  timeZone: string | null;
  locale: string | null;
  units?: MeasurementUnits;
  race: RaceForTrmnl | null;
  news: NewsItem[];
  results: Partial<Record<SessionType, ResultRow[]>>;
  practice: PracticeSummary[];
  weather: { isStale: boolean; forecast: WeatherForecast } | null;
  /**
   * The round after `race`, for the "Next race" strip once the race result
   * is in. `selectTrmnlNextRace` picks it. Null after the season's last race.
   */
  nextRace?: RaceForTrmnl | null;
  /**
   * The rounds after `race`, in order, for the "Coming up" list between
   * rounds. `selectTrmnlUpcomingRaces` picks them.
   */
  upcoming?: RaceForTrmnl[];
  /**
   * The season's championship. With a race, it fills the build-up's news
   * column until the first headline. With no race, the season just run, for
   * templates from before `off_season` (payload v2), which still draw the
   * off-season as these tables.
   */
  standings?: ChampionshipInput | null;
};

/** One session's forecast, compact enough for a row of the timeline. */
type SessionWeather = {
  /** One of TRMNL's own weather icons, served from trmnl.com. */
  icon: string;
  /** "24°C" or "75°F". */
  temp: string;
  /** "60%", or empty when rain is unlikely enough not to mention. */
  rain: string;
  /** Session-total precipitation in the selected units, or "Dry". */
  rainAmount: string;
  /** "NE 16 km/h" or "NE 10 mph" (`windFigure`). */
  wind: string;
  /** Short condition label, shown beside the icon in the full layout. */
  condition: string;
  /**
   * The forecast summary for the lead. Sustained wind is separate so the
   * template can pair it with a wind icon; notable gusts remain in this text.
   */
  text: string;
};

type ScheduleRow = {
  key: string;
  label: string;
  short: string;
  when: string;
  /** Split weekday and clock fields for aligned full-screen schedule columns. */
  weekday: string;
  time: string;
  /**
   * `done` has a result and `awaiting` has started without one. `no_result`
   * is a practice session whose result never arrived.
   */
  state: 'upcoming' | 'awaiting' | 'done' | 'no_result';
  /**
   * The first session that has not started, so the timeline can mark where
   * the weekend is. It moves only when a session starts.
   */
  next: boolean;
  /**
   * The ranked finishers' codes in order once the session has run. Every
   * layout shows as many as fit on the row.
   */
  codes: string[];
  /** For markup that predates `codes`. */
  top3: string[];
  /** Null once the session is out of the forecast window, or it is stale. */
  weather: SessionWeather | null;
};

/**
 * A circuit map (`circuitLaps.ts`) in a `width` x `height` box: the lap, its
 * three sectors (null where there is no sector data), the start/finish line
 * with the flag beside it, and where each corner's number goes.
 */
type TrmnlLap = Pick<
  NonNullable<ReturnType<typeof getCircuitLap>>,
  'width' | 'height' | 'd' | 'sectors' | 'start' | 'flag' | 'corners'
>;

function trmnlLap(raceSlug: string | null | undefined): TrmnlLap | null {
  const lap = getCircuitLap(
    raceSlug ? getCircuitForRace(raceSlug)?.slug : undefined,
  );
  return lap
    ? {
        width: lap.width,
        height: lap.height,
        d: lap.d,
        sectors: lap.sectors,
        start: lap.start,
        flag: lap.flag,
        corners: lap.corners,
      }
    : null;
}

export type TrmnlPayload = {
  v: number;
  has_race: boolean;
  race: {
    name: string;
    short_name: string;
    /** Full circuit name, e.g. "Autodromo Nazionale Monza". */
    circuit: string | null;
    /**
     * The race's flag. Follows race identity, not the circuit: the 2026
     * Bahrain round runs at Sepang and still flies Bahrain's flag.
     */
    flag_url: string | null;
    round: number;
    season: number;
    dates: string;
    url: string;
    /**
     * The circuit's map. The full layout draws it under the news on a day
     * with fewer than four headlines, in place of empty space.
     */
    lap: TrmnlLap | null;
  } | null;
  lead: {
    label: string;
    value: string;
    /** The lead session's own forecast, for layouts without a timeline. */
    weather: SessionWeather | null;
  } | null;
  schedule: ScheduleRow[];
  /** Which block the larger layouts give their spare space to. */
  focus: 'result' | 'grid' | 'news' | 'standings' | 'schedule';
  result: {
    label: string;
    /** `status` is "DNF", "DNS" or "DSQ" for a driver who did not finish, else "". */
    rows: {
      pos: number;
      code: string;
      name: string;
      status: string;
      /**
       * The winner's race time ("1:38:02.143"), everyone else's gap to them
       * ("+0.196", "+1:04.221", "+1 lap"); in qualifying, pole's lap
       * ("1:29.708") and everyone else's gap in the part they last ran in
       * ("+0.298"). "" when there is none:
       * a driver who did not finish, or a result without official timing.
       */
      gap: string;
    }[];
  } | null;
  /**
   * The order the Frame draws in team colours, whatever is newest: the race
   * result, the starting grid while `focus` is on it, the last session run,
   * or the championship when none has. Ten rows. Null with nothing to rank.
   */
  board: {
    /** Short, for one band's end: "Qualifying", "Practice 2", "Championship". */
    label: string;
    rows: {
      pos: number;
      /** Surname. */
      name: string;
      /** `teamKey`: "red-bull", or "" for a driver on no known team. */
      team: string;
      /** The gap as in `result`, a grid note, or championship points. */
      gap: string;
    }[];
  } | null;
  /**
   * The race result is in: the weekend is over. The full screen drops the
   * timeline for the whole classification, the news and `next_race`.
   */
  race_finished: boolean;
  /**
   * The weekend's first session is more than six days off: the gap between
   * rounds. The lead gives way to `upcoming`, and nothing carries a forecast,
   * which says little that far ahead.
   */
  between_rounds: boolean;
  /**
   * Between rounds, `race` and the rounds after it, each with its dates.
   * Empty otherwise.
   */
  upcoming: {
    round: number;
    /** "Azerbaijan GP". */
    short_name: string;
    dates: string;
  }[];
  /** Set when `race_finished`, unless this was the season's last race. */
  next_race: {
    name: string;
    flag_url: string | null;
    round: number;
    dates: string;
  } | null;
  grid: { pos: number; code: string; name: string; note: string }[];
  /**
   * Up to two headlines for under the full screen's starting grid: the news
   * without the item that carried the grid, which the grid already shows.
   */
  grid_news: { headline: string }[];
  news: { headline: string }[];
  /**
   * The off-season screen when `has_race` is false: the news, with what comes
   * next beside it (`buildOffSeason`). Null with a race.
   */
  off_season: {
    /**
     * The next season's round 1, in the shape the weekend header draws:
     * framed flag, "Bahrain Grand Prix", circuit, round and dates. Null once
     * the published calendar has run out.
     */
    race: {
      name: string;
      circuit: string | null;
      flag_url: string | null;
      round: number;
      dates: string;
    } | null;
    /**
     * Pre-season testing in the weekend lead's place ("2027 pre-season
     * testing", "24 – 27 Feb"), with its days and venue under it ("Wed – Sat
     * · Bahrain"), until its last day is over. Null after.
     */
    lead: { label: string; value: string; detail: string } | null;
    /**
     * The launches and reveals still to come before testing, soonest first
     * (`PRESEASON_DATES_2027`), in the weekend timeline's shape: "Williams",
     * "Mon", "8 Feb", "FW50 livery, London". A date leaves the list once its
     * day is over. Empty when none are left.
     */
    dates: { name: string; weekday: string; day: string; detail: string }[];
    /**
     * Everything still to come before the season, soonest first, as one list:
     * the launches (`dates`), testing (`lead`) and round 1 (`race`). The
     * first entry is the screen's big date. `when` is the whole date
     * ("Mon 8 Feb", "24 – 27 Feb"); `flag_url` is round 1's only. `race`,
     * `lead` and `dates` are the same facts for markup from before this list.
     */
    agenda: {
      name: string;
      when: string;
      detail: string;
      flag_url: string | null;
      /** `teamKey` of the team launching, "" for testing and the race. */
      team: string;
    }[];
    /**
     * While season picks are open, the call to make them: `detail` reads on
     * into `closes` ("Predict the 2027 championship before" "24 Feb"), kept
     * apart so the date can be drawn unbroken. Null otherwise.
     */
    season_picks: { title: string; detail: string; closes: string } | null;
    url: string;
  } | null;
  /**
   * The championship tables. With a race, set only when `focus` is
   * "standings". With no race, the season just run, for markup from before
   * `off_season`.
   */
  standings: {
    /** The season heading shown on the off-season screen. */
    title: string;
    /** "After 23 rounds", or "After round 16 of 23". */
    detail: string;
    /** "2026 champion", or "Championship leader" while rounds remain. */
    leader_label: string;
    drivers: { pos: number; code: string; name: string; points: number }[];
    constructors: { pos: number; name: string; points: number }[];
    url: string;
  } | null;
};

/**
 * The weekend a display should be showing.
 *
 * The finished race holds the screen for {@link TRMNL_RESULT_HOLD_MS} after
 * lights out, then the next round takes over. Deliberately not
 * `races.getQuickPickRace`: that one keeps a locked weekend for 72 hours
 * because the picks UI needs it, but drops a race the moment it is marked
 * finished, which is exactly when a wall display wants to show it.
 *
 * A round whose season has not opened yet (`weekendPicksOpenAt`, the season
 * picks lock) is not next, the same hold `loadNextUpcomingRace` puts on the
 * site: next year's calendar is seeded in December, and without the hold the
 * off-season screen gave way to "Coming up" for a round three months off.
 */
export function selectTrmnlRace<T extends RaceForTrmnl>(
  races: T[],
  now: number,
): T | null {
  const live = races.filter((race) => race.status !== 'cancelled');
  const justRun = live
    .filter(
      (race) =>
        race.raceStartAt <= now &&
        now < race.raceStartAt + TRMNL_RESULT_HOLD_MS,
    )
    .sort((a, b) => b.raceStartAt - a.raceStartAt)[0];
  if (justRun) {
    return justRun;
  }
  return (
    live
      .filter((race) => race.raceStartAt > now && seasonOpen(race.season, now))
      .sort((a, b) => a.raceStartAt - b.raceStartAt)[0] ?? null
  );
}

function seasonOpen(season: number, now: number): boolean {
  const opensAt = weekendPicksOpenAt(season);
  return opensAt === null || now >= opensAt;
}

/**
 * The weekend's first session is more than six days off. The same line a bare
 * weekday is drawn at: before it, a session time is weeks early for the
 * screen's biggest type, and a forecast says little.
 */
export function isBetweenRounds(race: RaceForTrmnl, now: number): boolean {
  return weekendStartAt(race) - now > WEEKDAY_ONLY_WITHIN_MS;
}

/** "Azerbaijan Grand Prix" as "Azerbaijan GP". */
function shortName(name: string): string {
  return name.replace(/ Grand Prix$/, ' GP');
}

/**
 * The rounds after `race` in the season, in order, skipping cancelled ones:
 * more than any layout lists, so each shows as many as fit.
 */
export function selectTrmnlUpcomingRaces<T extends RaceForTrmnl>(
  races: T[],
  race: RaceForTrmnl,
): T[] {
  return races
    .filter(
      (candidate) =>
        candidate.status !== 'cancelled' &&
        candidate.raceStartAt > race.raceStartAt,
    )
    .sort((a, b) => a.raceStartAt - b.raceStartAt)
    .slice(0, 6);
}

/** The round after `race` in the season, skipping cancelled ones. */
export function selectTrmnlNextRace<T extends RaceForTrmnl>(
  races: T[],
  race: RaceForTrmnl,
): T | null {
  return selectTrmnlUpcomingRaces(races, race)[0] ?? null;
}

export function buildTrmnlPayload(input: TrmnlInput): TrmnlPayload {
  const { race, now } = input;
  const format = makeFormatter(input.timeZone, input.locale, now);

  if (!race) {
    return {
      v: TRMNL_PAYLOAD_VERSION,
      has_race: false,
      race: null,
      lead: null,
      schedule: [],
      focus: 'news',
      result: null,
      board: null,
      race_finished: false,
      between_rounds: false,
      upcoming: [],
      next_race: null,
      grid: [],
      grid_news: [],
      news: formatNews(input.news),
      off_season: buildOffSeason(now, format),
      standings: buildStandings(input.standings ?? null),
    };
  }

  const sessions = getSessionsForWeekend(!!race.hasSprint);
  const betweenRounds = isBetweenRounds(race, now);
  const timeline = buildTimeline(
    input,
    race,
    format.scheduleWhen,
    format.scheduleParts,
  ).map((row) => (betweenRounds ? { ...row, weather: null } : row));
  const dates = format.range(weekendStartAt(race), race.raceStartAt);
  const lastResulted = [...sessions]
    .reverse()
    .find((session) => (input.results[session]?.length ?? 0) > 0);
  const raceResult = input.results.race ?? [];

  // Once the classification is in, the display is a record of the race that
  // just ran. Pre-race changes and the next round's build-up no longer belong
  // in its news column. Race incidents and aftermath can be published from
  // lights out onward, so publication time is the boundary; editing an old
  // headline after the start does not turn that story into post-race news.
  const visibleNews = raceResult.length
    ? input.news.filter((item) => item.publishedAt >= race.raceStartAt)
    : input.news;
  const newsByRecency = [...visibleNews].sort((a, b) => newsAt(b) - newsAt(a));
  const gridItem = newsByRecency.find(
    (item) => (item.startingGrid?.length ?? 0) > 0,
  );
  const grid = raceResult.length
    ? []
    : (gridItem?.startingGrid ?? []).map((entry) => ({
        pos: entry.position,
        code: entry.code,
        name: entry.displayName,
        note: entry.note ?? '',
      }));

  const lastResultRows = lastResulted
    ? (input.results[lastResulted] ?? [])
    : [];
  const partBest = fastestPerPart(lastResultRows);
  const result = lastResulted
    ? {
        label: `${SESSION_LABELS_FULL[lastResulted]} result`,
        rows: lastResultRows.slice(0, RESULT_ROWS[lastResulted]).map((row) => ({
          pos: row.position,
          code: row.code,
          name: row.displayName,
          status: row.status ? row.status.toUpperCase() : '',
          gap: row.status ? '' : formatGap(row, partBest),
        })),
      }
    : null;
  const raceFinished = raceResult.length > 0;
  const nextRace = raceFinished ? (input.nextRace ?? null) : null;

  const focus = chooseFocus({
    hasRaceResult: raceResult.length > 0,
    hasGrid: grid.length > 0,
    setsNextGrid: lastResulted === 'quali' || lastResulted === 'sprint_quali',
    latestNewsAt: newsByRecency[0] ? newsAt(newsByRecency[0]) : undefined,
    latestResultStartedAt: lastResulted
      ? sessionStartAt(race, lastResulted)
      : undefined,
  });
  // A build-up with nothing to report shows the championship instead of an
  // empty news column. Not before the season's first race: no table yet.
  const standings =
    focus === 'schedule' && (input.standings?.roundsScored ?? 0) > 0
      ? buildStandings(input.standings ?? null)
      : null;

  return {
    v: TRMNL_PAYLOAD_VERSION,
    has_race: true,
    race: {
      name: race.name,
      short_name: shortName(race.name),
      circuit: getCircuitForRace(race.slug)?.name ?? null,
      flag_url: flagUrl(race.slug),
      round: race.round,
      season: race.season,
      dates,
      url: raceUrl(race.slug, phaseOf(race, raceResult, now)),
      lap: trmnlLap(race.slug),
    },
    // Between rounds the lead is the weekend's dates: what a layout without
    // the "Coming up" list (markup that predates it) shows in its place.
    lead: betweenRounds
      ? { label: 'Race weekend', value: dates, weather: null }
      : buildLead(timeline, race, raceResult, now, format.when),
    schedule: markNext(timeline, now).map(
      ({ startAt: _startAt, ...row }) => row,
    ),
    focus: standings ? 'standings' : focus,
    result,
    board: buildBoard({ input, timeline, betweenRounds, focus, grid, result }),
    race_finished: raceFinished,
    between_rounds: betweenRounds,
    upcoming: betweenRounds
      ? [race, ...(input.upcoming ?? [])].map((round) => ({
          round: round.round,
          short_name: shortName(round.name),
          dates: format.range(weekendStartAt(round), round.raceStartAt),
        }))
      : [],
    next_race: nextRace
      ? {
          name: nextRace.name,
          flag_url: flagUrl(nextRace.slug),
          round: nextRace.round,
          dates: format.range(weekendStartAt(nextRace), nextRace.raceStartAt),
        }
      : null,
    grid,
    grid_news: grid.length
      ? formatNews(visibleNews.filter((item) => item !== gridItem)).slice(0, 2)
      : [],
    news: formatNews(visibleNews),
    off_season: null,
    standings,
  };
}

const BOARD_ROWS = 10;

/**
 * A team's name as the Frame's stylesheet keys its colour: "red-bull" for
 * both "Red Bull Racing" and the launch list's "Red Bull". "" for a name that
 * is not a team on the grid ("Formula 1"), which the Frame draws in white.
 */
function teamKey(name: string | null | undefined): string {
  const known =
    name &&
    Object.keys(TEAM_COLORS).find(
      (team) => team === name || team === `${name} Racing`,
    );
  return known
    ? known
        .replace(/ Racing$/, '')
        .toLowerCase()
        .replaceAll(' ', '-')
    : '';
}

function surname(displayName: string): string {
  return displayName.split(' ').at(-1) ?? displayName;
}

function buildBoard({
  input,
  timeline,
  betweenRounds,
  focus,
  grid,
  result,
}: {
  input: TrmnlInput;
  timeline: TimelineRow[];
  betweenRounds: boolean;
  focus: TrmnlPayload['focus'];
  grid: TrmnlPayload['grid'];
  result: TrmnlPayload['result'];
}): TrmnlPayload['board'] {
  const { results, standings } = input;
  const championship = standings?.roundsScored ? standings.drivers : [];
  // Later sources win: a driver's team in this round's own sessions beats the
  // championship's, which is wherever they last raced.
  const teamByCode = new Map(
    [
      ...(standings?.drivers ?? []),
      ...input.practice.flatMap((summary) => summary.classification),
      ...Object.values(results).flat(),
    ].flatMap((row) => (row.team ? [[row.code, row.team] as const] : [])),
  );
  function row(
    entry: { pos: number; code: string; name: string },
    gap: string,
  ) {
    return {
      pos: entry.pos,
      name: surname(entry.name),
      team: teamKey(teamByCode.get(entry.code)),
      gap,
    };
  }

  const latest = betweenRounds
    ? undefined
    : timeline.filter((session) => session.state === 'done').at(-1);
  if (latest && focus === 'grid' && grid.length > 0) {
    return {
      label: 'Starting grid',
      rows: grid.slice(0, BOARD_ROWS).map((entry) => row(entry, entry.note)),
    };
  }
  const drove = input.practice.find((item) => item.sessionType === latest?.key);
  if (latest && drove) {
    return {
      label: `Practice ${drove.sessionType.slice(2)}`,
      rows: drove.classification
        .filter((entry) => !entry.status)
        .slice(0, BOARD_ROWS)
        .map((entry) =>
          row(
            { pos: entry.position, code: entry.code, name: entry.displayName },
            '',
          ),
        ),
    };
  }
  if (latest && result) {
    return {
      label: result.label.replace(/ result$/, ''),
      rows: result.rows
        .slice(0, BOARD_ROWS)
        .map((entry) => row(entry, entry.status || entry.gap)),
    };
  }
  return championship.length > 0
    ? {
        label: 'Championship',
        rows: championship.slice(0, BOARD_ROWS).map((entry) =>
          row(
            {
              pos: entry.position,
              code: entry.code,
              name: entry.displayName,
            },
            String(entry.points),
          ),
        ),
      }
    : null;
}

/**
 * News that changes a session (a grid penalty, a replacement driver) first,
 * then the rest, newest first within each (see `newsAt`). The layouts show 1 to about 11
 * headlines, and by Friday a weekend has more: in pure recency order
 * Colapinto's 15-place drop, filed early and firmed up later, ranked 14th of
 * 15 behind a repainted grid slot.
 */
function formatNews(news: NewsItem[]): TrmnlPayload['news'] {
  return [...news]
    .sort((a, b) => newsTier(a) - newsTier(b) || newsAt(b) - newsAt(a))
    .slice(0, NEWS_LIMIT)
    .map((item) => ({ headline: item.headline }));
}

/** 0 for news that changes a session, 1 for the rest. */
function newsTier(item: NewsItem): number {
  return (item.affectsSessions?.length ?? 0) > 0 ? 0 : 1;
}

/**
 * How new an item is: when it was published, or when a republish last
 * changed its headline, whichever is later. A five-place penalty that became
 * 15 places is news again; a body typo fix is not.
 */
function newsAt(item: NewsItem): number {
  return Math.max(item.publishedAt, item.headlineUpdatedAt ?? 0);
}

/**
 * Full-screen standings carry every driver and team. More drivers than seats
 * once a line-up changes mid-season: 23 in 2026.
 */
const DRIVER_STANDINGS_ROWS = 26;
const CONSTRUCTOR_STANDINGS_ROWS = 11;

/**
 * The off-season screen: the season just run, as its final tables. Before
 * the season is over (only the `/trmnl` page previews it then) the same
 * tables say so, rather than crowning a leader.
 */
function buildStandings(
  championship: ChampionshipInput | null,
): TrmnlPayload['standings'] {
  if (!championship || championship.drivers.length === 0) {
    return null;
  }
  const { season, roundsScored, roundsTotal } = championship;
  const final = roundsTotal > 0 && roundsScored >= roundsTotal;
  return {
    title: `Formula 1 ${season} Standings`,
    detail: final
      ? `After ${roundsScored} rounds`
      : `After round ${roundsScored} of ${roundsTotal}`,
    leader_label: final ? `${season} champion` : 'Championship leader',
    drivers: championship.drivers
      .slice(0, DRIVER_STANDINGS_ROWS)
      .map((row) => ({
        pos: row.position,
        code: row.code,
        name: row.displayName,
        points: row.points,
      })),
    constructors: championship.constructors
      .slice(0, CONSTRUCTOR_STANDINGS_ROWS)
      .map((row) => ({
        pos: row.position,
        name: row.team,
        points: row.points,
      })),
    url: `${siteConfig.url}/t/${STANDINGS_SLUG}`,
  };
}

/**
 * The off-season screen, built from the weekend screen's own parts: round 1
 * in the header (flag, name, circuit, dates), pre-season testing as the lead,
 * and the news. Round 1 and testing come from the
 * published calendar, since the season is not in the game's own tables until
 * it is seeded.
 *
 * From the day season picks open until they lock it also asks for them, and
 * the QR code leads to the home page, which carries the same call. The lock is
 * the start of testing, which is also when round 1 becomes the next race
 * (`loadNextUpcomingRace`) and the weekend screen takes over, so the call
 * never outlives the screen it is on.
 *
 * Every field is a date, never a countdown, and changes only on a boundary:
 * season picks opening, testing ending, a round being raced.
 */
function buildOffSeason(
  now: number,
  format: ReturnType<typeof makeFormatter>,
): NonNullable<TrmnlPayload['off_season']> {
  const season = upcomingSeason(now);
  const testingFrom = raceDayAt(TESTING_2027.firstDay);
  const testingTo = raceDayAt(TESTING_2027.lastDay);
  const opener = CALENDAR_2027.find(
    (round) => now < raceDayAt(round.raceDate) + DAY_MS,
  );
  const openerSlug = opener ? `${opener.slug}-${season}` : null;
  const circuit = openerSlug ? getCircuitForRace(openerSlug) : null;
  const picksOpen = seasonPicksPhase(now, season)?.phase === 'open';
  const lockAt = seasonPicksLockAt(season);
  const race =
    opener && openerSlug
      ? {
          name: `${opener.name} Grand Prix`,
          circuit: circuit?.name ?? null,
          flag_url: flagUrl(openerSlug),
          round: opener.round,
          dates: format.dayRange(
            raceDayAt(opener.raceDate) - 2 * DAY_MS,
            raceDayAt(opener.raceDate),
          ),
        }
      : null;
  const lead =
    now < testingTo + DAY_MS
      ? {
          label: `${season} pre-season testing`,
          value: format.dayRange(testingFrom, testingTo),
          detail: `${format.weekdayRange(testingFrom, testingTo)} · ${TESTING_2027.venue}`,
        }
      : null;
  const dates = PRESEASON_DATES_2027.filter(
    (date) => now < raceDayAt(date.day) + DAY_MS,
  ).map((date) => ({
    name: date.name,
    weekday: format.calendarWeekday(raceDayAt(date.day)),
    day: format.day(raceDayAt(date.day)),
    detail: date.detail,
  }));
  return {
    race,
    lead,
    dates,
    agenda: [
      ...dates.map((date) => ({
        name: date.name,
        when: `${date.weekday} ${date.day}`,
        detail: date.detail,
        flag_url: null,
        team: teamKey(date.name),
      })),
      ...(lead
        ? [
            {
              name: 'Pre-season testing',
              when: lead.value,
              detail: TESTING_2027.venue,
              flag_url: null,
              team: '',
            },
          ]
        : []),
      ...(race
        ? [
            {
              name: race.name,
              when: race.dates,
              detail: `Round ${race.round}`,
              flag_url: race.flag_url,
              team: '',
            },
          ]
        : []),
    ],
    season_picks:
      picksOpen && lockAt !== null
        ? {
            title: 'Make your season picks',
            detail: `Predict the ${season} championship before`,
            closes: format.day(lockAt),
          }
        : null,
    url: `${siteConfig.url}/t/${picksOpen ? SEASON_PICKS_SLUG : OFF_SEASON_SLUG}`,
  };
}

function buildLead(
  timeline: TimelineRow[],
  race: RaceForTrmnl,
  raceResult: ResultRow[],
  now: number,
  when: (at: number) => string,
): TrmnlPayload['lead'] {
  const winner = raceResult[0];
  if (winner) {
    return { label: 'Race winner', value: winner.displayName, weather: null };
  }
  const next = timeline.find((row) => row.startAt > now);
  if (next && next.key !== 'race') {
    const practiceLabel =
      FREE_PRACTICE_FULL_LABELS[
        next.key as keyof typeof FREE_PRACTICE_FULL_LABELS
      ];
    return {
      label:
        practiceLabel ??
        (next.key === 'sprint_quali'
          ? SPRINT_QUALI_LABEL
          : SESSION_LABELS_FULL[next.key as SessionType]),
      // Not the row's time: the timeline stays weekday-only, the lead gains a
      // date when the session is more than six days off.
      value: when(next.startAt),
      weather: next.weather,
    };
  }
  // The race is next, or under way without a result. The start time stays
  // true before, during and after the race, so nothing here goes stale.
  const raceRow = timeline.find((row) => row.key === 'race');
  return {
    label: 'Lights out',
    value: when(race.raceStartAt),
    weather: raceRow?.weather ?? null,
  };
}

function phaseOf(
  race: RaceForTrmnl,
  raceResult: ResultRow[],
  now: number,
): TrmnlPhase {
  if (raceResult.length > 0) {
    return 'result';
  }
  return now < weekendStartAt(race) ? 'build_up' : 'weekend';
}

function flagUrl(slug: string): string | null {
  const code = getCountryCodeForRaceSlug(slug);
  return code ? `${siteConfig.url}/flags/${code}.svg` : null;
}

const PHASE_CODES: Record<TrmnlPhase, string> = {
  build_up: 'b',
  weekend: 'w',
  result: 'r',
};

const RACE_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
/**
 * The off-season QR codes' path segments. No race slug ends without a year.
 * `/t/standings` is the code drawn by markup from before `off_season`.
 */
const STANDINGS_SLUG = 'standings';
const OFF_SEASON_SLUG = 'off';
const SEASON_PICKS_SLUG = 'picks';

/**
 * The QR code's link, as short as it can be: `/t/<race>/<phase>`.
 *
 * Length is the whole point. A QR code grows with its payload, and the full
 * destination with four UTM parameters is about 140 characters, which drew a
 * code too big to share the screen with the grid. The redirect route
 * (`server/routes/t/[...path].get.ts`) expands it through
 * {@link resolveTrmnlLanding}.
 */
function raceUrl(slug: string, phase: TrmnlPhase): string {
  return `${siteConfig.url}/t/${slug}/${PHASE_CODES[phase]}`;
}

/**
 * Where a scanned QR code lands, with PostHog attribution.
 *
 * The weekend's write-up when it has one, because that is the fuller read,
 * otherwise the race page; both carry the picks CTA. The off-season screen's
 * `/t/off` and `/t/picks` land on the home page, which between seasons shows
 * the dates to come and, while they are open, the season picks call; the
 * older `/t/standings` lands on the championship tables. `utm_content` is the
 * phase the screen showed. The path comes from a URL anyone can type, so the
 * slug is matched against a strict pattern and an unknown phase is dropped
 * rather than repeated into analytics. Anything unrecognisable goes to the
 * home page, still attributed.
 */
export function resolveTrmnlLanding(pathname: string): string {
  const [, prefix, slug, code] = pathname.split('/');
  const params = new URLSearchParams({
    utm_source: 'trmnl',
    utm_medium: 'qr',
    utm_campaign: 'trmnl_plugin',
  });
  if (prefix !== 't' || !slug || !RACE_SLUG_PATTERN.test(slug)) {
    return `/?${params}`;
  }
  if (slug === STANDINGS_SLUG) {
    params.set('utm_content', 'off_season');
    return `/f1-standings?${params}`;
  }
  if (slug === OFF_SEASON_SLUG || slug === SEASON_PICKS_SLUG) {
    params.set(
      'utm_content',
      slug === SEASON_PICKS_SLUG ? 'season_picks' : 'off_season',
    );
    return `/?${params}`;
  }
  const phase = (Object.keys(PHASE_CODES) as TrmnlPhase[]).find(
    (key) => PHASE_CODES[key] === code,
  );
  if (phase) {
    params.set('utm_content', phase);
  }
  return `/races/${slug}?${params}`;
}

/**
 * The block a large layout spends its spare room on.
 *
 * A published race result ends the weekend. Before that, the confirmed grid
 * is the most useful thing on race morning, and failing that the qualifying
 * that sets it: the whole field in order is the grid unless the stewards
 * change it, and a change that does arrives as a published grid. Otherwise
 * (a sprint result) whichever is newer: the result or the latest news, so a
 * result is not buried under Thursday's news, and news that breaks after it
 * is not hidden.
 */
function chooseFocus(args: {
  hasRaceResult: boolean;
  hasGrid: boolean;
  /** The latest result is a qualifying session's. */
  setsNextGrid: boolean;
  latestNewsAt: number | undefined;
  latestResultStartedAt: number | undefined;
}): TrmnlPayload['focus'] {
  if (args.hasRaceResult) {
    return 'result';
  }
  if (args.hasGrid) {
    return 'grid';
  }
  if (args.setsNextGrid) {
    return 'result';
  }
  const { latestNewsAt, latestResultStartedAt } = args;
  if (latestResultStartedAt !== undefined) {
    // A session's result is published after it starts, so its start time is
    // a safe lower bound on when the result appeared.
    return latestNewsAt !== undefined && latestNewsAt > latestResultStartedAt
      ? 'news'
      : 'result';
  }
  return latestNewsAt !== undefined ? 'news' : 'schedule';
}

type TimelineRow = ScheduleRow & { startAt: number };

function markNext(timeline: TimelineRow[], now: number): TimelineRow[] {
  const nextIndex = timeline.findIndex((row) => row.startAt > now);
  return timeline.map((row, index) => ({ ...row, next: index === nextIndex }));
}

/** Practice and sessions in track order, each with its start time. */
function buildTimeline(
  input: TrmnlInput,
  race: RaceForTrmnl,
  when: (at: number) => string,
  scheduleParts: (at: number) => { weekday: string; time: string },
): TimelineRow[] {
  const practiceByType = new Map(
    input.practice.map((summary) => [summary.sessionType, summary]),
  );
  const rows: TimelineRow[] = [];
  const forecasts = sessionForecasts(input, race);

  const practiceStarts = [
    ['fp1', race.fp1StartAt],
    ['fp2', race.fp2StartAt],
    ['fp3', race.fp3StartAt],
  ] as const;
  for (const [type, at] of practiceStarts) {
    if (at === undefined) {
      continue;
    }
    const codes = rankedCodes(practiceByType.get(type)?.classification);
    rows.push({
      startAt: at,
      key: type,
      label: FREE_PRACTICE_LABELS[type],
      short: type.toUpperCase(),
      when: when(at),
      ...scheduleParts(at),
      state:
        codes.length === 0 && input.now >= at + PRACTICE_RESULT_WAIT_MS
          ? 'no_result'
          : rowState(codes.length > 0, at, input.now),
      next: false,
      codes,
      top3: codes.slice(0, 3),
      weather: forecasts.get(type) ?? null,
    });
  }

  for (const session of getSessionsForWeekend(!!race.hasSprint)) {
    const at = sessionStartAt(race, session);
    const codes = rankedCodes(input.results[session]);
    rows.push({
      startAt: at,
      key: session,
      label: SESSION_LABELS_SHORT[session],
      short: SESSION_LABELS_SHORT[session],
      when: when(at),
      ...scheduleParts(at),
      state: rowState(codes.length > 0, at, input.now),
      next: false,
      codes,
      top3: codes.slice(0, 3),
      weather: forecasts.get(session) ?? null,
    });
  }

  return rows.sort((a, b) => a.startAt - b.startAt);
}

/**
 * A session's codes in finishing order, ranked finishers only: a DNF at the
 * tail of a sprint would read as a finishing place.
 */
function rankedCodes(rows: ResultRow[] | undefined): string[] {
  return (rows ?? []).filter((row) => !row.status).map((row) => row.code);
}

function rowState(
  hasResult: boolean,
  startAt: number,
  now: number,
): ScheduleRow['state'] {
  if (hasResult) {
    return 'done';
  }
  return startAt <= now ? 'awaiting' : 'upcoming';
}

/** "Sprint Qualifying" wrapped in the lead; the schedule says "SQ". */
const SPRINT_QUALI_LABEL = 'Sprint Quali';

/** Compact practice labels for the full weekend schedule. */
const FREE_PRACTICE_LABELS: Record<keyof typeof PRACTICE_LABELS, string> = {
  fp1: 'FP1',
  fp2: 'FP2',
  fp3: 'FP3',
};

/** Full practice labels for the featured upcoming session. */
const FREE_PRACTICE_FULL_LABELS: Record<keyof typeof PRACTICE_LABELS, string> =
  {
    fp1: 'Free Practice 1',
    fp2: 'Free Practice 2',
    fp3: 'Free Practice 3',
  };

/**
 * Each session's own forecast, keyed like the timeline rows (`fp1`,
 * `sprint_quali`, `race`...), from the same per-session windows the race
 * pages use. A stale forecast yields nothing at all: an old forecast on a
 * wall is worse than none.
 */
function sessionForecasts(
  input: TrmnlInput,
  race: RaceForTrmnl,
): Map<string, SessionWeather> {
  const forecasts = new Map<string, SessionWeather>();
  const { weather } = input;
  if (!weather || weather.isStale) {
    return forecasts;
  }
  const units = unitSystemForTrmnl(input.units ?? 'metric');
  for (const session of buildWeatherSessions(race)) {
    const summary = summarizeSessionWindow(weather.forecast, session);
    if (!summary) {
      continue;
    }
    const rain = summary.precipitationProbability;
    forecasts.set(session.key, {
      icon: weatherIconUrl(
        summary.conditionCode,
        isAfterDark(session.startsAt, weather.forecast.timeZone),
      ),
      temp: temperatureFigure(summary.temperatureC, units),
      rain:
        rain !== undefined && rain >= RAIN_WORTH_MENTIONING
          ? `${Math.round(rain)}%`
          : '',
      rainAmount: precipitationFigure(
        summary.precipitationAmountMm,
        units,
        rain !== undefined && rain >= RAIN_WORTH_MENTIONING,
      ),
      wind: windFigure(summary, units) ?? '',
      condition: conditionLabel(summary.conditionCode),
      text: sessionWeatherLine(summary, { units }),
    });
  }
  return forecasts;
}

function precipitationFigure(
  amountMm: number,
  units: UnitSystem,
  meaningfulRainChance: boolean,
): string {
  if (amountMm > 0 || meaningfulRainChance) {
    return rainfallFigure(amountMm, units);
  }
  return 'Dry';
}

/**
 * Whether a session starts after dark at the track: Singapore, Las Vegas,
 * Jeddah and Qatar do.
 *
 * Read from the session's own local start, not from the symbol code's
 * `_night` suffix. Beyond a couple of days MET Norway forecasts in 6-hour
 * periods, so a 16:00 race in Baku read a period that ran past sunset and drew
 * a moon over a daylight race.
 */
function isAfterDark(at: number, timeZone: string): boolean {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(at),
  );
  return hour >= 18 || hour < 6;
}

/**
 * MET Norway's symbol code, as one of TRMNL's weather icons
 * (help.trmnl.com "Weather icons", Erik Flowers' set).
 */
export function weatherIconUrl(conditionCode: string, night: boolean): string {
  const code = normalizeConditionCode(conditionCode);
  let name: string;
  if (code.includes('thunder')) {
    name = night ? 'night-alt-thunderstorm' : 'day-thunderstorm';
  } else if (code.includes('sleet')) {
    name = 'sleet';
  } else if (code.includes('snow')) {
    name = 'snow';
  } else if (code.includes('showers')) {
    name = night ? 'night-alt-showers' : 'day-showers';
  } else if (code.includes('heavyrain') || code === 'rain') {
    name = 'rain';
  } else if (code.includes('lightrain')) {
    name = 'sprinkle';
  } else if (code === 'fog') {
    name = 'fog';
  } else if (code === 'cloudy') {
    name = 'cloudy';
  } else if (code === 'partlycloudy') {
    name = night ? 'night-alt-partly-cloudy' : 'day-cloudy';
  } else if (code === 'fair') {
    name = night ? 'night-alt-partly-cloudy' : 'day-sunny-overcast';
  } else if (code === 'clearsky') {
    name = night ? 'night-clear' : 'day-sunny';
  } else {
    name = 'cloud';
  }
  return `https://trmnl.com/images/plugins/weather/wi-${name}.svg`;
}

function sessionStartAt(race: RaceForTrmnl, session: SessionType): number {
  switch (session) {
    case 'sprint_quali':
      return race.sprintQualiStartAt ?? race.raceStartAt;
    case 'sprint':
      return race.sprintStartAt ?? race.raceStartAt;
    case 'quali':
      return race.qualiStartAt ?? race.raceStartAt;
    case 'race':
      return race.raceStartAt;
  }
}

function weekendStartAt(race: RaceForTrmnl): number {
  return Math.min(
    ...[
      race.fp1StartAt,
      race.sprintQualiStartAt,
      race.qualiStartAt,
      race.raceStartAt,
    ].filter((at): at is number => at !== undefined),
  );
}

/**
 * Formatting in the viewer's zone and language, which TRMNL puts in the
 * polling URL. An unknown zone falls back to UTC *and says so*, rather than
 * printing a time in a zone the reader does not know they are looking at.
 */
function makeFormatter(
  timeZone: string | null,
  locale: string | null,
  now: number,
) {
  const zone = timeZone && isValidTimeZone(timeZone) ? timeZone : null;
  const lang =
    locale && Intl.DateTimeFormat.supportedLocalesOf(locale).length > 0
      ? locale
      : 'en-GB';
  const zoneOptions: Intl.DateTimeFormatOptions = zone
    ? { timeZone: zone }
    : { timeZone: 'UTC', timeZoneName: 'short' };

  const near = new Intl.DateTimeFormat(lang, {
    ...zoneOptions,
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
  const weekday = new Intl.DateTimeFormat(lang, {
    ...zoneOptions,
    weekday: 'short',
  });
  const far = new Intl.DateTimeFormat(lang, {
    ...zoneOptions,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
  const days = new Intl.DateTimeFormat(lang, {
    timeZone: zone ?? 'UTC',
    day: 'numeric',
    month: 'short',
  });
  // Calendar days with no time of day (testing, a round's weekend, the season
  // picks lock), stored as UTC midnights: read in the owner's zone, a midnight
  // west of Greenwich would fall on the day before.
  const calendarDays = new Intl.DateTimeFormat(lang, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
  const calendarWeekday = new Intl.DateTimeFormat(lang, {
    timeZone: 'UTC',
    weekday: 'short',
  });

  return {
    when(at: number): string {
      const formatter =
        Math.abs(at - now) <= WEEKDAY_ONLY_WITHIN_MS ? near : far;
      return plainSpaces(formatter.format(new Date(at)));
    },
    scheduleWhen(at: number): string {
      return plainSpaces(near.format(new Date(at)));
    },
    scheduleParts(at: number): { weekday: string; time: string } {
      const date = new Date(at);
      return {
        weekday: weekday.format(date),
        time: plainSpaces(timeWithoutWeekday(near, date)),
      };
    },
    range(from: number, to: number): string {
      return dashSpaces(days.formatRange(new Date(from), new Date(to)));
    },
    dayRange(from: number, to: number): string {
      return dashSpaces(calendarDays.formatRange(new Date(from), new Date(to)));
    },
    day(at: number): string {
      return plainSpaces(calendarDays.format(new Date(at)));
    },
    calendarWeekday(at: number): string {
      return calendarWeekday.format(new Date(at));
    },
    weekdayRange(from: number, to: number): string {
      return `${calendarWeekday.format(new Date(from))} – ${calendarWeekday.format(new Date(to))}`;
    },
  };
}

/** Some ICU versions omit spaces around the range dash altogether. */
function dashSpaces(range: string): string {
  return plainSpaces(range).replace(/\s*–\s*/g, ' – ');
}

/**
 * The time as the weekday format writes it, less the weekday. A time-only
 * formatter would disagree with the lead: en-GB writes "Fri 05:30" but a bare
 * "5:30".
 */
function timeWithoutWeekday(format: Intl.DateTimeFormat, date: Date): string {
  const parts = format.formatToParts(date).filter((p) => p.type !== 'weekday');
  while (parts[0]?.type === 'literal') {
    parts.shift();
  }
  while (parts.at(-1)?.type === 'literal') {
    parts.pop();
  }
  return parts.map((p) => p.value).join('');
}

/**
 * ICU puts thin and narrow no-break spaces into dates ("4\u2009–\u20096 Sept",
 * "10:00\u202fAM"), and which ones depends on the ICU version: Node, Chrome and
 * Cloudflare's runtime disagree. Plain spaces render on any e-ink font and make
 * the payload the same wherever it is built.
 */
function plainSpaces(text: string): string {
  return text.replace(/[\u00a0\u2009\u202f]/g, ' ');
}
