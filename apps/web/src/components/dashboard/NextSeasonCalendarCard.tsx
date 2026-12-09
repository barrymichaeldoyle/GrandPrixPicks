import { api } from '@convex-generated/api';
import { getCountryCodeForRaceSlug } from '@grandprixpicks/shared/raceCountries';
import { CalendarDays } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@/integrations/convex/query';

import { CalendarSubscribe } from '@/components/CalendarSubscribe';
import { railCardActionClass } from '@/components/dashboard/RailCardAction';
import { RaceFlag } from '@/components/RaceFlag';
import { useUserDateFormat } from '@/lib/useUserDateFormat';

/** Enough to answer "when does it start, and what comes next". */
const ROUNDS_SHOWN = 5;

/**
 * The opening rounds of next season, for the winter.
 *
 * Shown only on the off-season dashboard (the parent decides), and only once
 * next season's calendar is seeded: `listCurrentSeason` is the season of the
 * next round to lock, so its upcoming rounds are next year's. Reads the seeded
 * races rather than `calendar2027.ts` so the dates here are the ones picks lock
 * on, and each row opens a race page that has the session times. When round 1
 * opens for picks the picker takes over the dashboard and this goes.
 *
 * Race day is printed in the circuit's own time zone: Las Vegas races on a
 * Saturday night that is Sunday in Europe, and F1 bills it as the Saturday.
 */
export function NextSeasonCalendarCard() {
  const current = useQuery(api.races.listCurrentSeason, {});
  const { formatInTimeZone } = useUserDateFormat();

  const rounds = (current?.races ?? [])
    .filter((race) => race.status === 'upcoming')
    .slice(0, ROUNDS_SHOWN);
  if (current === undefined || rounds.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="next-season-calendar"
      className="overflow-hidden rounded-lg border border-border bg-surface"
    >
      <div className="p-4">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-accent" aria-hidden />
          <h2
            id="next-season-calendar"
            className="text-xs font-medium text-text-muted"
          >
            {current.season} calendar
          </h2>
        </div>
        <ul className="mt-3 divide-y divide-border">
          {rounds.map((race) => {
            const countryCode = getCountryCodeForRaceSlug(race.slug);
            return (
              <li key={race._id}>
                <Link
                  to="/races/$raceSlug"
                  params={{ raceSlug: race.slug }}
                  className="flex items-center gap-2.5 py-2.5 text-sm hover:text-accent pointer-coarse:min-h-11"
                >
                  {countryCode ? (
                    <RaceFlag countryCode={countryCode} size="sm" />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate font-medium text-text">
                    {race.name.replace(/ Grand Prix$/, ' GP')}
                  </span>
                  {race.hasSprint ? (
                    <span className="shrink-0 text-xs text-sprint-text">
                      Sprint
                    </span>
                  ) : null}
                  <span
                    className="gpp-mono w-14 shrink-0 text-right text-xs text-text-muted"
                    suppressHydrationWarning
                  >
                    {formatInTimeZone(
                      race.raceStartAt,
                      race.timeZone ?? 'UTC',
                      {
                        day: 'numeric',
                        month: 'short',
                      },
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        {/* The lock feed already carries next season, so a winter subscriber
            gets every 2027 lock without coming back. Shares its "done" flag
            with the offer under the weekend card: once is enough. */}
        <CalendarSubscribe surface="next_season_calendar" />
      </div>
      <Link to="/races" className={railCardActionClass}>
        Full calendar
      </Link>
    </section>
  );
}
