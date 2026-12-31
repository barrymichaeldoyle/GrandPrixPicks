import type { Doc } from '@convex-generated/dataModel';
import { Link } from '@tanstack/react-router';
import { ChevronDown } from 'lucide-react';

import { CodePlate } from '@/components/night/CodePlate';
import { pickPool, type RosterDriver } from '@/lib/roster';
import { PICKS_ANCHOR, useRegisterPicksAnchor } from '@/lib/picksAnchor';
import {
  useClerkRuntimeControl,
  useClerkWarmHandlers,
} from '@/integrations/clerk/runtime-control';

import { WeekendPickEntry } from './WeekendPickEntry';

type DriverRecord = RosterDriver;

/**
 * The signed-out way into an open race. It renders from loader data, so it is
 * in the server-rendered HTML.
 *
 * The button opens the Top 5 picker directly (try-before-signup): visitors
 * build their picks first and only sign in to save them. The link under it
 * keeps returning players one tap from signing in.
 *
 * That link goes through `requestSignIn`, not Clerk's `SignInButton`:
 * `/races/*` is a Clerk-free route, so there is no provider on the page for a
 * Clerk component to find and mounting one threw the whole route into the error
 * boundary for exactly the audience this exists to serve.
 */
export function SignedOutRacePreview({
  race,
  onStartPicks,
}: {
  race: Doc<'races'>;
  onStartPicks: () => void;
}) {
  const { requestSignIn } = useClerkRuntimeControl();
  const warmHandlers = useClerkWarmHandlers();
  useRegisterPicksAnchor();

  return (
    <div id={PICKS_ANCHOR} tabIndex={-1}>
      <WeekendPickEntry
        race={race}
        onStartPicks={onStartPicks}
        signInLink={
          <button
            type="button"
            {...warmHandlers}
            onClick={() => requestSignIn()}
            className="min-h-11 text-base font-bold text-text-soft underline-offset-4 hover:underline"
          >
            Already playing? Sign in
          </button>
        }
      />
    </div>
  );
}

/** Who is racing, by team, for a visitor who has not picked yet. */
export function SeasonDriverGrid({
  season,
  drivers,
}: {
  season: number;
  drivers: DriverRecord[];
}) {
  if (drivers.length === 0) {
    return null;
  }
  // The roster arrives with `includeNotRacing`, so a driver who has lost the
  // seat for this round is in it, carrying `drivers.team` (their *current*
  // team) as a fallback. That is right for resolving a saved pick and wrong
  // here: this list is who is in a car, and unfiltered it put Verstappen,
  // Hadjar and Lawson in the same Red Bull for Madrid.
  const teams = groupByTeam(pickPool(drivers));
  return (
    <details className="group night-row mt-2">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-2.5 text-[1.0625rem] font-black md:min-h-14 md:px-4 md:text-xl [&::-webkit-details-marker]:hidden">
        {season} driver grid
        <ChevronDown
          className="size-5 transition-transform duration-200 group-open:rotate-180"
          strokeWidth={4}
          aria-hidden
        />
      </summary>
      <ul className="grid gap-x-12 gap-y-2 px-2.5 pt-1 pb-3 sm:grid-cols-2 md:px-4">
        {teams.map(({ team, drivers: teamDrivers }) => (
          <li key={team} className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate font-bold">{team}</span>
            <span className="flex shrink-0 gap-1.5">
              {teamDrivers.map((driver) => (
                <span key={driver._id}>
                  <CodePlate code={driver.code} team={driver.team} />
                  <span className="sr-only">{driver.displayName}</span>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="px-2.5 pb-4 md:px-4">
        <Link to="/f1-standings" className="gpp-touch-target night-link">
          {season} F1 championship standings
        </Link>
      </p>
    </details>
  );
}

/**
 * Group the roster by team, preserving first-seen order (the roster arrives
 * sorted by driver name, so teams surface in a stable order). Team-less drivers
 * fall under an "Unassigned" bucket rather than being dropped.
 *
 * Takes the racing subset only: see the call site.
 */
function groupByTeam(
  drivers: DriverRecord[],
): { team: string; drivers: DriverRecord[] }[] {
  const order: string[] = [];
  const byTeam = new Map<string, DriverRecord[]>();

  for (const driver of drivers) {
    const team = driver.team ?? 'Unassigned';
    if (!byTeam.has(team)) {
      byTeam.set(team, []);
      order.push(team);
    }
    byTeam.get(team)?.push(driver);
  }

  return order.map((team) => ({ team, drivers: byTeam.get(team) ?? [] }));
}
