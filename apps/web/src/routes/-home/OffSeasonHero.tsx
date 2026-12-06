import { Link } from '@tanstack/react-router';
import type { CSSProperties } from 'react';

import { OffSeasonReminder } from '@/components/OffSeasonReminder';
import { SignInActionButton } from '@/integrations/clerk/SignInActionButton';
import {
  daysUntilRaceDay,
  raceDayAt,
  seasonPicksPhase,
  seasonPicksSentence,
  startLights,
} from '@grandprixpicks/shared/startLights';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { CALENDAR_2027 } from '@/lib/calendar2027';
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
 * same countdown for three months. Under it the count to round 1, the one
 * thing to do now (an email when picks open) and one line on how the last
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
  const picksSentence = seasonPicksSentence(seasonPicks, nextSeason);
  const players = podium?.players ?? [];
  const champion = players[0];
  const chasers = players.slice(1);
  let litIndex = 0;

  return (
    <section
      className="relative overflow-hidden border-b border-border"
      aria-labelledby="landing-hero-title"
    >
      <div className="mx-auto flex w-full max-w-(--page-max) flex-col items-center px-4 pt-10 pb-12 text-center sm:pt-14 lg:pb-16">
        <ol
          className="gpp-start-lights"
          aria-label={`On the way to ${nextSeason}`}
        >
          {lights.map((light) => {
            const order = light.lit ? litIndex++ : 0;
            return (
              <li
                key={light.key}
                className="gpp-start-light"
                data-lit={light.lit ? 'true' : undefined}
                style={{ '--light-order': order } as CSSProperties}
              >
                <span className="gpp-start-light-pod" aria-hidden>
                  <span className="gpp-start-light-bulb" />
                  <span className="gpp-start-light-bulb" />
                </span>
                <span className="gpp-mono mt-2.5 block text-[0.6875rem] leading-tight text-text-muted sm:text-xs">
                  <span className={light.lit ? 'text-text' : undefined}>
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

        <h1
          id="landing-hero-title"
          className="gpp-display-h2 mt-9 text-[clamp(2.75rem,8vw,5.5rem)] text-text sm:mt-11"
        >
          {opener ? (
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

        <p className="mt-4 max-w-2xl text-base text-pretty text-text-muted sm:text-lg">
          {picksSentence ? (
            <>
              <span className="text-text">{picksSentence.lead}</span>
              {picksSentence.rest}{' '}
            </>
          ) : (
            <>Predict the F1 Top 5 in {nextSeason}. </>
          )}
          {opener ? (
            <>
              Round 1 is the{' '}
              <span className="text-text">{opener.round.name} Grand Prix</span>{' '}
              on{' '}
              <span className="text-text">
                {formatRaceDay(opener.round.raceDate)}
              </span>
              .
            </>
          ) : null}
        </p>

        {seasonPicks?.phase === 'open' ? (
          <SignInActionButton size="md" className="mt-7" data-page-cta="true">
            Make your season picks
          </SignInActionButton>
        ) : (
          <OffSeasonReminder
            season={nextSeason}
            className="mt-7 w-full max-w-md text-left"
          />
        )}

        <div className="mt-9 flex flex-col items-center gap-3 text-sm text-text-muted">
          {champion && podium ? (
            <p>
              {podium.season} champion{' '}
              <Link
                to="/p/$username"
                params={{ username: champion.username }}
                search={{ from: undefined, fromLabel: undefined }}
                className="font-semibold text-podium-gold underline decoration-transparent underline-offset-4 hover:decoration-podium-gold"
              >
                {champion.username}
              </Link>
              <span className="gpp-mono">
                {' '}
                · {POINTS.format(champion.points)} pts
              </span>
              {chasers.length > 0 ? (
                <span className="hidden sm:inline">
                  {', ahead of '}
                  {chasers.map((player, index) => (
                    <span key={player.userId}>
                      {index > 0 ? ' and ' : null}
                      <Link
                        to="/p/$username"
                        params={{ username: player.username }}
                        search={{ from: undefined, fromLabel: undefined }}
                        className="text-text underline decoration-transparent underline-offset-4 hover:decoration-text"
                      >
                        {player.username}
                      </Link>
                    </span>
                  ))}
                </span>
              ) : null}
            </p>
          ) : null}
          <p className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            {champion ? (
              <Link
                to="/leaderboard"
                search={{ time: 'season' }}
                className="text-text underline decoration-border-strong underline-offset-4 hover:decoration-text"
              >
                Final standings
              </Link>
            ) : null}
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
          </p>
        </div>
      </div>
    </section>
  );
}
