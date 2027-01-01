import { api } from '@convex-generated/api';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@/integrations/convex/query';
import {
  Check,
  Crown,
  Globe,
  LogIn,
  Plus,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/Button/Button';
import { AppPageLayout, RailItem } from '@/components/AppPageLayout';
import { ProseFold } from '@/components/ProseFold';
import { ProfileCard } from '@/components/dashboard/ProfileCard';
import { QuickLinksCard } from '@/components/dashboard/QuickLinksCard';
import { RailFooterLinks } from '@/components/dashboard/RailFooterLinks';
import { SuggestedFollowsCard } from '@/components/dashboard/SuggestedFollowsCard';
import { SignInActionButton } from '@/integrations/clerk/SignInActionButton';
import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { CURRENT_SEASON, pageMeta } from '@/lib/site';
import { PageHeader } from '@/components/PageHeader';
import { NoticeCard } from '@/components/NoticeCard';

export const Route = createFileRoute('/leagues/')({
  component: LeaguesPage,
  head: () =>
    pageMeta({
      title: 'F1 Prediction Leagues | Grand Prix Picks',
      description:
        'Create or join private leagues to compete with friends in F1 predictions. Track standings and see who has the best picks all season.',
      path: '/leagues',
    }),
});

function LeaguesPage() {
  const { isSignedIn, isLoaded } = useViewerSession();

  // `isSignedIn` is resolved during SSR, so a signed-out visitor (and every
  // crawler) gets the real page immediately. Gating the whole route on Clerk's
  // `isLoaded` used to serve them a "Loading leagues" skeleton, which is all
  // search engines ever saw of this page.
  if (!isLoaded && isSignedIn) {
    return <LeaguesPageSkeleton />;
  }

  return <LeaguesContent isSignedIn={isSignedIn} />;
}

/**
 * Static explainer for signed-out visitors. The rest of this page is personal
 * data that cannot render until Clerk and Convex resolve, so without this the
 * page has nothing durable for a first-time visitor or a crawler to read.
 */
function LeaguesExplainer() {
  const points = [
    {
      icon: Shield,
      title: 'Private leagues',
      body: 'Create a league and share the link. Only\u00a0people\u00a0with the link can join.',
    },
    {
      icon: Globe,
      title: 'Public leagues',
      body: 'Anyone can join a public league, so you can play against people you don’t know.',
    },
    {
      icon: Users,
      title: 'League standings',
      body: 'Every league has its own leaderboard and activity feed.',
    },
    {
      icon: Crown,
      title: 'Season-long',
      body: 'Leagues run all season. You can join at any time.',
    },
  ] as const;

  return (
    <section aria-labelledby="leagues-explainer" className="mb-8">
      <h2 id="leagues-explainer" className="gpp-display-h2">
        How F1 prediction leagues work
      </h2>
      <p className="mt-3 max-w-3xl text-text-soft">
        A league is a leaderboard for a smaller group. You make one set of picks
        and they count in every league you join.
      </p>
      <dl className="mt-6 grid max-w-3xl gap-5 sm:grid-cols-2">
        {points.map((point) => (
          <div key={point.title}>
            <dt className="flex items-center gap-2 text-lg font-black">
              <point.icon className="size-5" strokeWidth={2.75} aria-hidden />
              {point.title}
            </dt>
            <dd className="mt-1 text-text-soft">{point.body}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function LeaguesContent({ isSignedIn }: { isSignedIn: boolean }) {
  const leagues = useQuery(api.leagues.getMyLeagues);
  // Rail only; skipped for signed-out viewers, who get no rails at all.
  const me = useQuery(api.users.me, isSignedIn ? {} : 'skip');
  // Derived so league limits and the public directory follow the season the
  // app is actually in.
  const season = useQuery(api.races.getCurrentSeasonNumber) ?? CURRENT_SEASON;
  const leagueUsage = useQuery(api.leagues.getMyLeagueUsage, {
    season,
  });
  const publicLeagues = useQuery(api.leagues.listPublicLeagues, {
    season,
    limit: 100,
  });
  const [discoverQuery, setDiscoverQuery] = useState('');

  const privateCreateLimit = leagueUsage?.limits.maxPrivateLeaguesCreated;
  const privateCreatedCount = leagueUsage?.usage.createdPrivate ?? 0;
  const publicJoinLimit = leagueUsage?.limits.maxPublicLeaguesJoined;
  const publicJoinedCount = leagueUsage?.usage.joinedPublic ?? 0;
  const privateCreateLimitReached =
    leagueUsage?.isPro === false &&
    typeof privateCreateLimit === 'number' &&
    Number.isFinite(privateCreateLimit) &&
    privateCreatedCount >= privateCreateLimit;
  const publicJoinLimitReached =
    leagueUsage?.isPro === false &&
    typeof publicJoinLimit === 'number' &&
    Number.isFinite(publicJoinLimit) &&
    publicJoinedCount >= publicJoinLimit;
  const filteredPublicLeagues = (() => {
    if (!publicLeagues) {
      return [];
    }
    const query = discoverQuery.trim().toLowerCase();
    if (!query) {
      return publicLeagues;
    }
    return publicLeagues.filter((league) => {
      const haystack =
        `${league.name} ${league.description ?? ''}`.toLowerCase();
      return haystack.includes(query);
    });
  })();
  const hasPublicLeagues =
    publicLeagues === undefined || publicLeagues.length > 0;
  const shouldShowDiscoverTab = isSignedIn && hasPublicLeagues;
  const [activeTab, setActiveTab] = useState<'my' | 'discover'>(
    isSignedIn ? 'my' : 'discover',
  );

  useEffect(() => {
    // Authentication and data availability constrain which tab can exist.
    // oxlint-disable-next-line react/set-state-in-effect
    setActiveTab(isSignedIn ? 'my' : hasPublicLeagues ? 'discover' : 'my');
  }, [hasPublicLeagues, isSignedIn]);

  // Only the signed-in view needs this query. Waiting on it for everyone meant
  // signed-out visitors and crawlers only ever got the skeleton, since the
  // query never resolves for them.
  if (isSignedIn && leagues === undefined) {
    return <LeaguesPageSkeleton />;
  }
  const myLeagues = leagues ?? [];

  return (
    <AppPageLayout
      // Public route: signed-out visitors get the explainer and the public
      // league directory full width, with none of the signed-in furniture.
      // MyLeaguesCard is deliberately absent from the rails here — this page is
      // already the long form of that card.
      leftLabel={isSignedIn ? 'Profile and quick links' : undefined}
      left={
        isSignedIn ? (
          <>
            <RailItem hideOnMobile>
              <ProfileCard me={me} />
            </RailItem>
            <RailItem order={2}>
              <QuickLinksCard />
            </RailItem>
          </>
        ) : undefined
      }
      rightLabel={isSignedIn ? 'Suggested players' : undefined}
      right={
        isSignedIn ? (
          <>
            <RailItem order={1}>
              <SuggestedFollowsCard />
            </RailItem>
            <RailItem order={3}>
              <RailFooterLinks />
            </RailItem>
          </>
        ) : undefined
      }
    >
      <div>
        <div className="mb-7">
          <PageHeader
            title="Leagues"
            actionsPlacement="trailing"
            className="mb-0"
            actions={
              <div>
                {isSignedIn ? (
                  privateCreateLimitReached ? (
                    <Button
                      size="sm"
                      leftIcon={Plus}
                      disabled
                      tooltip={`You can only create ${privateCreateLimit} private leagues a season.`}
                    >
                      Create
                    </Button>
                  ) : (
                    <Button asChild size="sm" leftIcon={Plus}>
                      <Link to="/leagues/create">Create</Link>
                    </Button>
                  )
                ) : null}
              </div>
            }
          />
        </div>

        {shouldShowDiscoverTab ? (
          <div
            className="reveal-up reveal-delay-1 night-tog mb-6 flex max-w-md gap-1"
            role="group"
            aria-label="League view"
          >
            <Button
              type="button"
              variant="tab"
              size="tab"
              active={activeTab === 'my'}
              aria-pressed={activeTab === 'my'}
              onClick={() => setActiveTab('my')}
              className="flex-1"
            >
              My leagues
            </Button>
            <Button
              type="button"
              variant="tab"
              size="tab"
              active={activeTab === 'discover'}
              aria-pressed={activeTab === 'discover'}
              onClick={() => setActiveTab('discover')}
              className="flex-1"
            >
              Discover
            </Button>
          </div>
        ) : null}

        {isSignedIn && activeTab === 'my' ? (
          <section>
            {myLeagues.length === 0 ? (
              <NoticeCard
                level="subsection"
                icon={Shield}
                title="No leagues yet"
                description="Create one, or open a friend’s league link to join."
              />
            ) : (
              <div className="space-y-2">
                {myLeagues
                  .filter(
                    (league): league is NonNullable<typeof league> =>
                      league != null,
                  )
                  .sort((a, b) =>
                    a.viewerRole === 'admin' && b.viewerRole !== 'admin'
                      ? -1
                      : a.viewerRole !== 'admin' && b.viewerRole === 'admin'
                        ? 1
                        : 0,
                  )
                  .map((league) => (
                    <Link
                      key={league._id}
                      to="/leagues/$slug"
                      params={{ slug: league.slug }}
                      className="night-row flex min-h-18 items-center gap-4 px-4 py-3"
                    >
                      <LeagueName
                        name={league.name}
                        description={league.description}
                        isAdmin={league.viewerRole === 'admin'}
                        isPublic={league.visibility === 'public'}
                      />
                      <MemberCount count={league.memberCount} />
                    </Link>
                  ))}
              </div>
            )}
          </section>
        ) : null}

        {/* With no public leagues there is nothing to discover, so the page
            leads with creating or joining one instead of an empty search. */}
        {hasPublicLeagues && (!isSignedIn || activeTab === 'discover') ? (
          <section className={isSignedIn ? '' : 'mt-2'}>
            <div className="mb-4">
              <h2 className="gpp-display-h2">Discover public leagues</h2>
              <p className="mt-2 text-text-soft">
                Your existing picks count in every league you join.
              </p>
            </div>

            {isSignedIn && publicJoinLimitReached && leagueUsage ? (
              <div className="night-panel mb-4 px-4 py-3">
                <p className="font-black">
                  You&apos;ve used all five public league spots
                </p>
                <p className="mt-1 text-text-soft">
                  Leave one to join another.
                </p>
              </div>
            ) : null}

            <div className="relative mb-4">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <input
                type="text"
                value={discoverQuery}
                onChange={(e) => setDiscoverQuery(e.target.value)}
                aria-label="Search public leagues"
                placeholder="Search public leagues..."
                className="night-input w-full py-2 pr-3 pl-9 text-base"
              />
            </div>

            {publicLeagues === undefined ? (
              <div className="night-panel px-4 py-6 text-center text-text-soft">
                Loading public leagues...
              </div>
            ) : filteredPublicLeagues.length === 0 ? (
              <div className="night-panel px-4 py-6 text-center text-text-soft">
                {discoverQuery.trim()
                  ? 'No public leagues match your search.'
                  : 'No public leagues yet.'}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredPublicLeagues.map((league) => (
                  <Link
                    key={league._id}
                    to="/leagues/$slug"
                    params={{ slug: league.slug }}
                    className="night-row flex min-h-18 items-center gap-4 px-4 py-3"
                  >
                    <LeagueName
                      name={league.name}
                      description={league.description}
                      isAdmin={league.viewerRole === 'admin'}
                      joined={league.viewerRole === 'member'}
                    />
                    <MemberCount count={league.memberCount} />
                  </Link>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {!isSignedIn && (
          <div className={hasPublicLeagues ? 'mt-12' : undefined}>
            <div className="night-panel mb-10 flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <h2 className="text-2xl leading-tight font-black">
                  Sign in to manage your leagues
                </h2>
                <p className="mt-1 text-text-soft">
                  Create a league or join one from an invite link.
                </p>
              </div>
              <SignInActionButton leftIcon={LogIn} size="md">
                Sign in
              </SignInActionButton>
            </div>
            <LeaguesExplainer />
          </div>
        )}
        <LeaguesLongform />
      </div>
    </AppPageLayout>
  );
}

/**
 * The longer text under the leagues index: what a league changes, how standings
 * treat points from before you joined, and where scoring is explained.
 */
function LeaguesLongform() {
  return (
    <ProseFold
      id="leagues-longform"
      title="More about leagues"
      className="mt-10 sm:mt-14"
    >
      <p className="gpp-reading-copy mt-4 max-w-3xl text-text-soft">
        The global leaderboard ranks everyone who plays. A league ranks only its
        members, so you can see how you’re doing against your friends or
        colleagues.
      </p>
      <p className="gpp-reading-copy mt-4 max-w-3xl text-text-soft">
        Leagues rank members on their season totals, so points you scored before
        joining&nbsp;count. You&nbsp;can&nbsp;be in private and public leagues
        at the same time.
      </p>
      <p className="gpp-reading-copy mt-4 max-w-3xl text-text-soft">
        Playing is free. If you’re new,{' '}
        <Link to="/how-to-play" className="night-link">
          how to play
        </Link>{' '}
        covers scoring and when picks lock.
      </p>
    </ProseFold>
  );
}

function LeagueName({
  name,
  description,
  isAdmin,
  isPublic = false,
  joined = false,
}: {
  name: string;
  description?: string;
  isAdmin: boolean;
  isPublic?: boolean;
  joined?: boolean;
}) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2">
        <h3 className="truncate text-lg leading-tight font-black">{name}</h3>
        {isAdmin ? (
          <>
            <Crown className="size-4 shrink-0" strokeWidth={3} aria-hidden />
            <span className="sr-only">Admin</span>
          </>
        ) : null}
        {isPublic ? (
          <>
            <Globe className="size-4 shrink-0" strokeWidth={2.5} aria-hidden />
            <span className="sr-only">Public</span>
          </>
        ) : null}
        {joined ? (
          <>
            <Check className="size-4 shrink-0" strokeWidth={4} aria-hidden />
            <span className="sr-only">Joined</span>
          </>
        ) : null}
      </div>
      {description ? (
        <p className="mt-0.5 truncate text-sm text-text-soft">{description}</p>
      ) : null}
    </div>
  );
}

function MemberCount({ count }: { count: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xl font-black tabular-nums">
      <Users className="size-5" strokeWidth={2.75} aria-hidden />
      {count}
      <span className="sr-only">{count === 1 ? ' member' : ' members'}</span>
    </span>
  );
}

function LeaguesPageSkeleton() {
  return (
    <AppPageLayout>
      <div>
        <PageHeader title="Leagues" />
        <div
          className="animate-pulse"
          role="status"
          aria-label="Loading leagues"
        >
          <span className="sr-only">Loading leagues</span>
          <div className="space-y-2">
            {[0, 1, 2].map((row) => (
              <div key={row} className="night-row h-18" />
            ))}
          </div>
        </div>
      </div>
    </AppPageLayout>
  );
}
