import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Button, primaryButtonStyles } from '@/components/Button/Button';
import { Flag } from '@/components/Flag';
import { NewsArt, type NewsDriver } from '@/components/race-weekend/NewsArt';
import { WeatherIcon } from '@/components/weather/WeatherIcon';
import { WeatherTimeToggle } from '@/components/weather/WeatherTimeToggle';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { formatTimeZoneAbbreviation } from '@/lib/date';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import type { HeroLap as HeroLapShape } from '@/lib/circuitContent';
import { formatWeekendSpan } from '@/lib/weekendSpan';
import { useSessionTimeView } from '@/lib/sessionTimeView';
import { useUnitSystem } from '@/lib/useUnitSystem';
import {
  buildWeatherSessions,
  sessionWeatherLine,
  summarizeSessionWindow,
  temperatureFigure,
  weatherWord,
  type RaceWeather,
} from '@/lib/weatherPresentation';

import {
  accessibleSegment,
  IMMINENT_MS,
  segmentsFor,
  unitWord,
} from './countdown';

/**
 * The landing hero: the race weekend. The place, when the picks lock and the
 * one button lead; the circuit is the picture. Under them, when each session
 * runs and what the paddock is talking about.
 *
 * Between seasons `OffSeasonHero` takes over. With no race to show at all this
 * falls back to the bare product line and the calendar.
 */

export type LandingHeroRace = {
  name: string;
  slug: string;
  round: number;
  hasSprint?: boolean;
  fp1StartAt?: number;
  fp2StartAt?: number;
  fp3StartAt?: number;
  sprintQualiStartAt?: number;
  sprintStartAt?: number;
  qualiStartAt?: number;
  raceStartAt: number;
};

/** As `home.getHomePageData` projects it through `loadNewsHeadlines`. */
export type LandingNews = {
  total: number;
  items: readonly {
    key: string;
    headline: string;
    sourceName: string;
    driverCodes: readonly string[];
    /** Set only when every driver the story names drives for this team. */
    team: string | null;
    /** When the source published it, ms epoch, if the source dates it. */
    sourcePublishedAt?: number | null;
    /** The story names a session whose picks it could change. */
    affectsPicks?: boolean;
  }[];
};

type ScheduleRow = {
  key: string;
  label: string;
  startAt: number | undefined;
  /** Whether picks are scored in this session. Practice is not. */
  scored: boolean;
};

function scheduleRows(race: LandingHeroRace): ScheduleRow[] {
  return race.hasSprint
    ? [
        {
          key: 'fp1',
          label: 'Practice 1',
          startAt: race.fp1StartAt,
          scored: false,
        },
        {
          key: 'sprint_quali',
          label: 'Sprint Qualifying',
          startAt: race.sprintQualiStartAt,
          scored: true,
        },
        {
          key: 'sprint',
          label: 'Sprint',
          startAt: race.sprintStartAt,
          scored: true,
        },
        {
          key: 'quali',
          label: 'Qualifying',
          startAt: race.qualiStartAt,
          scored: true,
        },
        {
          key: 'race',
          label: 'Grand Prix',
          startAt: race.raceStartAt,
          scored: true,
        },
      ]
    : [
        {
          key: 'fp1',
          label: 'Practice 1',
          startAt: race.fp1StartAt,
          scored: false,
        },
        {
          key: 'fp2',
          label: 'Practice 2',
          startAt: race.fp2StartAt,
          scored: false,
        },
        {
          key: 'fp3',
          label: 'Practice 3',
          startAt: race.fp3StartAt,
          scored: false,
        },
        {
          key: 'quali',
          label: 'Qualifying',
          startAt: race.qualiStartAt,
          scored: true,
        },
        {
          key: 'race',
          label: 'Grand Prix',
          startAt: race.raceStartAt,
          scored: true,
        },
      ];
}

/** "Las Vegas Grand Prix" → ["Las Vegas", "Grand Prix"]. */
export function splitRaceName(name: string): [string, string | null] {
  const match = /^(.*\S)\s+(Grand Prix)$/.exec(name);
  return match ? [match[1]!, match[2]!] : [name, null];
}

function dayAndTime(timestamp: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).formatToParts(timestamp);
  function part(type: Intl.DateTimeFormatPartTypes) {
    return parts.find((entry) => entry.type === type)?.value ?? '';
  }
  return { day: part('weekday'), time: `${part('hour')}:${part('minute')}` };
}

export function LandingHero({
  race,
  lap = null,
  lockSession,
  now,
  weather,
  news,
  drivers = [],
  cta,
}: {
  race: LandingHeroRace | null;
  /** The circuit's outline, beside the race name (`loadHeroLap`). */
  lap?: HeroLapShape | null;
  /** The next session whose picks lock, or null when none is left. */
  lockSession: { label: string; startAt: number } | null;
  now: number;
  weather: RaceWeather | null;
  news: LandingNews | null;
  /** The grid, for who a headline names (`NewsArt`). */
  drivers?: readonly NewsDriver[];
  cta: ReactNode;
}) {
  if (!race) {
    return (
      <section className="pt-10 pb-12" aria-labelledby="landing-hero-title">
        <div className="landing-frame">
          <h1 id="landing-hero-title" className="gpp-display max-w-3xl">
            Predict the F1 Top 5
          </h1>
          <div className="mt-8">{cta}</div>
        </div>
      </section>
    );
  }

  const circuit = getCircuitForRace(race.slug);
  const flagCode = getCountryCodeForRace(race);
  const [place, suffix] = splitRaceName(race.name);
  const items = news?.items ?? [];

  return (
    <section aria-labelledby="landing-hero-title" className="pt-7 sm:pt-12">
      <div className="landing-frame">
        <div className="night-opener grid items-center gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div>
            <p className="flex items-center gap-2.5 text-sm font-bold text-text">
              {flagCode ? <Flag code={flagCode} size="md" /> : null}
              <span>
                Round {race.round}
                {' · '}
                {formatWeekendSpan(race, circuit?.timeZone ?? 'UTC')}
              </span>
            </p>

            {/*
             * One sentence to a screen reader and a search engine: "Predict
             * the F1 Top 5 at the Las Vegas Grand Prix". The spaces between the
             * block spans are load-bearing for the same reason: without them
             * the text content runs the words together.
             */}
            <h1 id="landing-hero-title" className="mt-4">
              <span className="block text-lg leading-tight font-bold text-text sm:text-2xl">
                Predict the F1 Top 5 at the
              </span>{' '}
              <span className="gpp-display mt-2 block">{place}</span>
              {suffix ? (
                <>
                  {' '}
                  <span className="mt-1 block text-3xl leading-none font-black tracking-display text-text sm:text-4xl">
                    {suffix}
                  </span>
                </>
              ) : null}
            </h1>

            {lockSession ? (
              <HeroCountdown
                label={lockSession.label}
                lockAt={lockSession.startAt}
                now={now}
                trackTimeZone={circuit?.timeZone ?? 'UTC'}
              />
            ) : null}

            <div className="mt-6">{cta}</div>
          </div>
          {lap ? <HeroLap lap={lap} /> : null}
        </div>

        <HeroSchedule
          race={race}
          lockAt={lockSession?.startAt ?? null}
          now={now}
          weather={weather}
          trackTimeZone={circuit?.timeZone ?? 'UTC'}
          locality={circuit?.locality ?? null}
        />

        {items.length > 0 ? (
          <HeroNews
            place={place}
            raceSlug={race.slug}
            racePath={`/races/${race.slug}`}
            total={news?.total ?? items.length}
            items={items}
            drivers={drivers}
            now={now}
          />
        ) : null}
      </div>
    </section>
  );
}

/**
 * The circuit in the race page's line (`CircuitDrawing`), without its corners:
 * the hero loads the outline alone. One car runs it once, and then it is still.
 */
function HeroLap({ lap }: { lap: HeroLapShape }) {
  return (
    <svg
      className="mx-auto block max-h-52 w-full max-w-md lg:max-h-96 lg:max-w-none"
      viewBox={`-40 -40 ${lap.width + 80} ${lap.height + 80}`}
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d={lap.d} stroke="var(--ink)" strokeWidth={62} />
        <path d={lap.d} stroke="var(--button-accent)" strokeWidth={44} />
        <path d={lap.d} stroke="var(--row-hover)" strokeWidth={28} />
        <path className="gpp-hero-lap-car" d={lap.d} pathLength={1000} />
      </g>
    </svg>
  );
}

function HeroCountdown({
  label,
  lockAt,
  now,
  trackTimeZone,
}: {
  label: string;
  lockAt: number;
  now: number;
  trackTimeZone: string;
}) {
  const { activeTimeZone } = useSessionTimeView(trackTimeZone);
  const msRemaining = lockAt - now;
  const segments = segmentsFor(msRemaining);
  const imminent = msRemaining < IMMINENT_MS;
  const { day, time } = dayAndTime(lockAt, activeTimeZone);
  // The track's own abbreviation rather than the words "track time": the
  // server renders track time and the browser swaps in the viewer's zone, and
  // "track time" was wide enough to wrap the label under the digits on a phone,
  // so the swap pulled everything below up 50px (CLS 0.137). Two
  // abbreviations are near enough the same width.
  const zone = formatTimeZoneAbbreviation(lockAt, activeTimeZone);
  const spoken = imminent
    ? 'under a minute'
    : segments.map(accessibleSegment).join(', ');

  return (
    <div className="mt-6 flex flex-wrap items-end gap-x-7 gap-y-2">
      <p
        className="text-sm text-text-muted sm:min-w-[12.5rem] sm:pb-1.5 sm:text-base"
        aria-hidden="true"
      >
        <span className="block font-black text-text">
          {label} picks lock in
        </span>
        <span className="tabular-nums">
          {day} {time}
          {zone ? ` ${zone}` : null}
        </span>
      </p>
      {/* The label and digits are for the eye; this sentence is what is
          announced, once. */}
      <p className="sr-only">
        {label} picks lock in {spoken}, at {day} {time}
        {zone ? ` ${zone}` : null}.
      </p>
      <p className="flex items-start gap-4 sm:gap-5" aria-hidden="true">
        {imminent ? (
          <span className="gpp-hero-digits">Locking</span>
        ) : (
          segments.map((segment) => (
            <span key={segment.unit} className="flex flex-col">
              <span className="gpp-hero-digits">
                {String(segment.value).padStart(2, '0')}
              </span>
              <span className="mt-1 text-xs text-text-muted">
                {unitWord(segment)}
              </span>
            </span>
          ))
        )}
      </p>
    </div>
  );
}

function HeroSchedule({
  race,
  lockAt,
  now,
  weather,
  trackTimeZone,
  locality,
}: {
  race: LandingHeroRace;
  lockAt: number | null;
  now: number;
  weather: RaceWeather | null;
  trackTimeZone: string;
  locality: string | null;
}) {
  const units = useUnitSystem();
  const {
    activeTimeZone,
    showViewerTime,
    setInViewerTime,
    showToggle,
    viewerZone,
  } = useSessionTimeView(trackTimeZone);
  const firstStartAt = race.fp1StartAt ?? race.raceStartAt;
  const zoneLabel = showViewerTime
    ? `Your time, ${formatTimeZoneAbbreviation(firstStartAt, viewerZone!) ?? 'local'}`
    : locality
      ? `${locality} time`
      : 'Track time';
  const forecast = weather?.forecast ?? null;
  // Each session's window, so a running session reads as live rather than
  // done, and a forecast can be matched to it.
  const sessionWindows = buildWeatherSessions(race);

  return (
    <section
      aria-label={forecast ? 'Schedule and weather' : 'Weekend schedule'}
      className="mt-8"
    >
      {/* What the times below are in, and the control that changes it. The
          toggle keeps to the right edge, so a zone with a longer name cannot
          slide it under the cursor. */}
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className="flex flex-wrap items-baseline gap-x-3 text-sm font-bold text-text">
          {zoneLabel}
          {forecast ? (
            <span className="text-xs font-normal text-text-muted">
              Forecast:{' '}
              <a
                href={weather!.attribution.url}
                className="underline underline-offset-2 hover:text-text"
                rel="noreferrer"
                target="_blank"
              >
                {weather!.attribution.name}
              </a>
              {weather!.isStale ? ' (last available)' : null}
            </span>
          ) : null}
        </p>
        {showToggle ? (
          <WeatherTimeToggle
            showViewerTime={showViewerTime}
            onTimeViewChange={setInViewerTime}
          />
        ) : null}
      </div>

      <ol className="mt-2 grid gap-1.5 sm:grid-cols-5 sm:gap-2">
        {scheduleRows(race).map((row) => {
          const isLock = row.startAt !== undefined && row.startAt === lockAt;
          const session = sessionWindows.find(
            (candidate) => candidate.startsAt === row.startAt,
          );
          const started = row.startAt !== undefined && row.startAt <= now;
          const past = started && (!session || session.endsAt <= now);
          const live = started && !past;
          const summary =
            forecast && session && !past
              ? summarizeSessionWindow(forecast, session)
              : null;
          const when =
            row.startAt === undefined
              ? null
              : dayAndTime(row.startAt, activeTimeZone);
          const badge = isLock
            ? 'Next lock'
            : live
              ? 'Live'
              : row.scored && !started
                ? 'Picks'
                : null;
          return (
            <li
              key={row.key}
              className={`gpp-hero-session night-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-3 py-2 sm:flex sm:flex-col sm:items-start sm:py-3 lg:px-4 ${
                isLock ? 'night-you' : ''
              } ${past ? 'bg-panel-deep! [&_*]:!text-text-muted' : ''}`}
            >
              <p className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-tight font-bold text-text">
                {row.label}
                {badge ? (
                  <span
                    className={`rounded-sm px-1.5 py-0.5 text-xs font-black whitespace-nowrap ${
                      isLock
                        ? 'bg-ink text-text-on-accent'
                        : live
                          ? 'bg-text text-ink'
                          : 'bg-ink text-text'
                    }`}
                  >
                    {badge}
                  </span>
                ) : null}
                {past ? <span className="sr-only">Has run</span> : null}
              </p>
              <p className="col-start-2 row-start-1 flex items-baseline gap-1.5 whitespace-nowrap tabular-nums sm:mt-auto sm:pt-2">
                {when ? (
                  <>
                    <span className="text-sm text-text-muted">{when.day}</span>
                    <span
                      className={`text-xl leading-none font-black tracking-tight lg:text-3xl ${
                        row.scored ? 'text-text' : 'text-text-muted'
                      }`}
                    >
                      {when.time}
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-text-muted">TBC</span>
                )}
              </p>
              {summary ? (
                <p className="col-span-2 flex items-center gap-1.5 text-sm text-text sm:mt-1.5">
                  <WeatherIcon
                    conditionCode={summary.conditionCode}
                    className="h-4 w-4 shrink-0"
                  />
                  <span className="sr-only">
                    {sessionWeatherLine(summary, { units })}
                  </span>
                  <span aria-hidden="true">
                    {weatherWord(summary)}{' '}
                    {temperatureFigure(Math.round(summary.temperatureC), units)}
                  </span>
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * The weekend's news: a picture of who each story is about (`NewsArt`), and
 * the headline. The text lives on the race page, so each links into its card.
 */
function HeroNews({
  place,
  raceSlug,
  racePath,
  total,
  items,
  drivers,
  now,
}: {
  place: string;
  raceSlug: string;
  racePath: string;
  total: number;
  items: LandingNews['items'];
  drivers: readonly NewsDriver[];
  now: number;
}) {
  function track(target: string) {
    captureAnalyticsEvent('landing_news_clicked', {
      race_slug: raceSlug,
      target,
    });
  }

  return (
    <section aria-labelledby="landing-hero-news" className="mt-8">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h2 id="landing-hero-news" className="text-xl font-black text-text">
          {place} news
        </h2>
        <Link
          to={racePath}
          hash="weekend-news"
          className="night-link inline-flex min-h-11 items-center text-sm font-bold"
          onClick={() => track('writeup')}
        >
          {total === 1 ? 'Read the story' : `All ${total} stories`}
        </Link>
      </div>
      <ol className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {items.map((item) => (
          <li key={item.key} className="max-sm:[&:nth-child(n+4)]:hidden">
            <Link
              to={racePath}
              hash={`news-${item.key}`}
              className="group flex items-start gap-3 lg:flex-col"
              onClick={() => track('headline')}
            >
              <NewsArt headline={item.headline} drivers={drivers} />
              <span className="min-w-0">
                {/* The one thing a player needs from a headline before
                    reading it. */}
                {item.affectsPicks ? (
                  <span className="mb-1 block w-fit rounded-sm bg-text px-1.5 py-0.5 text-xs font-black text-ink">
                    Affects picks
                  </span>
                ) : null}
                <span className="block leading-snug font-bold text-pretty text-text group-hover:text-accent">
                  {item.headline}
                </span>
                <span className="mt-1 block text-xs text-text-muted">
                  {item.sourceName}
                  {item.sourcePublishedAt ? (
                    <> · {publishedAgo(item.sourcePublishedAt, now)}</>
                  ) : null}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * "40m ago", "3h ago", "2d ago". Against the hero's own `now`, which the
 * server and the first client render share, so it hydrates cleanly and then
 * moves on with the countdown.
 */
export function publishedAgo(publishedAt: number, now: number): string {
  const minutes = Math.max(1, Math.floor((now - publishedAt) / 60_000));
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  return `${Math.floor(hours / 24)}d ago`;
}

/** Scrolls to the embedded picker. Present on desktop too, since the picker sits below the fold on short viewports. */
export function ScrollToPicksCta({ targetId }: { targetId: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <a
        href={`#${targetId}`}
        className={`${primaryButtonStyles('lg')} max-sm:w-full`}
        // Suppresses the duplicate CTA in the app header while this page owns
        // the action (see `.gpp-public-header-cta` in styles.css). The header
        // button takes it back the moment this scrolls away.
        data-landing-hero-cta="true"
        onClick={() =>
          captureAnalyticsEvent('landing_hero_cta_clicked', {
            placement: 'hero',
          })
        }
      >
        Make your picks
      </a>
    </div>
  );
}

/**
 * Between seasons there is no session to lock and no picker to embed, so the
 * hero points at the calendar instead of a deadline that does not exist.
 */
export function BrowseRacesCta() {
  return (
    <Button asChild variant="primary" size="lg" className="max-sm:w-full">
      <Link to="/races">See the race calendar</Link>
    </Button>
  );
}
