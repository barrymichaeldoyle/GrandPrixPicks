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
      <div className="broadcast-field">
        <div className="mx-auto grid max-w-(--page-max) items-center gap-7 px-4 py-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_31rem] lg:gap-10 lg:py-16">
          <div>
            <p className="gpp-mono text-xs font-semibold tracking-wider text-white uppercase">
              {nextSeason} · F1 predictions
            </p>
            <h1
              id="landing-hero-title"
              className="mt-4 text-[clamp(2.25rem,5.7vw,5rem)] leading-[0.96] font-black tracking-display text-balance text-white uppercase italic"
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
                    <span className="gpp-mono mt-2.5 block text-[0.6875rem] leading-tight text-white sm:text-xs">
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
              <p className="mt-5 text-center text-sm font-medium text-white">
                Round {opener.round.round} · {opener.round.name} Grand Prix ·{' '}
                {formatRaceDay(opener.round.raceDate)}
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="bg-broadcast-base">
        <div className="mx-auto grid max-w-(--page-max) items-center gap-5 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_31rem] lg:gap-10">
          <div>
            {seasonPicks?.phase === 'open' ? (
              <GuestSeasonPicks season={nextSeason} />
            ) : (
              <OffSeasonReminder
                season={nextSeason}
                className="w-full max-w-lg"
              />
            )}
            <div className="mt-2 flex flex-wrap items-center gap-x-5 text-sm [&_a]:inline-flex [&_a]:min-h-11">
              <Link
                to="/f1-2027-calendar"
                onClick={() =>
                  captureAnalyticsEvent('landing_hero_cta_clicked', {
                    placement: 'off_season_calendar',
                  })
                }
                className="text-text underline decoration-border-strong underline-offset-4 hover:decoration-text"
              >
                {nextSeason} calendar
              </Link>
              <Link
                to="/how-to-play"
                className="text-text underline decoration-border-strong underline-offset-4 hover:decoration-text"
              >
                How to play
              </Link>
            </div>
          </div>
          {podium && players.length > 0 && (
            <div className="min-w-0">
              <Link
                to="/leaderboard"
                search={{ time: 'season' }}
                className="mb-2 inline-flex min-h-8 items-center gap-2 font-bold text-white uppercase italic hover:text-accent"
              >
                {podium.season} final standings <span aria-hidden>→</span>
              </Link>
              <ol className="grid gap-1">
                {players.map((player) => (
                  <li key={player.userId}>
                    <Link
                      to="/p/$username"
                      params={{ username: player.username }}
                      search={{ from: undefined, fromLabel: undefined }}
                      className="flex min-h-11 items-center gap-3 bg-broadcast-row pr-4 text-sm font-semibold hover:bg-broadcast-hover"
                    >
                      <span
                        className={`gpp-mono grid min-h-11 w-12 shrink-0 place-items-center ${podiumClasses(player.rank) ?? 'text-text'}`}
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
          )}
        </div>
      </div>
    </section>
  );
}
