import type { SessionType } from '@/lib/sessions';
import { WeatherTimeToggle } from '@/components/weather/WeatherTimeToggle';

import { WeatherIcon } from '@/components/weather/WeatherIcon';
import { WeekendWeatherDetail } from '@/components/weather/WeekendWeatherDetail';
import { formatTimeZoneAbbreviation } from '@/lib/date';
import { useSessionTimeView } from '@/lib/sessionTimeView';
import { useUnitSystem } from '@/lib/useUnitSystem';
import {
  buildWeatherSessions,
  forecastAlert,
  nextWeatherSession,
  sessionWeatherLine,
  summarizeSessionWindow,
  weatherWord,
  type RaceWeather,
} from '@/lib/weatherPresentation';

/**
 * What a session produced, for the weekend page's schedule rows: the top
 * three of a published (or practice) classification, or the running order of
 * a session in progress. Matched to its row by start time.
 */
export type ScheduleOutcome = {
  startsAt: number;
  live: boolean;
  top: readonly { code: string; displayName: string }[];
};

type ScheduleRace = {
  fp1StartAt?: number;
  fp2StartAt?: number;
  fp3StartAt?: number;
  hasSprint?: boolean;
  sprintQualiStartAt?: number;
  sprintStartAt?: number;
  qualiStartAt?: number;
  raceStartAt: number;
};

/** Date and clock occupy separate columns, but form one spoken value. */
function SessionTime({
  timestamp,
  timeZone,
}: {
  timestamp?: number;
  timeZone: string;
}) {
  if (timestamp === undefined) {
    return (
      <dd className="race-time">
        <abbr title="To be confirmed">TBC</abbr>
      </dd>
    );
  }
  const date = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone,
  }).format(timestamp);
  const clock = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(timestamp);
  return (
    <dd className="gpp-mono contents">
      <span className="race-day">{date}</span>
      <span className="sr-only">, </span>
      <time className="race-time" dateTime={new Date(timestamp).toISOString()}>
        {clock}
      </time>
    </dd>
  );
}

/**
 * When each session runs, and what it is forecast to be like.
 *
 * **One table, because it answers one question.** These were two blocks: this
 * card in the hero, and a weather section under it that opened with a
 * paragraph about forecasts in general, summarised three days in cells, and
 * then printed an hour grid — three days of six periods, most of them hours
 * when nothing runs — which was the largest thing on the page whatever the
 * model said. Between them they named every session twice and its start time
 * twice, and the half a reader actually wanted, *what it will be like when my
 * picks are decided*, was the half neither said outright.
 *
 * So the forecast rides on the schedule row it belongs to. What survives from
 * the old section is what a per-session row cannot carry: an alert about the
 * hours either side of the next session, a way into the hour-by-hour detail
 * (a modal, so the grid gets a viewport rather than a card column), and the
 * provider's attribution, which its licence requires.
 *
 * `weather` is optional and independent of the schedule: a page with no
 * forecast loaded, or a race that has already run, renders exactly the table
 * this component rendered before.
 */
export function RaceWriteupWeekendSchedule({
  race,
  timeZone,
  timeZoneLabel,
  weather,
  now,
  outcomes,
  getLockAt,
}: {
  race: ScheduleRace;
  getLockAt?: (session: SessionType) => number;
  /** Weekend page only: a line under each session that has run or is running. */
  outcomes?: readonly ScheduleOutcome[];
  timeZone: string;
  timeZoneLabel: string;
  weather?: RaceWeather | null;
  /** Required alongside `weather`: decides which session is the next one. */
  now?: number;
}) {
  const units = useUnitSystem();
  const sessions: readonly (readonly [
    string,
    number | undefined,
    SessionType?,
  ])[] = race.hasSprint
    ? [
        ['Practice 1', race.fp1StartAt],
        ['Sprint Qualifying', race.sprintQualiStartAt, 'sprint_quali'],
        ['Sprint', race.sprintStartAt, 'sprint'],
        ['Qualifying', race.qualiStartAt, 'quali'],
        ['Grand Prix', race.raceStartAt, 'race'],
      ]
    : [
        ['Practice 1', race.fp1StartAt],
        ['Practice 2', race.fp2StartAt],
        ['Practice 3', race.fp3StartAt],
        ['Qualifying', race.qualiStartAt, 'quali'],
        ['Grand Prix', race.raceStartAt, 'race'],
      ];

  const {
    activeTimeZone,
    showViewerTime,
    setInViewerTime,
    showToggle,
    viewerZone,
  } = useSessionTimeView(timeZone);
  const firstStartAt = race.fp1StartAt ?? race.raceStartAt;
  const activeZoneLabel = showViewerTime
    ? (formatTimeZoneAbbreviation(firstStartAt, viewerZone!) ?? 'Your time')
    : timeZoneLabel;

  const forecast = weather?.forecast ?? null;
  const weatherSessions = forecast ? buildWeatherSessions(race) : [];
  const nextSession =
    forecast && now !== undefined
      ? nextWeatherSession(weatherSessions, now)
      : null;
  const alert =
    forecast && nextSession ? forecastAlert(forecast, nextSession) : null;
  // The row that leads is the next session whose picks lock, the same row
  // the landing hero tags "Next lock". It used to be the next session to run
  // (a practice, often), which put the page's one highlight on a session that
  // takes no picks. The forecast alert above still reads the next session to
  // run: that is a question about weather, not about picks.
  function acceptsPicks(
    session: SessionType | undefined,
    start: number | undefined,
  ) {
    if (!session || now === undefined) {
      return false;
    }
    const deadline = getLockAt?.(session) ?? start;
    return deadline !== undefined && deadline > now;
  }
  const nextLockSession = sessions.find(([, start, session]) =>
    acceptsPicks(session, start),
  )?.[2];

  return (
    // Named for assistive technology rather than by a visible heading. A
    // heading here would have read "Schedule and weather" over five rows
    // that say `Practice 1 · Fri 13:30 · 28°C`, which is the redundant
    // heading `docs/product-voice.md` rules out: the table states its own
    // subject. `WeekendScheduleList` on the dashboard is named the same way.
    <section
      aria-label={forecast ? 'Schedule and weather' : 'Weekend schedule'}
      className="@container"
    >
      {/* The column head, in the timing-sheet sense: what unit the figures
          below are in, and the control that changes it. The zone label and the
          toggle are pinned to opposite edges rather than sharing one group at
          the right. Grouped, the label's width was the toggle's left edge, so
          switching to a zone with a shorter name ("Madrid time" to "SAST")
          slid the whole control sideways under the cursor that had just
          clicked it. */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="gpp-mono text-xs font-semibold tracking-wide text-text-muted uppercase">
          {activeZoneLabel}
        </span>
        {showToggle ? (
          <WeatherTimeToggle
            showViewerTime={showViewerTime}
            onTimeViewChange={setInViewerTime}
          />
        ) : null}
      </div>
      <dl className="grid gap-y-1">
        {sessions.map(([label, timestamp, sessionType]) => {
          const session = weatherSessions.find(
            (candidate) => candidate.startsAt === timestamp,
          );
          const summary =
            forecast && session
              ? summarizeSessionWindow(forecast, session)
              : null;
          const isNext = !!sessionType && sessionType === nextLockSession;
          const takesPicks = acceptsPicks(sessionType, timestamp);
          return (
            <div
              key={label}
              className={`race-timing-row ${forecast ? 'with-weather' : ''} ${isNext ? 'next-lock' : ''}`}
            >
              <dt className="col-start-2 row-start-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold @md:text-base">
                {label}
                {isNext ? (
                  <span className="gpp-mono text-[0.6875rem] tracking-wide whitespace-nowrap uppercase">
                    Next lock
                  </span>
                ) : takesPicks ? (
                  <span className="gpp-mono text-[0.6875rem] text-text-muted">
                    Picks
                  </span>
                ) : null}
              </dt>
              {forecast &&
                (summary ? (
                  <dd className="race-forecast flex items-center gap-1.5 text-sm">
                    <WeatherIcon
                      conditionCode={summary.conditionCode}
                      className="h-4 w-4 shrink-0"
                    />
                    {/* The word is for the eye; the full line is what a
                        screen reader hears, since it cannot open the hours
                        on a glance. */}
                    <span className="sr-only">
                      {sessionWeatherLine(summary, { wind: true, units })}
                    </span>
                    <span aria-hidden>{weatherWord(summary)}</span>
                  </dd>
                ) : (
                  // A session with no forecast keeps a dash in the column.
                  <dd className="race-forecast">
                    <span className="sr-only">
                      {timestamp !== undefined &&
                      now !== undefined &&
                      timestamp < now
                        ? 'Has run'
                        : 'Not yet forecast'}
                    </span>
                    <span className="text-sm" aria-hidden>
                      &mdash;
                    </span>
                  </dd>
                ))}
              <SessionTime timestamp={timestamp} timeZone={activeTimeZone} />
              <SessionOutcomeLine
                outcome={outcomes?.find(
                  (candidate) => candidate.startsAt === timestamp,
                )}
              />
            </div>
          );
        })}
      </dl>
      {forecast && now !== undefined && (
        <WeekendWeatherDetail
          weather={weather!}
          race={race}
          now={now}
          alert={alert}
          timeZoneLabel={activeZoneLabel}
          timeZone={activeTimeZone}
          showToggle={showToggle}
          showViewerTime={showViewerTime}
          onTimeViewChange={setInViewerTime}
        />
      )}
    </section>
  );
}

/**
 * The session's top three under its row: driver codes for the eye, full
 * names for a screen reader. A session still running says so, because its
 * order is the live timing feed's and not the official classification.
 */
function SessionOutcomeLine({
  outcome,
}: {
  outcome: ScheduleOutcome | undefined;
}) {
  if (!outcome || outcome.top.length === 0) {
    return null;
  }
  const names = outcome.top.map((driver) => driver.displayName).join(', ');
  return (
    <dd className="col-span-full mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
      {outcome.live ? (
        <span className="gpp-mono rounded-xs bg-warning-muted px-1.5 text-[0.6875rem] text-warning">
          Live
        </span>
      ) : null}
      <span className="sr-only">
        {outcome.live ? `Running order: ${names}` : `Top three: ${names}`}
      </span>
      <span aria-hidden className="gpp-mono flex gap-3">
        {outcome.top.map((driver, index) => (
          <span key={driver.code}>
            <span className="text-text-disabled">{index + 1}</span>{' '}
            <span className="text-text">{driver.code}</span>
          </span>
        ))}
      </span>
    </dd>
  );
}
