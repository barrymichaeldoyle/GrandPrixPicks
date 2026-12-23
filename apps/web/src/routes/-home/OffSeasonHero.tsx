import { Link } from '@tanstack/react-router';
import type { CSSProperties } from 'react';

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
import { podiumClasses } from '@/lib/podium';
import { upcomingSeason } from '@/lib/nextSeason';

/** As `home.getHomePageData` returns it between seasons. */
export type SeasonPodium = {
  season: number;
  players: readonly {
    rank: number;
    userId: string;
    username: string;
    points: number;
  }[];
};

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

const POINTS = new Intl.NumberFormat('en-GB');

/**
 * The landing hero between seasons: a start gantry.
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
  now,
}: {
  podium: SeasonPodium | null;
  now: number;
}) {
  const opener = nextOpener(now);
  // The header's reminder button names the same season (`ShellHeader`).
  const nextSeason = upcomingSeason(now);
  const lights = startLights(now, nextSeason, opener?.round ?? null);
  const seasonPicks = seasonPicksPhase(now, nextSeason);
  const nextLight = lights.find((light) => !light.lit);
  const players = podium?.players ?? [];
  let litIndex = 0;

  return (
    <section aria-labelledby="landing-hero-title" data-landing-hero-cta="true">
      <div className="season-grid">
        <div className="landing-frame grid grid-cols-1 items-center gap-10 py-9 sm:py-14 lg:grid-cols-[1.15fr_1fr] lg:gap-12 lg:py-20">
          <div>
            <p className="gpp-mono flex items-center gap-3 text-xs font-semibold tracking-widest text-white uppercase before:h-3 before:w-5 before:-skew-x-20 before:bg-accent">
              {nextSeason} · F1 predictions
            </p>
            <h1
              id="landing-hero-title"
              className="mt-4 text-[clamp(1.875rem,9.5vw,4.75rem)] leading-[0.96] font-black tracking-display text-balance wrap-anywhere text-white uppercase italic lg:text-[clamp(3rem,5.25vw,4.75rem)]"
            >
              {seasonPicks ? (
                <>
                  Season picks{' '}
                  <span className="block text-accent">
                    {seasonPicks.phase === 'open'
                      ? 'are open'
                      : seasonPicks.opens
                        ? `open on ${seasonPicks.opens}`
                        : 'open soon'}
                  </span>
                </>
              ) : opener ? (
                <>
                  Lights out in{' '}
                  <span className="text-accent">
                    {opener.days} {opener.days === 1 ? 'day' : 'days'}
                  </span>
                </>
              ) : (
                <>Predict the F1 Top 5 in {nextSeason}</>
              )}
            </h1>
            <p className="mt-4 max-w-lg text-base text-pretty text-white sm:text-lg">
              {seasonPicks ? (
                <>
                  Predict the {nextSeason} championship Top 5 and every
                  team-mate battle before testing starts on {seasonPicks.locks}.
                </>
              ) : opener ? (
                <>Predict the F1 Top 5 in {nextSeason}.</>
              ) : null}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
              {seasonPicks?.phase === 'open' ? (
                <GuestSeasonPicks season={nextSeason} />
              ) : (
                <OffSeasonReminder
                  season={nextSeason}
                  className="w-full max-w-lg"
                />
              )}
              <div className="flex flex-wrap items-center gap-x-5 text-sm [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center">
                <Link
                  to="/f1-2027-calendar"
                  onClick={() =>
                    captureAnalyticsEvent('landing_hero_cta_clicked', {
                      placement: 'off_season_calendar',
                    })
                  }
                  className="font-semibold text-white hover:text-accent"
                >
                  {nextSeason} calendar
                </Link>
                <Link
                  to="/how-to-play"
                  className="font-semibold text-white hover:text-accent"
                >
                  How to play
                </Link>
              </div>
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
                    <span className="gpp-mono mt-2.5 block text-[0.625rem] leading-tight text-white min-[360px]:text-[0.6875rem] sm:text-xs">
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

            {opener && (
              <p className="mx-auto mt-6 w-fit border-t border-white/30 px-1 pt-4 text-center text-xs font-semibold text-white sm:text-sm">
                Round {opener.round.round} · {opener.round.name} Grand Prix ·{' '}
                {formatRaceDay(opener.round.raceDate)}
              </p>
            )}
          </div>
        </div>
      </div>
      {podium && players.length > 0 && (
        <div className="border-y border-white/10 bg-broadcast-row">
          <div className="landing-frame grid grid-cols-1 items-center gap-2 py-3 lg:grid-cols-[auto_1fr] lg:gap-8 lg:py-5">
            <Link
              to="/leaderboard"
              search={{ time: 'season' }}
              className="inline-flex min-h-9 items-center gap-2 text-sm font-black text-white uppercase italic hover:text-accent"
            >
              {podium.season} final standings <span aria-hidden>→</span>
            </Link>
            <ol className="grid grid-cols-1 gap-1 md:grid-cols-3 md:gap-4">
              {players.map((player) => (
                <li key={player.userId} className="min-w-0">
                  <Link
                    to="/p/$username"
                    params={{ username: player.username }}
                    search={{ from: undefined, fromLabel: undefined }}
                    className="flex min-h-11 items-center gap-3 bg-broadcast-base pr-3 text-sm font-semibold hover:bg-broadcast-hover"
                  >
                    <span
                      className={`gpp-mono grid min-h-11 w-10 shrink-0 place-items-center ${podiumClasses(player.rank) ?? 'text-text'}`}
                    >
                      P{player.rank}
                    </span>
                    <span className="truncate">{player.username}</span>
                    <span className="gpp-mono ml-auto shrink-0">
                      {POINTS.format(player.points)} pts
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
