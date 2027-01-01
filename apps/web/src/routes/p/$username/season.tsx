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

import { formatPoints, formatPts } from '@/lib/points';
import { BigStat } from '@/components/BigStat';
import { Button, primaryButtonStyles } from '@/components/Button/Button';
import { CodePlate } from '@/components/night/CodePlate';
import { DriverHelmet } from '@/components/night/DriverHelmet';
import { PointsBall } from '@/components/night/PointsBall';
import { NoticeCard } from '@/components/NoticeCard';
import { PageLoader } from '@/components/PageLoader';
import { RaceFlag } from '@/components/RaceFlag';
import { ShareOnXButton } from '@/components/ShareOnXButton';
import { SharePicksButton } from '@/components/SharePicksButton';
import { CarStand } from '@/components/YourCar/CarStand';
import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { useQuery as useConvexQuery } from '@/integrations/convex/query';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import { SESSION_LABELS } from '@/lib/sessions';
import { buildSeasonRecapShareText } from '@/lib/share';
import { pageMeta, seasonRecapOgImageUrl, siteConfig } from '@/lib/site';

export const Route = createFileRoute('/p/$username/season')({
  validateSearch: (search: Record<string, unknown>) => ({
    season:
      typeof search.season === 'string' && /^\d{4}$/.test(search.season)
        ? Number(search.season)
        : undefined,
  }),
  loaderDeps: ({ search }) => ({ season: search.season }),
  loader: async ({ context, params, deps }) => {
    const [recap] = await Promise.all([
      context.queryClient.ensureQueryData(
        convexQuery(api.seasonRecap.getSeasonRecap, {
          username: params.username,
          season: deps.season,
        }),
      ),
      // Only for the player's id, which their car's default paint comes from.
      // The page reads without it, so a failure must not cost the page.
      context.queryClient
        .ensureQueryData(
          convexQuery(api.users.getProfileByUsername, {
            username: params.username,
          }),
        )
        .catch(() => null),
    ]);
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
        ? `${formatPoints(recap.combined.points)} from ${formatWeekendCount(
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

function SectionHeading({ children }: { children: string }) {
  return <h2 className="gpp-display-h2 mb-4">{children}</h2>;
}

/** Every pick of the season, counted by the points it scored. */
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
  const bands = [
    { points: 5, count: exact, label: 'Exact' },
    { points: 3, count: near, label: 'One off' },
    { points: 1, count: topFive, label: 'In the top 5' },
    { points: 0, count: total - exact - near - topFive, label: 'Missed' },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
      {bands.map((band) => (
        <div key={band.label} className="flex items-center gap-3">
          <dt className="contents">
            <PointsBall points={band.points} size="md" />
            <span className="sr-only">{band.label}</span>
          </dt>
          <dd>
            <span className="block text-3xl leading-none font-black tabular-nums">
              {band.count}
            </span>
            <span
              className="mt-1 block text-sm font-bold text-text-soft"
              aria-hidden="true"
            >
              {band.label}
            </span>
          </dd>
        </div>
      ))}
    </dl>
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
      <section className="night-panel mb-10 p-5">
        <SectionHeading>{`${season} season picks are open`}</SectionHeading>
        <p>
          Predict the championship Top 5 and every team-mate battle before
          testing starts on {dayAndMonth(lockAt)}.
        </p>
        <Link to="/" className={`${primaryButtonStyles('md')} mt-4`}>
          Make your season picks
        </Link>
      </section>
    );
  }
  const isOwner = me != null && me.username === username;
  return (
    <section className="night-panel mb-10 p-5">
      <SectionHeading>{`${season} season picks`}</SectionHeading>
      <p>
        Pick the championship Top 5 and who wins each team-mate battle. Opens in{' '}
        {monthOf(openAt)}, locks on {dayAndMonth(lockAt)}.
      </p>
      {isOwner ? (
        me.emailSeasonUpdates ? (
          <p className="mt-2 text-text-soft">
            We&rsquo;ll email you when they open.
          </p>
        ) : (
          <p className="mt-2 text-text-soft">
            Turn on season update emails in{' '}
            <Link to="/settings" className="night-link">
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
  const { data: profile } = useQuery(
    convexQuery(api.users.getProfileByUsername, { username }),
  );
  // `undefined` is "not loaded yet"; a live `null` means the player was
  // renamed or deleted and must not fall back to the loader's copy.
  const recap = liveRecap === undefined ? initialRecap : liveRecap;

  if (recap === undefined) {
    return <PageLoader />;
  }

  if (recap === null) {
    return (
      <div>
        <div className="mx-auto max-w-4xl px-4 py-6">
          <NoticeCard
            level="page"
            icon={User}
            title="Player not found"
            description={<>There is no player called {username}.</>}
            action={
              <Link to="/leaderboard" className={primaryButtonStyles('sm')}>
                View leaderboard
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
  const owner = `${name}'s`;
  const seasonLabel = `${recap.season} season${recap.seasonComplete ? '' : ' so far'}`;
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
    <div>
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

        <header className="mb-8 grid items-center gap-6 sm:grid-cols-[1fr_18rem]">
          <div className="@container min-w-0">
            <h1 className="night-title">
              {/* A username is one unbreakable word: size it to its line. */}
              <span
                className="block wrap-anywhere"
                style={{
                  fontSize: `min(1em, ${(100 / (owner.length * 0.64)).toFixed(2)}cqi)`,
                }}
              >
                {owner}
              </span>{' '}
              <span className="block">{seasonLabel}</span>
            </h1>
            {isChampion ? (
              <p className="mt-3 flex items-center gap-2 text-lg font-black">
                <Trophy className="h-6 w-6 text-accent" aria-hidden="true" />
                {recap.season} champion
              </p>
            ) : recap.seasonComplete ? null : (
              <p className="mt-3 font-bold text-text-soft">
                {recap.roundsFinished} of {recap.roundsInSeason} rounds done
              </p>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-2">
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
          <div className="mx-auto min-h-40 w-full max-w-sm">
            {profile ? (
              <CarStand player={{ ...profile, userId: profile._id }} />
            ) : null}
          </div>
        </header>

        <dl className="mb-10 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
          {/* The season board, as `/leaderboard` ranks it: Top 5 plus H2H. */}
          <BigStat
            value={combined.rank === null ? '–' : `P${combined.rank}`}
            label={combined.rank === null ? 'Rank' : `of ${combined.players}`}
            accent
          />
          <BigStat value={combined.points} label="Points" />
          <BigStat
            value={combined.weekendsScored}
            label={`of ${recap.roundsInSeason} weekends`}
          />
          <BigStat
            value={h2h ? h2h.correct : '–'}
            label={
              h2h ? `of ${h2h.total} team-mate picks right` : 'Team-mate picks'
            }
          />
        </dl>

        {recap.seasonComplete ? (
          <NextSeasonPicks season={recap.season + 1} username={username} />
        ) : null}

        {weekends.length === 0 ? (
          <p className="night-panel px-4 py-8 text-center font-bold">
            No scored weekends yet.
          </p>
        ) : (
          <>
            <div className="mb-10 grid gap-8 sm:grid-cols-2">
              {bestWeekend ? (
                <section>
                  <SectionHeading>Best weekend</SectionHeading>
                  <Link
                    to="/races/$raceSlug"
                    params={{ raceSlug: bestWeekend.raceSlug }}
                    className="night-row flex min-h-20 items-center gap-3 px-4 py-3"
                  >
                    {bestWeekendCountry ? (
                      <RaceFlag countryCode={bestWeekendCountry} size="md" />
                    ) : null}
                    <span className="min-w-0 flex-1 font-black">
                      {bestWeekend.raceName}
                    </span>
                    <span className="shrink-0 text-right leading-none">
                      {bestWeekend.rank !== null ? (
                        <span className="block text-3xl font-black text-accent">
                          P{bestWeekend.rank}
                        </span>
                      ) : null}
                      <span className="mt-1 block text-sm font-bold">
                        {formatPts(bestWeekend.points)}
                      </span>
                    </span>
                  </Link>
                  {bestSession ? (
                    <p className="mt-3 text-sm text-text-soft">
                      Best session: {bestSession.raceName}{' '}
                      {SESSION_LABELS[bestSession.sessionType]},{' '}
                      {formatPts(bestSession.points)}
                      {bestSession.h2hPoints > 0
                        ? ` (${bestSession.top5Points} Top 5, ${bestSession.h2hPoints} team-mates)`
                        : ''}
                    </p>
                  ) : null}
                </section>
              ) : null}

              {mostBacked ? (
                <section>
                  <SectionHeading>Most picked</SectionHeading>
                  <div className="night-row flex min-h-20 items-center gap-3 px-4 py-2">
                    <DriverHelmet
                      code={mostBacked.code}
                      team={mostBacked.team}
                      className="w-14 shrink-0"
                    />
                    <CodePlate code={mostBacked.code} team={mostBacked.team} />
                    <span className="sr-only">{mostBacked.name}</span>
                    <span className="ml-auto shrink-0 text-right leading-none">
                      <span className="block text-3xl font-black tabular-nums">
                        {mostBacked.timesPicked}
                      </span>
                      <span className="mt-1 block text-sm font-bold">
                        {mostBacked.timesPicked === 1 ? 'pick' : 'picks'}
                      </span>
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-text-soft">
                    In the top 5 {mostBacked.timesInTopFive}{' '}
                    {mostBacked.timesInTopFive === 1 ? 'time' : 'times'}.
                  </p>
                </section>
              ) : null}
            </div>

            {topFive.totalPicks > 0 ? (
              <section className="mb-10">
                <SectionHeading>Picks</SectionHeading>
                <PickBands
                  exact={topFive.exactPicks}
                  near={topFive.nearPicks}
                  topFive={topFive.topFivePicks}
                  total={topFive.totalPicks}
                />
                <p className="mt-4 text-sm text-text-soft">
                  Picked the winner in {topFive.winnerCalls} of{' '}
                  {topFive.sessionsScored}{' '}
                  {topFive.sessionsScored === 1 ? 'session' : 'sessions'}.
                </p>
              </section>
            ) : null}

            <section>
              <SectionHeading>Weekend by weekend</SectionHeading>
              <ol className="space-y-2">
                {weekends.map((weekend) => {
                  const countryCode = getCountryCodeForRace({
                    slug: weekend.raceSlug,
                  });
                  return (
                    <li key={weekend.raceId}>
                      <Link
                        to="/races/$raceSlug"
                        params={{ raceSlug: weekend.raceSlug }}
                        className="night-row flex items-center gap-3 px-3 py-2"
                      >
                        {countryCode ? (
                          <RaceFlag countryCode={countryCode} size="md" />
                        ) : null}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold">
                            {weekend.raceName}
                          </span>
                          <span
                            className={`mt-1.5 block h-2 rounded-full ${weekend.rank === 1 ? 'bg-accent' : 'bg-text-muted'}`}
                            style={{
                              width: `${Math.max(3, shareOfFieldBeaten(weekend.rank, weekend.players) * 100)}%`,
                            }}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="w-16 shrink-0 text-right leading-none">
                          {weekend.rank !== null ? (
                            <span
                              className={`block text-2xl font-black tabular-nums ${weekend.rank === 1 ? 'text-accent' : ''}`}
                            >
                              P{weekend.rank}
                            </span>
                          ) : null}
                          <span className="mt-1 block text-xs font-bold">
                            {formatPts(weekend.points)}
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
