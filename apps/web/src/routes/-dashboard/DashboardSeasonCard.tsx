import { api } from '@convex-generated/api';
import { ANONYMOUS_NAME } from '@grandprixpicks/shared/displayName';
import { seasonRecapPath } from '@grandprixpicks/shared/seasonRecap';
import type { FunctionReturnType } from 'convex/server';
import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { Avatar } from '@/components/Avatar';
import { RaceFlag } from '@/components/RaceFlag';
import { ShareOnXButton } from '@/components/ShareOnXButton';
import { SharePicksButton } from '@/components/SharePicksButton';
import { weekendCardShell } from '@/components/WeekendCardSkeleton';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import { buildSeasonRecapShareText } from '@/lib/share';
import { siteConfig } from '@/lib/site';

export type OffSeasonRecap = NonNullable<
  FunctionReturnType<typeof api.seasonRecap.getMyOffSeasonRecap>
>;

const LINK_CLASS =
  'inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent-hover pointer-coarse:min-h-11';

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
 *
 * `leading` as for the picks card (`weekendCardShell`): false while the race
 * that just finished leads the page from the feed above.
 */
export function DashboardSeasonCard({
  offSeason,
  leading,
}: {
  offSeason: OffSeasonRecap;
  leading: boolean;
}) {
  const { season, champions, viewer } = offSeason;
  const username = viewer?.username ?? null;
  const bestWeekend = viewer?.bestWeekend ?? null;
  const bestWeekendCountry = bestWeekend
    ? getCountryCodeForRace({ slug: bestWeekend.raceSlug })
    : null;

  return (
    <section
      className={weekendCardShell(leading)}
      aria-labelledby="dashboard-season-title"
      data-testid="dashboard-season-card"
    >
      <div className="broadcast-field p-4 sm:p-5">
        {/* `h1` for the reason the picks card gives: with no weekend on the
            page, the season is the page's subject. */}
        <h1
          id="dashboard-season-title"
          className="text-xl leading-tight font-extrabold tracking-tight text-white uppercase italic sm:text-2xl"
        >
          {viewer ? `Your ${season} season` : `${season} season`}
        </h1>
      </div>

      <dl className="grid gap-1 bg-page py-1 [&>div]:bg-broadcast-row">
        {/* The champion stands in for a season of the viewer's own: a player
            who scored gets their own figures instead. */}
        {viewer === null && champions.length > 0 ? (
          <Row label={champions.length > 1 ? 'Champions' : 'Champion'}>
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {champions.map((champion) => (
                <ChampionName key={champion.userId} {...champion} />
              ))}
            </span>
          </Row>
        ) : null}
        {viewer ? (
          <>
            {viewer.rank === null ? null : (
              <Row label="Rank">
                <span className="gpp-mono text-text">
                  P{viewer.rank}
                  <span className="text-text-muted"> of {viewer.players}</span>
                </span>
              </Row>
            )}
            <Row label="Points">
              <span className="gpp-mono font-semibold text-accent">
                {viewer.points}
              </span>
            </Row>
            {bestWeekend ? (
              <Row label="Best weekend">
                <span className="flex min-w-0 items-center justify-between gap-3">
                  <Link
                    to="/races/$raceSlug"
                    params={{ raceSlug: bestWeekend.raceSlug }}
                    className="flex min-w-0 items-center gap-2 text-text hover:text-accent"
                  >
                    {bestWeekendCountry ? (
                      <RaceFlag
                        countryCode={bestWeekendCountry}
                        size="sm"
                        className="shrink-0 overflow-hidden rounded-sm border border-border"
                      />
                    ) : null}
                    <span className="truncate">{bestWeekend.raceName}</span>
                  </Link>
                  <span className="gpp-mono shrink-0 text-text">
                    {bestWeekend.rank !== null
                      ? `P${bestWeekend.rank} of ${bestWeekend.players}`
                      : `${bestWeekend.points} pts`}
                  </span>
                </span>
              </Row>
            ) : null}
          </>
        ) : null}
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 sm:px-5">
        {viewer && username ? (
          <>
            <Link
              to="/p/$username/season"
              params={{ username }}
              search={{ season, from: undefined, fromLabel: undefined }}
              className={LINK_CLASS}
            >
              View your season recap
              <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>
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
            <ArrowRight className="h-3 w-3" aria-hidden />
          </Link>
        )}
      </div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-3 border-b border-border px-4 py-2.5 text-sm last:border-b-0 sm:grid-cols-[8rem_minmax(0,1fr)] sm:px-5">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function ChampionName({
  username,
  avatarUrl,
}: OffSeasonRecap['champions'][number]) {
  const name = (
    <>
      <Avatar avatarUrl={avatarUrl} username={username} size="xs" />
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
