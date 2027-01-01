import { api } from '@convex-generated/api';
import type { Doc } from '@convex-generated/dataModel';
import { formatLockCountdown } from '@grandprixpicks/shared/picks';
import { getRaceTimeZoneFromSlug } from '@grandprixpicks/shared/raceTimezones';
import { Link } from '@tanstack/react-router';

import { CodePlate } from '@/components/night/CodePlate';
import { RaceFlag } from '@/components/RaceFlag';
import { SprintBadge } from '@/components/SprintBadge';
import { useQuery } from '@/integrations/convex/query';
import { useCountdown } from '@/lib/date';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import {
  getNextSessionLock,
  getWeekendSessionStarts,
} from '@/lib/raceSessions';
import { SESSION_LABELS } from '@/lib/sessions';
import { useNow } from '@/lib/testing/now';
import { useUserDateFormat } from '@/lib/useUserDateFormat';
import { weekendDates } from '@/lib/weekendDates';

type Race = Doc<'races'>;

/** One round on the calendar. The next one is the yellow row, with its times. */
export function RaceCard({ race, isNext }: { race: Race; isNext?: boolean }) {
  const countryCode = getCountryCodeForRace(race);
  const dates = weekendDates(
    race,
    getRaceTimeZoneFromSlug(race.slug) ?? 'UTC',
    { month: 'short' },
  );
  const flag = countryCode ? (
    <RaceFlag countryCode={countryCode} size="md" className="shrink-0" />
  ) : (
    <span className="w-9 shrink-0" />
  );

  if (isNext) {
    return (
      <Link
        to="/races/$raceSlug"
        params={{ raceSlug: race.slug }}
        className="night-row night-you block px-3 py-4 md:px-5 md:py-5"
      >
        {/* The only row that says so out loud; the colour says it to the eye. */}
        <span className="sr-only">Next race: </span>
        <div className="flex items-center gap-3 md:gap-5">
          {flag}
          <div className="min-w-0 flex-1">
            <h2 className="text-3xl leading-none font-black tracking-[-0.03em] text-balance md:text-5xl">
              {race.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-bold md:text-lg">
              Round {race.round} · {dates}
              {race.hasSprint ? <SprintBadge /> : null}
            </div>
          </div>
        </div>
        <NextRaceTimes race={race} />
      </Link>
    );
  }

  const isCancelled = race.status === 'cancelled';
  return (
    <Link
      to="/races/$raceSlug"
      params={{ raceSlug: race.slug }}
      className="night-row grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 px-3 py-2.5 md:grid-cols-[2rem_auto_minmax(0,1fr)_auto] md:gap-x-5 md:px-5"
    >
      <span className="hidden text-lg font-black text-text-muted tabular-nums md:block">
        <span className="sr-only">Round </span>
        {race.round}
      </span>
      {flag}
      <div className="flex min-w-0 items-center gap-3">
        <h2 className="text-xl leading-tight font-black tracking-[-0.02em] md:text-2xl">
          {race.name}
        </h2>
        {race.hasSprint ? (
          <span className="hidden md:block">
            <SprintBadge />
          </span>
        ) : null}
      </div>
      <div className="col-start-2 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 md:col-start-auto md:mt-0 md:justify-end md:gap-x-6">
        <span className="font-bold whitespace-nowrap text-text-muted">
          {dates}
        </span>
        {race.hasSprint ? (
          <span className="md:hidden">
            <SprintBadge />
          </span>
        ) : null}
        {isCancelled ? (
          <span className="night-chip px-2 py-1 text-sm">Called off</span>
        ) : race.status === 'finished' ? (
          <RaceTopThree race={race} />
        ) : null}
      </div>
    </Link>
  );
}

/** Its sessions in the reader's own time, and how long until the next lock. */
function NextRaceTimes({ race }: { race: Race }) {
  const now = useNow();
  const { formatDate, formatTime } = useUserDateFormat();
  const untilRace = useCountdown(race.raceStartAt);
  const nextLock =
    race.status === 'upcoming' ? getNextSessionLock(race, now) : null;
  const status = nextLock
    ? `${SESSION_LABELS[nextLock.session]} locks in ${formatLockCountdown(nextLock.lockAt - now)}`
    : race.raceStartAt > now
      ? `${untilRace} until race`
      : 'Waiting for results';

  return (
    <span className="mt-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <span className="grid grid-cols-2 gap-x-5 gap-y-1 md:flex md:gap-x-7">
        {getWeekendSessionStarts(race).map((entry) => (
          <span key={entry.type} className="leading-tight">
            <span className="block font-bold">
              {SESSION_LABELS[entry.type]}
            </span>
            <span className="block tabular-nums" suppressHydrationWarning>
              {formatDate(entry.startAt)}, {formatTime(entry.startAt)}
            </span>
          </span>
        ))}
      </span>
      <span
        className="text-xl font-black tabular-nums md:text-2xl"
        suppressHydrationWarning
      >
        {status}
      </span>
    </span>
  );
}

/** Who finished on the podium. Holds its height, so nothing moves on arrival. */
function RaceTopThree({ race }: { race: Race }) {
  const results = useQuery(api.results.getEnrichedTop5BySession, {
    raceId: race._id,
  });
  const topThree = (results?.race ?? []).slice(0, 3);
  return (
    <ol
      aria-label={topThree.length > 0 ? 'Top three' : undefined}
      className="flex h-10 items-center gap-1 max-md:w-full md:h-11 md:min-w-52 md:justify-end md:gap-1.5"
    >
      {topThree.map((driver) => (
        <li key={driver.driverId} className="flex">
          <CodePlate
            code={driver.code}
            team={driver.team}
            className="max-md:min-w-13! max-md:text-base!"
          />
        </li>
      ))}
    </ol>
  );
}
