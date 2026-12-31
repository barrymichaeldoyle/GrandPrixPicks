import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';

import { CodePlate } from '@/components/night/CodePlate';
import { RaceVideoLink } from '@/components/RaceVideoLink';
import {
  SessionClassification,
  type ClassifiedDriver,
  type ResultAmendment,
} from '@/components/race-weekend/SessionClassification';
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
 * What a session produced: its classification, or the running order of a
 * session in progress. Matched to its row by start time.
 */
export type ScheduleOutcome = {
  startsAt: number;
  live: boolean;
  /** Everyone, in order. The row shows the first three. */
  order: readonly ClassifiedDriver[];
  amendment?: ResultAmendment;
  highlights?: { videoId: string | undefined; kind: VideoKind };
};

type VideoKind = Parameters<typeof RaceVideoLink>[0]['kind'];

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

/**
 * Every session of the weekend, practice included, as one row each. A row that
 * has run shows its first three and opens to the full classification; the next
 * session whose picks lock is the yellow one; the rest show their start time.
 *
 * `weather` and `outcomes` are optional: without them this is the timetable.
 */
export function RaceWriteupWeekendSchedule({
  race,
  timeZone,
  timeZoneLabel,
  weather,
  now,
  outcomes,
  newestFirst = false,
  onOpenResults,
  getLockAt,
}: {
  race: ScheduleRace;
  getLockAt?: (session: SessionType) => number;
  /** Weekend page only: the sessions that have run or are running. */
  outcomes?: readonly ScheduleOutcome[];
  /** A finished weekend leads with the Grand Prix. */
  newestFirst?: boolean;
  onOpenResults?: () => void;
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
  // The yellow row is the next session whose picks lock, not the next to run,
  // which is often a practice.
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

  const rows = newestFirst
    ? // Practice times were not always kept; "to be confirmed" is no use after.
      sessions.filter(([, start]) => start !== undefined).reverse()
    : sessions;

  return (
    <section
      aria-label={forecast ? 'Schedule and weather' : 'Weekend schedule'}
    >
      <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-text-muted">
          {activeZoneLabel}
        </span>
        {showToggle ? (
          <WeatherTimeToggle
            showViewerTime={showViewerTime}
            onTimeViewChange={setInViewerTime}
          />
        ) : null}
      </div>
      <ol className="grid gap-2">
        {rows.map(([label, timestamp, sessionType]) => {
          const session = weatherSessions.find(
            (candidate) => candidate.startsAt === timestamp,
          );
          return (
            <SessionRow
              key={label}
              label={label}
              timestamp={timestamp}
              timeZone={activeTimeZone}
              isNext={!!sessionType && sessionType === nextLockSession}
              summary={
                forecast && session
                  ? summarizeSessionWindow(forecast, session)
                  : null
              }
              units={units}
              outcome={outcomes?.find(
                (candidate) => candidate.startsAt === timestamp,
              )}
              onOpen={onOpenResults}
            />
          );
        })}
      </ol>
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

function SessionRow({
  label,
  timestamp,
  timeZone,
  isNext,
  summary,
  units,
  outcome,
  onOpen,
}: {
  label: string;
  timestamp: number | undefined;
  timeZone: string;
  isNext: boolean;
  summary: ReturnType<typeof summarizeSessionWindow>;
  units: ReturnType<typeof useUnitSystem>;
  outcome: ScheduleOutcome | undefined;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const order = outcome?.order ?? [];
  const hasRun = order.length > 0;
  const expandable = hasRun && !outcome?.live;

  const row = (
    <>
      <span className="min-w-0 flex-1 md:flex md:items-baseline md:gap-4">
        <span className="block text-[1.0625rem] leading-tight font-black max-[23.75rem]:text-base md:text-xl">
          {label}
          {isNext ? <span className="sr-only">, next lock</span> : null}
        </span>{' '}
        <span className="mt-0.5 flex items-center gap-1.5 text-sm leading-tight font-bold text-text-muted md:order-first md:mt-0 md:w-52 md:text-base">
          <SessionDay timestamp={timestamp} timeZone={timeZone} />
          {summary ? (
            <>
              <WeatherIcon
                conditionCode={summary.conditionCode}
                className="size-4 shrink-0"
              />
              <span className="sr-only">
                {sessionWeatherLine(summary, { wind: true, units })}
              </span>
              {hasRun ? null : <span aria-hidden>{weatherWord(summary)}</span>}
            </>
          ) : null}
        </span>
      </span>
      {outcome?.live ? (
        <span className="night-chip bg-page px-2 py-1 text-sm">Live</span>
      ) : null}
      {hasRun ? (
        <>
          <span className="sr-only">
            {outcome?.live ? 'Running order' : 'Top three'}:{' '}
            {order
              .slice(0, 3)
              .map((driver) => driver.displayName)
              .join(', ')}
          </span>
          <span aria-hidden className="flex gap-1 md:gap-2">
            {order.slice(0, 3).map((driver) => (
              <CodePlate
                key={driver.code}
                code={driver.code}
                team={driver.team}
                className="max-[23.75rem]:min-w-[3.125rem] max-[23.75rem]:text-base md:min-w-[4.75rem] md:text-xl"
              />
            ))}
          </span>
        </>
      ) : (
        <SessionClock timestamp={timestamp} timeZone={timeZone} />
      )}
      {expandable ? (
        <ChevronDown
          className={`size-5 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          strokeWidth={4}
          aria-hidden
        />
      ) : null}
    </>
  );
  const rowClass =
    'flex min-h-12 w-full items-center gap-1.5 px-2.5 py-2 text-left md:min-h-14 md:gap-3 md:px-4';

  return (
    <li className={`night-row overflow-hidden ${isNext ? 'night-you' : ''}`}>
      {expandable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => {
            setOpen(!open);
            if (!open) {
              onOpen?.();
            }
          }}
          className={`${rowClass} hover:bg-row-hover focus-visible:-outline-offset-4`}
        >
          {row}
        </button>
      ) : (
        <div className={rowClass}>{row}</div>
      )}
      {/* Closed, not absent: the whole classification stays in the HTML for a
          reader who arrives from search. */}
      {expandable ? (
        <div id={panelId} hidden={!open} className="px-2.5 pt-1 pb-4 md:px-4">
          <SessionClassification order={order} amendment={outcome?.amendment} />
          {outcome?.highlights ? (
            <RaceVideoLink
              videoId={outcome.highlights.videoId}
              kind={outcome.highlights.kind}
              className="mt-3"
            />
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function SessionDay({
  timestamp,
  timeZone,
}: {
  timestamp?: number;
  timeZone: string;
}) {
  if (timestamp === undefined) {
    return <span>To be confirmed</span>;
  }
  return (
    <span className="whitespace-nowrap">
      {new Intl.DateTimeFormat('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone,
      }).format(timestamp)}
    </span>
  );
}

function SessionClock({
  timestamp,
  timeZone,
}: {
  timestamp?: number;
  timeZone: string;
}) {
  if (timestamp === undefined) {
    return null;
  }
  return (
    <time
      className="text-xl font-black tabular-nums md:text-2xl"
      dateTime={new Date(timestamp).toISOString()}
    >
      {new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone,
      }).format(timestamp)}
    </time>
  );
}
