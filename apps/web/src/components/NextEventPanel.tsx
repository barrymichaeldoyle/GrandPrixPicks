import { api } from '@convex-generated/api';
import { useQuery } from '@/integrations/convex/query';

import { Flag } from '@/components/Flag';
import { useMinuteCountdown } from '@/lib/date';
import { useUserDateFormat } from '@/lib/useUserDateFormat';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import {
  getNextSessionLockAt,
  getWeekendSessionStarts,
} from '@/lib/raceSessions';
import { SESSION_LABELS, type SessionType } from '@/lib/sessions';

/**
 * The next race and when it locks, beside a signed-out gate.
 *
 * Fetched client-side rather than in a route loader on purpose: a loader would
 * put this query on the SSR path of `/settings` and `/notifications` for
 * signed-in visitors too, who never see this panel. The grid track it sits in
 * is a fixed width, so arriving late moves nothing.
 */
export function NextEventPanel() {
  const race = useQuery(api.races.getNextRace);
  if (!race) {
    return null;
  }
  return <NextEvent race={race} />;
}

function NextEvent({ race }: { race: NonNullable<RaceDoc> }) {
  const lockAt = getNextSessionLockAt(race);
  // Minute precision on a 30s tick, not `useCountdown`'s seconds: this panel
  // sits on a page where nothing else moves, so a seconds column would be the
  // only motion on screen and pull the eye off the one action.
  const countdown = useMinuteCountdown(lockAt, 'Locked');
  const sessions = getWeekendSessionStarts(race);
  const nextSession = sessions.find((entry) => entry.startAt >= lockAt);
  const countryCode = getCountryCodeForRace(race);
  const circuit = getCircuitForRace(race.slug);

  return (
    <aside aria-labelledby="next-event-heading" className="night-panel p-5">
      <h2 id="next-event-heading" className="text-sm font-bold text-text-muted">
        Next event
      </h2>

      <div className="mt-3 flex items-center gap-2.5">
        {countryCode ? (
          <Flag code={countryCode} size="sm" className="shrink-0" />
        ) : null}
        <p className="text-2xl leading-tight font-black text-text">
          {race.name}
        </p>
      </div>
      <p className="gpp-reading-meta mt-1 text-text-muted">
        Round {race.round}
        {circuit && !race.name.includes(circuit.locality)
          ? ` · ${circuit.locality}`
          : ''}
      </p>

      <div className="mt-4">
        <p className="text-sm font-bold text-text-muted">
          {nextSession
            ? `${SESSION_LABELS[nextSession.type]} locks in`
            : 'Locks in'}
        </p>
        {/* Ticks client-side, so the server and the first client frame
            disagree by design. */}
        <p
          suppressHydrationWarning
          className="mt-1 text-3xl font-black text-accent tabular-nums"
        >
          {countdown}
        </p>
      </div>

      {sessions.length > 0 ? (
        <ul className="mt-4 space-y-1">
          {sessions.map((entry) => (
            <SessionRow
              key={entry.type}
              type={entry.type}
              startAt={entry.startAt}
            />
          ))}
        </ul>
      ) : null}
    </aside>
  );
}

function SessionRow({ type, startAt }: { type: SessionType; startAt: number }) {
  // The viewer's saved timezone and locale when signed in, the device's
  // otherwise, with the server's own values through hydration.
  const { formatDate, formatTime } = useUserDateFormat();
  return (
    <li className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-sm font-bold text-text">
        {SESSION_LABELS[type]}
      </span>
      <span className="text-sm text-text-muted tabular-nums">
        {formatDate(startAt)} {formatTime(startAt)}
      </span>
    </li>
  );
}

type RaceDoc = ReturnType<typeof useQuery<typeof api.races.getNextRace>>;
