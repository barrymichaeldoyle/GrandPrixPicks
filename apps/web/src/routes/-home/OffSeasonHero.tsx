import { Link } from '@tanstack/react-router';
import type { CSSProperties } from 'react';

import { TeamCar } from '@/components/night/TeamCar';
import { OffSeasonReminder } from '@/components/OffSeasonReminder';

import { GuestSeasonPicks } from './GuestSeasonPicks';
import {
  daysUntilRaceDay,
  raceDayAt,
  seasonPicksPhase,
  startLights,
} from '@grandprixpicks/shared/startLights';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { CALENDAR_2027 } from '@/lib/calendar2027';
import {
  CompetitionSection,
  type SeasonPodium,
  type WeekendBoard,
} from './CompetitionSection';
import { upcomingSeason } from '@/lib/nextSeason';

/**
 * The first round of the 2027 calendar still to race, with whole days to its
 * race day. Null once the calendar has run out, which by then means the 2027
 * rounds are seeded and the race hero has taken over.
 */
export function nextOpener(now: number) {
  const round = CALENDAR_2027.find(
    (candidate) => raceDayAt(candidate.raceDate) > now,
  );
  return round ? { round, days: daysUntilRaceDay(round.raceDate, now) } : null;
}

/** "Sun 14 Mar", from an ISO race date. */
function formatRaceDay(raceDate: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
    .format(Date.parse(`${raceDate}T00:00:00Z`))
    .replace(',', '');
}

const GRID_TEAMS = [
  'McLaren',
  'Mercedes',
  'Ferrari',
  'Aston Martin',
  'Cadillac',
  'Red Bull Racing',
];

/** Cars lined up under the lights: two columns, each a little behind. */
function StartingGrid() {
  return (
    <div
      aria-hidden="true"
      className="night-panel mx-auto -mt-3 grid max-w-[31rem] grid-cols-3 gap-x-1 gap-y-2 bg-row-hover px-5 pt-8 pb-4"
    >
      {GRID_TEAMS.map((team, index) => (
        <TeamCar
          key={team}
          team={team}
          className={index < 3 ? '-translate-x-[6%]' : 'translate-x-[6%]'}
        />
      ))}
    </div>
  );
}

/**
 * The landing hero between seasons: a start gantry over a grid of cars.
 *
 * Five lights, one per milestone on the way to round 1 (`startLights`), lit as
 * each passes, so the page changes through the winter instead of showing the
 * same countdown for three months. Beside it the next playable date, the one
 * thing to do now (an email when picks open, then the season picks themselves,
 * which a visitor can make before signing up) and the podium showing how the last
 * season ended.
 */
export function OffSeasonHero({
  podium,
  weekendBoard = null,
  now,
}: {
  podium: SeasonPodium | null;
  weekendBoard?: WeekendBoard | null;
  now: number;
}) {
  const opener = nextOpener(now);
  // The header's reminder button names the same season (`ShellHeader`).
  const nextSeason = upcomingSeason(now);
  const lights = startLights(now, nextSeason, opener?.round ?? null);
  const seasonPicks = seasonPicksPhase(now, nextSeason);
  const nextLight = lights.find((light) => !light.lit);

  let litIndex = 0;

  return (
    <>
      <section
        aria-labelledby="landing-hero-title"
        data-landing-hero-cta="true"
      >
        <div className="landing-frame grid grid-cols-1 items-center gap-10 py-9 sm:py-14 lg:grid-cols-[1.15fr_1fr] lg:gap-12 lg:py-20">
          <div>
            <h1
              id="landing-hero-title"
              className="gpp-display text-[clamp(3rem,14vw,5.5rem)] wrap-anywhere lg:text-[clamp(4rem,7vw,5.75rem)]"
            >
              {seasonPicks?.phase === 'open' ? (
                <>Who takes the title?</>
              ) : seasonPicks ? (
                <>
                  Season picks{' '}
                  {seasonPicks.opens
                    ? `open on ${seasonPicks.opens}`
                    : 'open soon'}
                </>
              ) : opener ? (
                <>
                  Lights out in {opener.days}{' '}
                  {opener.days === 1 ? 'day' : 'days'}
                </>
              ) : (
                <>Predict the F1 Top 5 in {nextSeason}</>
              )}
            </h1>
            <p className="mt-5 max-w-lg text-lg font-bold text-balance text-text sm:text-xl">
              {seasonPicks ? (
                <>
                  Pick the {nextSeason} F1 championship Top 5 by{' '}
                  {seasonPicks.locks}.
                </>
              ) : opener ? (
                <>Predict the F1 Top 5 in {nextSeason}.</>
              ) : null}
            </p>
            <div className="mt-6">
              {seasonPicks?.phase === 'open' ? (
                <GuestSeasonPicks season={nextSeason} />
              ) : (
                <OffSeasonReminder
                  season={nextSeason}
                  className="w-full max-w-lg"
                />
              )}
            </div>
          </div>
          <div className="min-w-0">
            <ol
              className="gpp-start-lights text-center"
              aria-label={`On the way to ${nextSeason}`}
            >
              {lights.map((light) => {
                const order = light.lit ? litIndex++ : 0;
                return (
                  <li
                    key={light.key}
                    className="gpp-start-light"
                    aria-current={light === nextLight ? 'step' : undefined}
                    data-lit={light.lit ? 'true' : undefined}
                    style={{ '--light-order': order } as CSSProperties}
                  >
                    <span className="gpp-start-light-pod" aria-hidden>
                      <span className="gpp-start-light-bulb" />
                      <span className="gpp-start-light-bulb" />
                    </span>
                    <span className="sr-only">
                      <span
                        className={
                          light === nextLight
                            ? 'font-semibold text-accent'
                            : undefined
                        }
                      >
                        {light.label}
                      </span>
                      {light.date ? (
                        <span className="block">{light.date}</span>
                      ) : null}
                      <span className="sr-only">
                        {light.lit ? ', done' : ', to come'}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
            <StartingGrid />

            {opener && (
              <Link
                to="/f1-2027-calendar"
                onClick={() =>
                  captureAnalyticsEvent('landing_hero_cta_clicked', {
                    placement: 'off_season_calendar',
                  })
                }
                className="mx-auto mt-3 flex min-h-11 w-fit items-center text-center text-sm font-bold text-text hover:text-accent"
              >
                Round {opener.round.round} · {opener.round.name} Grand Prix ·{' '}
                {formatRaceDay(opener.round.raceDate)}
                <span aria-hidden className="ml-2">
                  →
                </span>
              </Link>
            )}
          </div>
        </div>
      </section>
      <CompetitionSection
        board={weekendBoard}
        podium={podium}
        picksAnchorId={null}
      />
    </>
  );
}
