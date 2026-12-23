import { convexQuery } from '@convex-dev/react-query';
import { api } from '@convex-generated/api';
import { formatWeekendCount } from '@grandprixpicks/shared/counts';
import {
  seasonPicksAnnounced,
  seasonPicksLockAt,
  seasonPicksOpenAt,
} from '@grandprixpicks/shared/seasonPicks';
import { seasonRecapPath } from '@grandprixpicks/shared/seasonRecap';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { ArrowLeft, Trophy, User } from 'lucide-react';
import type { CSSProperties } from 'react';

import { Avatar } from '@/components/Avatar';
import { Button, primaryButtonStyles } from '@/components/Button/Button';
import { NoticeCard } from '@/components/NoticeCard';
import { PageLoader } from '@/components/PageLoader';
import { RaceFlag } from '@/components/RaceFlag';
import { ShareOnXButton } from '@/components/ShareOnXButton';
import { SharePicksButton } from '@/components/SharePicksButton';
import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { useQuery as useConvexQuery } from '@/integrations/convex/query';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import { SESSION_LABELS } from '@/lib/sessions';
import { buildSeasonRecapShareText } from '@/lib/share';
import { pageMeta, seasonRecapOgImageUrl, siteConfig } from '@/lib/site';
import { FALLBACK_TEAM_COLOR, TEAM_COLORS } from '@/lib/teamColors';

export const Route = createFileRoute('/p/$username/season')({
  validateSearch: (search: Record<string, unknown>) => ({
    season:
      typeof search.season === 'string' && /^\d{4}$/.test(search.season)
        ? Number(search.season)
        : undefined,
  }),
  loaderDeps: ({ search }) => ({ season: search.season }),
  loader: async ({ context, params, deps }) => {
    const recap = await context.queryClient.ensureQueryData(
      convexQuery(api.seasonRecap.getSeasonRecap, {
        username: params.username,
        season: deps.season,
      }),
    );
    if (!recap) {
      throw notFound();
    }
    return { recap };
  },
  head: ({ loaderData, params }) => {
    const recap = loaderData?.recap;
    // Public names are usernames, never the name on the account.
    const name = recap?.player.username ?? params.username;
    const season = recap?.season ?? new Date().getUTCFullYear();
    const suffix = recap && !recap.seasonComplete ? ' so far' : '';
    const title = `${name}'s ${season} season${suffix} | Grand Prix Picks`;
    return pageMeta({
      title,
      description: recap
        ? `${recap.combined.points} points from ${formatWeekendCount(
            recap.combined.weekendsScored,
          )} of F1 predictions on Grand Prix Picks.`
        : `${name}'s F1 prediction season on Grand Prix Picks.`,
      path: seasonRecapPath(params.username),
      image: seasonRecapOgImageUrl(params.username, season),
      imageAlt: `${name}'s ${season} season on Grand Prix Picks`,
      // One per player, same template: the profile is noindex for the same
      // reason and this page inherits it.
      noIndex: true,
    });
  },
  component: SeasonRecapPage,
});

function teamStyle(team: string | null) {
  return {
    '--team-colour': (team && TEAM_COLORS[team]) || FALLBACK_TEAM_COLOR,
  } as CSSProperties;
}

function Stat({
  value,
  label,
  accent = false,
}: {
  value: string | number;
  label: string;
  accent?: boolean;
}) {
  return (
    <div className="bg-surface px-3 py-4 text-center">
      <div
        className={`font-title text-2xl font-semibold ${accent ? 'text-accent' : 'text-text'}`}
      >
        {value}
      </div>
      <div className="text-xs font-semibold text-text-muted">{label}</div>
    </div>
  );
}

function SectionHeading({ children }: { children: string }) {
  return (
    <h2 className="font-title mb-2 text-sm font-semibold text-text">
      {children}
    </h2>
  );
}

/**
 * The scoring bands of every pick in the season as one bar, in the same
 * purple / green / yellow / red the pick slots use, so a player who knows the
 * score card reads it without a key. The counts beneath are the key anyway.
 */
function PickBands({
  exact,
  near,
  topFive,
  total,
}: {
  exact: number;
  near: number;
  topFive: number;
  total: number;
}) {
  const misses = total - exact - near - topFive;
  const bands = [
    { count: exact, label: 'Exact', className: 'bg-result-exact' },
    { count: near, label: 'One off', className: 'bg-result-near' },
    { count: topFive, label: 'In the top 5', className: 'bg-result-top5' },
    { count: misses, label: 'Missed', className: 'bg-racing-red' },
  ];
  return (
    <div>
      <div
        className="flex h-2 gap-px overflow-hidden rounded-xs"
        role="img"
        aria-label={`${exact} exact, ${near} one off, ${topFive} in the top 5, ${misses} missed`}
      >
        {bands.map((band) =>
          band.count > 0 ? (
            <div
              key={band.label}
              className={band.className}
              style={{ flexGrow: band.count }}
            />
          ) : null,
        )}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
        {bands.map((band) => (
          <div key={band.label} className="flex items-baseline gap-2">
            <dt className="flex items-center gap-1.5 text-xs text-text-muted">
              <span
                className={`inline-block h-2 w-2 rounded-xs ${band.className}`}
                aria-hidden="true"
              />
              {band.label}
            </dt>
            <dd className="gpp-mono text-sm font-semibold text-text">
              {band.count}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * How much of the weekend board a finish beat, 0 to 1: P1 of 15 is all of it,
 * P15 of 15 none. A bar of points would rank a sprint weekend above a better
 * finish on a normal one, because it has twice the sessions to score from.
 */
function shareOfFieldBeaten(rank: number | null, players: number): number {
  if (rank === null) {
    return 0;
  }
  if (players <= 1) {
    return 1;
  }
  return (players - rank) / (players - 1);
}

/** "1 January", in UTC so the server and the browser agree on the day. */
function dayAndMonth(at: number): string {
  return new Date(at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/** "January": the opening is announced by hand, on or after its day. */
function monthOf(at: number): string {
  return new Date(at).toLocaleDateString('en-GB', {
    month: 'long',
    timeZone: 'UTC',
  });
}

/**
 * Next season's picks, once this one is over. While they are open, a button to
 * where they are made: the dashboard, or the landing page signed out. Before
 * that, when they open: only the
 * player whose recap it is, signed in, is told about the email, and only if
 * season update emails are on: anyone else would be promised mail nobody
 * sends them.
 */
function NextSeasonPicks({
  season,
  username,
}: {
  season: number;
  username: string;
}) {
  const openAt = seasonPicksOpenAt(season);
  const lockAt = seasonPicksLockAt(season);
  const { confirmedSignedIn } = useViewerSession();
  const me = useConvexQuery(api.users.me, confirmedSignedIn ? {} : 'skip');
  if (openAt === null || lockAt === null || Date.now() >= lockAt) {
    return null;
  }
  if (Date.now() >= openAt && seasonPicksAnnounced(Date.now())) {
    return (
      <section className="mb-7 border-y border-border py-4">
        <SectionHeading>{`${season} season picks are open`}</SectionHeading>
        <p className="text-sm text-text">
          Predict the championship Top 5 and every team-mate battle before
          testing starts on {dayAndMonth(lockAt)}.
        </p>
        <Link to="/" className={`${primaryButtonStyles('sm')} mt-3`}>
          Make your season picks
        </Link>
      </section>
    );
  }
  const isOwner = me != null && me.username === username;
  return (
    <section className="mb-7 border-y border-border py-4">
      <SectionHeading>{`${season} season picks`}</SectionHeading>
      <p className="text-sm text-text">
        Open in {monthOf(openAt)}: the championship Top 5 and every team-mate
        battle, until testing starts on {dayAndMonth(lockAt)}.
      </p>
      {isOwner ? (
        me.emailSeasonUpdates ? (
          <p className="mt-2 text-sm text-text-muted">
            We&rsquo;ll email you when they open.
          </p>
        ) : (
          <p className="mt-2 text-sm text-text-muted">
            Turn on season update emails in{' '}
            <Link to="/settings" className="text-accent hover:underline">
              settings
            </Link>{' '}
            to hear when they open.
          </p>
        )
      ) : null}
    </section>
  );
}

function SeasonRecapPage() {
  const { username } = Route.useParams();
  const { season } = Route.useSearch();
  const { recap: initialRecap } = Route.useLoaderData();

  const { data: liveRecap } = useQuery(
    convexQuery(api.seasonRecap.getSeasonRecap, { username, season }),
  );
  // `undefined` is "not loaded yet"; a live `null` means the player was
  // renamed or deleted and must not fall back to the loader's copy.
  const recap = liveRecap === undefined ? initialRecap : liveRecap;

  if (recap === undefined) {
    return <PageLoader />;
  }

  if (recap === null) {
    return (
      <div className="bg-page">
        <div className="mx-auto max-w-4xl px-4 py-6">
          <NoticeCard
            level="page"
            icon={User}
            title="User not found"
            description={
              <>No user with the username &quot;{username}&quot; exists.</>
            }
            action={
              <Link to="/leaderboard" className={primaryButtonStyles('sm')}>
                View Leaderboard
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const name = recap.player.username ?? username;
  const {
    combined,
    topFive,
    h2h,
    bestWeekend,
    bestSession,
    mostBacked,
    weekends,
  } = recap;
  const title = `${name}'s ${recap.season} season${recap.seasonComplete ? '' : ' so far'}`;
  const pageUrl = `${siteConfig.url}${seasonRecapPath(username, recap.season)}`;
  const shareText = buildSeasonRecapShareText({
    season: recap.season,
    points: combined.points,
    rank: combined.rank,
    players: combined.players,
    bestWeekend,
    seasonComplete: recap.seasonComplete,
    accountHandle: siteConfig.social.x.handle,
  });
  const isChampion = recap.seasonComplete && combined.rank === 1;
  const bestWeekendCountry = bestWeekend
    ? getCountryCodeForRace({ slug: bestWeekend.raceSlug })
    : undefined;

  return (
    <div className="bg-page">
      <div className="mx-auto max-w-4xl px-4 py-6">
        <Button
          asChild
          size="sm"
          variant="text"
          leftIcon={ArrowLeft}
          className="mb-4"
        >
          <Link
            to="/p/$username"
            params={{ username }}
            search={{ from: undefined, fromLabel: undefined }}
          >
            Back to profile
          </Link>
        </Button>

        <div className="broadcast-field mb-6 flex flex-wrap items-center justify-between gap-3 px-4 py-5 sm:gap-4 sm:px-6 sm:py-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <Avatar
              avatarUrl={recap.player.avatarUrl}
              username={recap.player.username}
              size="lg"
            />
            <div className="min-w-0">
              <h1 className="font-title text-xl font-black wrap-anywhere text-white italic sm:text-2xl lg:text-3xl">
                {title}
              </h1>
              {isChampion ? (
                <p className="flex items-center gap-1.5 text-sm font-semibold text-accent">
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                  {recap.season} champion
                </p>
              ) : recap.seasonComplete ? null : (
                <p className="text-sm text-text-muted">
                  {recap.roundsFinished} of {recap.roundsInSeason} rounds run
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SharePicksButton
              appearance="outline"
              text={shareText}
              url={pageUrl}
              analyticsProps={{ surface: 'season_recap' }}
            />
            <ShareOnXButton
              label="Post"
              text={shareText}
              url={pageUrl}
              analyticsEvent="season_recap_shared_x"
              analyticsProps={{ season: recap.season }}
            />
          </div>
        </div>

        <div className="mb-7 grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-border bg-border sm:grid-cols-4">
          {/* The season board, as `/leaderboard` ranks it: Top 5 plus H2H. */}
          <Stat value={combined.points} label="Points" accent />
          <Stat
            value={combined.rank === null ? '—' : `P${combined.rank}`}
            label={
              combined.rank === null ? 'Rank' : `Rank of ${combined.players}`
            }
          />
          <Stat
            value={combined.weekendsScored}
            label={`of ${recap.roundsInSeason} weekends`}
          />
          <Stat
            value={h2h ? h2h.correct : '—'}
            label={h2h ? `of ${h2h.total} duels right` : 'Duels'}
          />
        </div>

        {recap.seasonComplete ? (
          <NextSeasonPicks season={recap.season + 1} username={username} />
        ) : null}

        {weekends.length === 0 ? (
          <p className="text-sm text-text-muted">No scored weekends yet.</p>
        ) : (
          <>
            <div className="mb-7 grid gap-7 sm:grid-cols-2">
              {bestWeekend ? (
                <section>
                  <SectionHeading>Best weekend</SectionHeading>
                  <Link
                    to="/races/$raceSlug"
                    params={{ raceSlug: bestWeekend.raceSlug }}
                    className="group flex items-center gap-3 border-y border-border py-3"
                  >
                    {bestWeekendCountry ? (
                      <RaceFlag countryCode={bestWeekendCountry} size="md" />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-text group-hover:text-accent">
                        {bestWeekend.raceName}
                      </span>
                      <span className="block text-xs text-text-muted">
                        Round {bestWeekend.round} · {bestWeekend.points} pts
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="gpp-mono block text-xl font-semibold text-accent">
                        {bestWeekend.rank !== null
                          ? `P${bestWeekend.rank}`
                          : bestWeekend.points}
                      </span>
                      <span className="block text-xs text-text-muted">
                        {bestWeekend.rank !== null
                          ? `of ${bestWeekend.players}`
                          : 'pts'}
                      </span>
                    </span>
                  </Link>
                  {bestSession ? (
                    <p className="mt-2 text-xs text-text-muted">
                      Best session: {bestSession.raceName}{' '}
                      {SESSION_LABELS[bestSession.sessionType]},{' '}
                      {bestSession.points} pts
                      {bestSession.h2hPoints > 0
                        ? ` (${bestSession.top5Points} Top 5, ${bestSession.h2hPoints} duels)`
                        : ''}
                    </p>
                  ) : null}
                </section>
              ) : null}

              {mostBacked ? (
                <section>
                  <SectionHeading>Most backed</SectionHeading>
                  <div
                    className="gpp-team-bar flex items-center gap-3 border-y border-border py-3 pl-3"
                    style={teamStyle(mostBacked.team)}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-text">
                        {mostBacked.name}
                      </span>
                      <span className="block text-xs text-text-muted">
                        {mostBacked.team ?? 'No team'}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="gpp-mono block text-xl font-semibold text-text">
                        {mostBacked.timesPicked}
                      </span>
                      <span className="block text-xs text-text-muted">
                        {mostBacked.timesPicked === 1 ? 'pick' : 'picks'}
                      </span>
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-text-muted">
                    Finished in the top 5 on {mostBacked.timesInTopFive} of
                    those.
                  </p>
                </section>
              ) : null}
            </div>

            {topFive.totalPicks > 0 ? (
              <section className="mb-7">
                <SectionHeading>Picks</SectionHeading>
                <PickBands
                  exact={topFive.exactPicks}
                  near={topFive.nearPicks}
                  topFive={topFive.topFivePicks}
                  total={topFive.totalPicks}
                />
                <p className="mt-3 text-xs text-text-muted">
                  Called the winner in {topFive.winnerCalls} of{' '}
                  {topFive.sessionsScored}{' '}
                  {topFive.sessionsScored === 1 ? 'session' : 'sessions'}.
                </p>
              </section>
            ) : null}

            <section>
              <SectionHeading>Weekend by weekend</SectionHeading>
              <ol className="border-t border-border">
                {weekends.map((weekend) => {
                  const countryCode = getCountryCodeForRace({
                    slug: weekend.raceSlug,
                  });
                  return (
                    <li key={weekend.raceId} className="border-b border-border">
                      <Link
                        to="/races/$raceSlug"
                        params={{ raceSlug: weekend.raceSlug }}
                        className="group flex items-center gap-3 py-2.5"
                      >
                        <span className="gpp-mono w-6 shrink-0 text-xs text-text-muted">
                          R{weekend.round}
                        </span>
                        {countryCode ? (
                          <RaceFlag countryCode={countryCode} size="sm" />
                        ) : null}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-text group-hover:text-accent">
                            {weekend.raceName}
                          </span>
                          <span
                            className={`mt-1 block h-1 rounded-xs ${weekend.rank === 1 ? 'bg-accent' : 'bg-accent/40'}`}
                            style={{
                              width: `${Math.max(2, shareOfFieldBeaten(weekend.rank, weekend.players) * 100)}%`,
                            }}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="shrink-0 text-right">
                          {weekend.rank !== null ? (
                            <span
                              className={`gpp-mono block text-sm font-semibold ${weekend.rank === 1 ? 'text-accent' : 'text-text'}`}
                            >
                              P{weekend.rank}
                              <span className="font-normal text-text-muted">
                                {' '}
                                of {weekend.players}
                              </span>
                            </span>
                          ) : null}
                          <span className="block text-xs text-text-muted">
                            {weekend.points} pts
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
