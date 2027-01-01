import { DefaultPicksLabel } from '@/components/seasonPicks/DefaultPicksLabel';
import { convexQuery } from '@convex-dev/react-query';
import { api } from '@convex-generated/api';
import { useQuery } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  notFound,
  Outlet,
  useMatches,
} from '@tanstack/react-router';
import { ArrowLeft, Pencil, Settings, User } from 'lucide-react';
import { useState } from 'react';

import { Avatar } from '@/components/Avatar';
import { Button, primaryButtonStyles } from '@/components/Button/Button';
import { ProfileResultHistory } from '@/components/ProfileResultHistory';
import { FeedEmptyState } from '@/components/FeedItem/states';
import { InlineLoader } from '@/components/InlineLoader';
import { FollowButton } from '@/components/FollowButton';
import { PageLoader } from '@/components/PageLoader';
import { PlayerSafetyActions } from '@/components/PlayerSafetyActions';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import { RaceFlag } from '@/components/RaceFlag';
import { pageMeta } from '@/lib/site';
import { BigStat } from '@/components/BigStat';
import { CarEditor } from '@/components/YourCar/CarEditor';
import { CarStand } from '@/components/YourCar/CarStand';
import { NoticeCard } from '@/components/NoticeCard';
import { findAccessory } from '@grandprixpicks/shared/accessories';
import { resolveDisplayName } from '@grandprixpicks/shared/displayName';
import { sanitizeInternalPath } from '@grandprixpicks/shared/internalPath';

export const Route = createFileRoute('/p/$username')({
  validateSearch: (search: Record<string, unknown>) => ({
    from: sanitizeInternalPath(search.from),
    fromLabel:
      typeof search.fromLabel === 'string' ? search.fromLabel : undefined,
  }),
  component: ProfilePage,
  loader: async ({ context, params }) => {
    const profile = await context.queryClient.ensureQueryData(
      convexQuery(api.users.getProfileByUsername, {
        username: params.username,
      }),
    );
    if (!profile) {
      throw notFound();
    }

    // Every section below has a client subscription that fills it in, so a
    // transient Convex failure on one should cost that section, not the page:
    // an SSR throw on Cloudflare is a 500 for the whole profile.
    await Promise.all([
      context.queryClient
        .ensureQueryData(
          convexQuery(api.users.getUserStats, { userId: profile._id }),
        )
        .catch(() => null),
      context.queryClient
        .ensureQueryData(
          convexQuery(api.predictions.getUserPredictionHistory, {
            userId: profile._id,
          }),
        )
        .catch(() => null),
      context.queryClient
        .ensureQueryData(
          convexQuery(api.feed.getUserFeed, { userId: profile._id }),
        )
        .catch(() => null),
      context.queryClient
        .ensureQueryData(
          convexQuery(api.follows.getFollowCounts, { userId: profile._id }),
        )
        .catch(() => null),
      context.queryClient
        .ensureQueryData(convexQuery(api.races.getNextRace, {}))
        .catch(() => null),
    ]);

    return { initialProfile: profile };
  },
  head: ({ loaderData, matches, params }) => {
    const childOwnsHead = matches.some(
      (match) =>
        (match.routeId as string) === '/p/$username/followers' ||
        (match.routeId as string) === '/p/$username/following' ||
        (match.routeId as string) === '/p/$username/season',
    );
    if (childOwnsHead) {
      return {};
    }

    const name =
      loaderData?.initialProfile?.displayName ??
      loaderData?.initialProfile?.username ??
      'Profile';
    return pageMeta({
      title: `${name}'s F1 Predictions & Season Stats | Grand Prix Picks`,
      description: `${name}'s F1 picks, points and season rank on Grand Prix Picks.`,
      path: `/p/${params.username}`,
      // One thin, near-identical stat page per player is exactly the crawl
      // surface that reads as scaled low-value content. Followers/following
      // are already excluded; keep the profile itself out too.
      noIndex: true,
    });
  },
});

function ProfilePage() {
  const { username } = Route.useParams();
  const { initialProfile } = Route.useLoaderData();
  const { from, fromLabel } = Route.useSearch();
  const matches = useMatches();

  const { data: profile } = useQuery(
    convexQuery(api.users.getProfileByUsername, { username }),
  );
  // `undefined` is "not loaded yet"; a live `null` means the user was renamed
  // or deleted, and must not fall back to the loader's copy of them.
  const currentProfile = profile === undefined ? initialProfile : profile;

  const { data: stats } = useQuery(
    convexQuery(
      api.users.getUserStats,
      currentProfile ? { userId: currentProfile._id } : 'skip',
    ),
  );

  const { data: weekends } = useQuery(
    convexQuery(
      api.predictions.getUserPredictionHistory,
      currentProfile ? { userId: currentProfile._id } : 'skip',
    ),
  );

  const { data: userFeed } = useQuery(
    convexQuery(
      api.feed.getUserFeed,
      currentProfile ? { userId: currentProfile._id } : 'skip',
    ),
  );

  const { data: followCounts } = useQuery(
    convexQuery(
      api.follows.getFollowCounts,
      currentProfile ? { userId: currentProfile._id } : 'skip',
    ),
  );

  const { data: nextRace } = useQuery(convexQuery(api.races.getNextRace, {}));

  const isChildRoute = matches.some(
    (m) =>
      m.routeId === '/p/$username/followers' ||
      m.routeId === '/p/$username/following' ||
      m.routeId === '/p/$username/season',
  );
  if (isChildRoute) {
    return <Outlet />;
  }

  if (profile === undefined && !initialProfile) {
    return <PageLoader />;
  }

  if (!currentProfile) {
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

  const isOwner = currentProfile.isOwner;
  const displayName = resolveDisplayName(currentProfile);

  const scoredWeekends = (weekends ?? [])
    .filter((weekend) => weekend.hasScores)
    .slice(0, 6);

  return (
    <div>
      <div className="mx-auto max-w-4xl px-4 py-6">
        {from && (
          <Button
            asChild
            size="sm"
            variant="text"
            leftIcon={ArrowLeft}
            className="mb-4"
          >
            <Link to={from}>Back to {fromLabel ?? 'previous page'}</Link>
          </Button>
        )}
        {/* The car leads, in the player's colours; the owner paints it here. */}
        <header className="mb-8 grid items-center gap-x-10 gap-y-6 md:grid-cols-2">
          <div className="min-w-0">
            <h1 className="night-title">{displayName}</h1>
            <div className="mt-4 flex items-center gap-3">
              <Avatar
                avatarUrl={currentProfile.avatarUrl}
                username={currentProfile.username}
                size="md"
              />
              <div className="min-w-0">
                {currentProfile.username && (
                  <p className="truncate font-bold text-text">
                    @{currentProfile.username}
                  </p>
                )}
                {currentProfile.username && (
                  <div className="min-h-6">
                    {followCounts !== undefined && (
                      <p className="flex gap-x-4 text-sm">
                        <Link
                          to="/p/$username/followers"
                          params={{ username: currentProfile.username }}
                          search={{ from: undefined, fromLabel: undefined }}
                          className="gpp-touch-target text-text-soft hover:text-text"
                        >
                          <span className="font-black text-text">
                            {followCounts.followerCount}
                          </span>{' '}
                          {followCounts.followerCount === 1
                            ? 'follower'
                            : 'followers'}
                        </Link>
                        <Link
                          to="/p/$username/following"
                          params={{ username: currentProfile.username }}
                          search={{ from: undefined, fromLabel: undefined }}
                          className="gpp-touch-target text-text-soft hover:text-text"
                        >
                          <span className="font-black text-text">
                            {followCounts.followingCount}
                          </span>{' '}
                          following
                        </Link>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2 empty:hidden">
              {isOwner && nextRace?.status === 'upcoming' ? (
                <Link
                  className="night-btn night-btn-md"
                  to="/races/$raceSlug"
                  params={{ raceSlug: nextRace.slug }}
                >
                  {getCountryCodeForRace(nextRace) ? (
                    <RaceFlag
                      countryCode={getCountryCodeForRace(nextRace)!}
                      size="sm"
                    />
                  ) : null}
                  {nextRace.name}
                </Link>
              ) : null}
              {isOwner ? (
                <Link
                  to="/settings"
                  className="night-btn night-btn-dark night-btn-md w-[3.125rem] px-0"
                  aria-label="Settings"
                >
                  <Settings size={20} strokeWidth={3} aria-hidden="true" />
                </Link>
              ) : null}
              {!isOwner && !currentProfile.blockedByViewer ? (
                <FollowButton followeeId={currentProfile._id} />
              ) : null}
            </div>
          </div>
          <ProfileCar player={currentProfile} isOwner={isOwner} />
        </header>

        {!isOwner && currentProfile.blockedByViewer ? (
          <PlayerSafetyActions
            userId={currentProfile._id}
            username={currentProfile.username}
            blocked={currentProfile.blockedByViewer}
          />
        ) : null}

        {/* A blocked player's profile stops at the header. */}
        {currentProfile.blockedByViewer ? null : (
          <>
            {/* A rank only shows once the player has one. */}
            <dl className="mb-10 grid grid-cols-2 gap-x-4 gap-y-6 sm:flex sm:gap-x-12">
              {stats?.seasonRank != null ? (
                <BigStat
                  value={`P${stats.seasonRank}`}
                  label={`Top 5, of ${stats.totalPlayers}`}
                  accent
                />
              ) : null}
              {stats?.h2hSeasonRank != null ? (
                <BigStat
                  value={`P${stats.h2hSeasonRank}`}
                  label={`Team-mates, of ${stats.h2hTotalPlayers}`}
                  accent
                />
              ) : null}
              <BigStat value={stats?.totalPoints ?? '–'} label="Top 5 points" />
              <BigStat value={stats?.weekendCount ?? '–'} label="Weekends" />
            </dl>

            {scoredWeekends.length > 0 ? (
              <section className="mb-10">
                <div className="mb-3 flex items-end justify-between gap-3">
                  <h2 className="gpp-display-h2">Weekend finishes</h2>
                  {currentProfile.username ? (
                    <Link
                      to="/p/$username/season"
                      params={{ username: currentProfile.username }}
                      search={{
                        from: undefined,
                        fromLabel: undefined,
                        season: undefined,
                      }}
                      className="night-btn night-btn-dark night-btn-sm shrink-0"
                    >
                      Season recap
                    </Link>
                  ) : null}
                </div>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {scoredWeekends.map((weekend) => {
                    const countryCode = getCountryCodeForRace({
                      slug: weekend.raceSlug,
                    });
                    // Any session a lock filled from default picks.
                    const usedDefaultPicks = Object.values(
                      weekend.sessions,
                    ).some((session) => session?.isDefault === true);

                    return (
                      <li key={weekend.raceId}>
                        <Link
                          to="/races/$raceSlug"
                          params={{ raceSlug: weekend.raceSlug }}
                          className="night-row flex h-full items-center gap-3 px-3 py-2"
                        >
                          {countryCode ? (
                            <RaceFlag countryCode={countryCode} size="md" />
                          ) : null}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-bold text-text">
                              {weekend.raceName}
                            </span>
                            {usedDefaultPicks ? <DefaultPicksLabel /> : null}
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block text-2xl leading-none font-black tabular-nums">
                              {weekend.top5Rank != null
                                ? `P${weekend.top5Rank}`
                                : '–'}
                            </span>
                            <span className="block text-xs text-text-muted">
                              {weekend.totalPoints}{' '}
                              {weekend.totalPoints === 1 ? 'pt' : 'pts'}
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            <h2 className="gpp-display-h2 mb-3">Results</h2>

            {/* Result feed */}
            {userFeed === undefined ? (
              <InlineLoader label="Loading activity" />
            ) : userFeed.events.length === 0 ? (
              weekends?.length === 0 ? (
                <NoticeCard
                  title="No picks yet"
                  action={
                    isOwner ? (
                      <Link to="/races" className={primaryButtonStyles('md')}>
                        See the races
                      </Link>
                    ) : undefined
                  }
                />
              ) : (
                <FeedEmptyState message="No scores yet." />
              )
            ) : (
              <ProfileResultHistory
                key={currentProfile._id}
                events={userFeed.events}
              />
            )}
            {!isOwner ? (
              <PlayerSafetyActions
                userId={currentProfile._id}
                username={currentProfile.username}
                blocked={currentProfile.blockedByViewer}
              />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

/** The player's car on its stand. The owner paints it in place. */
function ProfileCar({
  player,
  isOwner,
}: {
  player: {
    _id: string;
    helmetColor?: string;
    carColor?: string;
    accessory?: string | null;
  };
  isOwner: boolean;
}) {
  const [painting, setPainting] = useState(false);
  const owner = { ...player, userId: player._id };
  const honour = findAccessory(player.accessory)?.honour;
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4">
      {painting ? <CarEditor player={owner} /> : <CarStand player={owner} />}
      {honour && !painting ? (
        <p className="text-lg font-black text-text">{honour}</p>
      ) : null}
      {isOwner ? (
        <Button
          size={painting ? 'md' : 'sm'}
          variant={painting ? 'primary' : 'light'}
          leftIcon={painting ? undefined : Pencil}
          aria-expanded={painting}
          className={painting ? 'w-full' : ''}
          onClick={() => setPainting((open) => !open)}
        >
          {painting ? 'Done' : 'Change your car'}
        </Button>
      ) : null}
    </div>
  );
}
