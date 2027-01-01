import { api } from '@convex-generated/api';
import { ANONYMOUS_NAME } from '@grandprixpicks/shared/displayName';
import { seasonRecapPath } from '@grandprixpicks/shared/seasonRecap';
import type { FunctionReturnType } from 'convex/server';
import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { formatPts } from '@/lib/points';
import { PlayerHelmet } from '@/components/night/PlayerHelmet';
import { Button } from '@/components/Button/Button';
import { RaceFlag } from '@/components/RaceFlag';
import { ShareOnXButton } from '@/components/ShareOnXButton';
import { SharePicksButton } from '@/components/SharePicksButton';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import { buildSeasonRecapShareText } from '@/lib/share';
import { siteConfig } from '@/lib/site';

export type OffSeasonRecap = NonNullable<
  FunctionReturnType<typeof api.seasonRecap.getMyOffSeasonRecap>
>;

const LINK_CLASS =
  'night-link inline-flex min-h-11 items-center gap-1 text-base';

/**
 * The dashboard's lead card between seasons (`docs/season-rollover.md`).
 *
 * Takes the place of the weekend picks card while there is no race to pick
 * and the last season is complete; `seasonRecap.getMyOffSeasonRecap` decides
 * both. Every figure is from the season board (Top 5 plus H2H, as
 * `/leaderboard` ranks it): the champion is its P1 and the viewer's rank and
 * points are their row on it, under the leaderboard's own "Rank" and "Points".
 * They are the figures the viewer's recap page leads with, so the card, the
 * page it links to and the post the share buttons write all say the same
 * thing.
 * The champion is named only to a viewer with no season of their own: on
 * "Your 2026 season" it is someone else's result.
 */
export function DashboardSeasonCard({
  offSeason,
}: {
  offSeason: OffSeasonRecap;
}) {
  const { season, champions, viewer } = offSeason;
  const username = viewer?.username ?? null;
  const bestWeekend = viewer?.bestWeekend ?? null;
  const bestWeekendCountry = bestWeekend
    ? getCountryCodeForRace({ slug: bestWeekend.raceSlug })
    : null;

  return (
    <section
      className="pb-8 text-center md:pb-4"
      aria-labelledby="dashboard-season-title"
      data-testid="dashboard-season-card"
    >
      {/* `h1`: with no weekend on the page, the season is its subject. */}
      <h1 id="dashboard-season-title" className="night-title">
        {viewer ? `Your ${season} season` : `${season} season`}
      </h1>

      <dl className="mx-auto mt-6 flex max-w-xl flex-wrap justify-center gap-x-10 gap-y-5">
        {/* The champion stands in for a season of the viewer's own: a player
            who scored gets their own figures instead. */}
        {viewer === null && champions.length > 0 ? (
          <Fact label={champions.length > 1 ? 'Champions' : 'Champion'}>
            <span className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              {champions.map((champion) => (
                <ChampionName key={champion.userId} {...champion} />
              ))}
            </span>
          </Fact>
        ) : null}
        {viewer ? (
          <>
            {viewer.rank === null ? null : (
              <Fact label="Rank">
                P{viewer.rank}
                <span className="text-text-muted"> of {viewer.players}</span>
              </Fact>
            )}
            <Fact label="Points">{viewer.points}</Fact>
            {bestWeekend ? (
              <Fact label="Best weekend">
                <Link
                  to="/races/$raceSlug"
                  params={{ raceSlug: bestWeekend.raceSlug }}
                  className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2.5 text-text hover:text-accent"
                >
                  {bestWeekendCountry ? (
                    <RaceFlag countryCode={bestWeekendCountry} size="sm" />
                  ) : null}
                  <span>{bestWeekend.raceName}</span>
                  <span className="text-text-muted">
                    {bestWeekend.rank !== null
                      ? `P${bestWeekend.rank} of ${bestWeekend.players}`
                      : formatPts(bestWeekend.points)}
                  </span>
                </Link>
              </Fact>
            ) : null}
          </>
        ) : null}
      </dl>

      <div className="mt-6 flex flex-col items-center gap-3">
        {viewer && username ? (
          <>
            <Button asChild size="lg" className="w-full max-w-md px-3!">
              <Link
                to="/p/$username/season"
                params={{ username }}
                search={{ season, from: undefined, fromLabel: undefined }}
              >
                See your season
              </Link>
            </Button>
            <SeasonShareButtons
              season={season}
              username={username}
              viewer={viewer}
            />
          </>
        ) : (
          <Link
            to="/leaderboard"
            search={{ time: 'season' }}
            className={LINK_CLASS}
          >
            Full standings
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm font-bold text-text-muted">{label}</dt>
      <dd className="mt-1 text-2xl leading-tight font-black text-text">
        {children}
      </dd>
    </div>
  );
}

function ChampionName(champion: OffSeasonRecap['champions'][number]) {
  const { username } = champion;
  const name = (
    <>
      <PlayerHelmet player={champion} className="w-8 shrink-0" />
      <span className="truncate font-semibold">
        {username ?? ANONYMOUS_NAME}
      </span>
    </>
  );
  // No profile to link to without a username.
  return username ? (
    <Link
      to="/p/$username"
      params={{ username }}
      search={{ from: undefined, fromLabel: undefined }}
      className="flex min-w-0 items-center gap-2 text-text hover:text-accent"
    >
      {name}
    </Link>
  ) : (
    <span className="flex min-w-0 items-center gap-2 text-text">{name}</span>
  );
}

/** The recap page's own share pair, with the text and link it uses. */
function SeasonShareButtons({
  season,
  username,
  viewer,
}: {
  season: number;
  username: string;
  viewer: NonNullable<OffSeasonRecap['viewer']>;
}) {
  const url = `${siteConfig.url}${seasonRecapPath(username, season)}`;
  const text = buildSeasonRecapShareText({
    season,
    points: viewer.points,
    rank: viewer.rank,
    players: viewer.players,
    bestWeekend: viewer.bestWeekend,
    seasonComplete: true,
    accountHandle: siteConfig.social.x.handle,
  });
  return (
    <div className="flex items-center gap-2">
      <SharePicksButton
        appearance="outline"
        text={text}
        url={url}
        analyticsProps={{ surface: 'dashboard_season_card' }}
      />
      <ShareOnXButton
        text={text}
        url={url}
        analyticsEvent="season_recap_shared_x"
        analyticsProps={{ season, surface: 'dashboard_season_card' }}
      />
    </div>
  );
}
