import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { Link } from '@tanstack/react-router';
import confetti from 'canvas-confetti';
import { useMutation } from 'convex/react';
import { useQuery } from '@/integrations/convex/query';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Gauge,
  Globe,
  Lock,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/Button/Button';
import { XLogoIcon } from '@/components/ShareOnXButton';
import { TabSwitch } from '@/components/TabSwitch';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { buildXShareIntentUrl } from '@/lib/share';
import { siteConfig } from '@/lib/site';
import { toUserFacingMessage } from '@/lib/userFacingError';

import { LeagueFamilyPlayers } from './LeagueFamilyPlayers';
import { LeagueFeed } from './LeagueFeed';
import { LeagueMembers } from './LeagueMembers';
import { leagueRouteApi } from './routeApi';
import type { LeagueView } from './types';

type League = NonNullable<
  ReturnType<typeof useQuery<typeof api.leagues.getLeagueBySlug>>
>;

export function LeagueDetailContent({ league }: { league: League }) {
  const isAdmin = league.viewerRole === 'admin';
  const isMember = league.viewerRole !== null;

  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-4xl px-4 py-6">
        <Button
          asChild
          size="sm"
          variant="text"
          leftIcon={ArrowLeft}
          className="mb-4"
        >
          <Link to="/leagues">Back to leagues</Link>
        </Button>
        <header className="mb-6">
          <h1 className="night-title wrap-anywhere">{league.name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-bold">
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-5" strokeWidth={2.5} aria-hidden />
              {league.memberCount} member{league.memberCount !== 1 ? 's' : ''}
            </span>
            <span className="inline-flex items-center gap-1.5">
              {league.visibility === 'public' ? (
                <Globe className="size-5" strokeWidth={2.5} aria-hidden />
              ) : (
                <Lock className="size-5" strokeWidth={2.5} aria-hidden />
              )}
              {league.visibility === 'public' ? 'Public' : 'Private'}
            </span>
            {isAdmin ? (
              <span className="inline-flex items-center gap-1.5">
                <Crown className="size-5" strokeWidth={2.5} aria-hidden />
                Admin
              </span>
            ) : null}
          </p>
          {league.description && (
            <p className="mt-3 max-w-2xl text-text-soft">
              {league.description}
            </p>
          )}
          {isMember ? (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <InviteButtons slug={league.slug} leagueName={league.name} />
              {isAdmin && (
                <Button
                  asChild
                  size="sm"
                  variant="secondary"
                  leftIcon={Settings}
                >
                  <Link
                    to="/leagues/$slug/settings"
                    params={{ slug: league.slug }}
                  >
                    Settings
                  </Link>
                </Button>
              )}
            </div>
          ) : null}
        </header>

        {/* Join flow for non-members */}
        {!isMember && (
          <JoinSection
            leagueId={league._id}
            hasPassword={league.hasPassword}
            visibility={league.visibility}
            season={league.season}
          />
        )}

        {isMember && (
          <LeagueTabs leagueId={league._id} leagueName={league.name} />
        )}

        {isMember && league.visibility === 'private' && (
          <LeagueFamilyPlayers leagueId={league._id} />
        )}
      </div>
    </div>
  );
}

function JoinSection({
  leagueId,
  hasPassword,
  visibility,
  season,
}: {
  leagueId: Id<'leagues'>;
  hasPassword: boolean;
  visibility: 'private' | 'public';
  season: number;
}) {
  const joinLeague = useMutation(api.leagues.joinLeague);
  const leagueUsage = useQuery(api.leagues.getMyLeagueUsage, { season });
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const joinedCount =
    visibility === 'private'
      ? (leagueUsage?.usage.joinedPrivate ?? 0)
      : (leagueUsage?.usage.joinedPublic ?? 0);
  const joinLimit =
    visibility === 'private'
      ? leagueUsage?.limits.maxPrivateLeaguesJoined
      : leagueUsage?.limits.maxPublicLeaguesJoined;
  const joinLimitReached =
    leagueUsage?.isPro === false &&
    typeof joinLimit === 'number' &&
    Number.isFinite(joinLimit) &&
    joinedCount >= joinLimit;

  async function handleJoin() {
    setError(null);
    setIsJoining(true);
    try {
      const result = await joinLeague({
        leagueId,
        password: password || undefined,
      });
      if (!result.joined) {
        captureAnalyticsEvent('league_join_failed', {
          league_id: leagueId,
          had_password: hasPassword,
        });
        setError('Wrong password. Try again.');
        setIsJoining(false);
        return;
      }
      captureAnalyticsEvent('league_joined', {
        league_id: leagueId,
        had_password: hasPassword,
      });
      await confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
    } catch (err) {
      captureAnalyticsEvent('league_join_failed', {
        league_id: leagueId,
        had_password: hasPassword,
      });
      setError(
        err instanceof Error
          ? toUserFacingMessage(
              err,
              'You couldn’t join this league. Try again.',
            )
          : 'You couldn’t join this league. Try again.',
      );
      setIsJoining(false);
    }
  }

  return (
    <div className="night-panel mb-6 px-5 py-7 text-center">
      {joinLimitReached ? (
        <>
          <h2 className="mb-3 text-2xl leading-tight font-black">
            You&apos;re in {joinLimit} {visibility} leagues, the most allowed
          </h2>
          <p className="mx-auto max-w-md text-text-soft">
            Leave a {visibility} league to join this one.
          </p>
        </>
      ) : (
        <>
          <h2 className="mb-3 text-2xl leading-tight font-black">
            Join this league
          </h2>
          {hasPassword && (
            <div className="mx-auto mb-3 max-w-xs">
              <div className="flex items-center gap-2">
                <Lock
                  className="size-5 shrink-0"
                  strokeWidth={2.5}
                  aria-hidden="true"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  aria-label="League password"
                  className="night-input w-full px-3 py-2 text-center text-base"
                />
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="mb-3 text-sm text-error">
              {error}
            </p>
          )}
          <Button
            size="lg"
            className="min-w-48"
            loading={isJoining}
            onClick={() => void handleJoin()}
          >
            Join
          </Button>
        </>
      )}
    </div>
  );
}

function InviteButtons({
  slug,
  leagueName,
}: {
  slug: string;
  leagueName: string;
}) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const leagueUrl = `${window.location.origin}/leagues/${slug}`;

  const xShareUrl = buildXShareIntentUrl(
    `Join my "${leagueName}" league on ${siteConfig.social.x.handle} 🏎️🏁\n\nPredict the top 5 for every F1 session this season.\n\n#F1`,
    leagueUrl,
  );

  async function copyToClipboard() {
    try {
      await navigator.clipboard.writeText(leagueUrl);
    } catch {
      // A browser can refuse the clipboard: show the link to copy by hand.
      setCopyFailed(true);
      return;
    }
    setCopyFailed(false);
    captureAnalyticsEvent('league_invite_copied', {
      league_slug: slug,
    });
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <Button
        size="sm"
        leftIcon={copied ? Check : Copy}
        onClick={() => void copyToClipboard()}
      >
        {copied ? 'Link copied' : 'Copy invite link'}
      </Button>
      <Button asChild size="sm" variant="secondary">
        <a
          href={xShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            captureAnalyticsEvent('league_invite_shared_x', {
              league_slug: slug,
            })
          }
          aria-label="Share league on X"
        >
          <XLogoIcon className="h-4 w-4" />
        </a>
      </Button>
      <span aria-live="polite" className="sr-only">
        {copied ? 'Link copied!' : ''}
      </span>
      {copyFailed ? (
        <div role="alert" className="w-full">
          <p className="mb-1.5 text-sm font-bold">
            The link wasn’t copied. Copy it from here.
          </p>
          <input
            readOnly
            value={leagueUrl}
            aria-label="Invite link"
            onFocus={(event) => event.currentTarget.select()}
            className="night-input w-full px-3 py-2 text-base"
          />
        </div>
      ) : null}
    </>
  );
}

const VIEW_OPTIONS = [
  { value: 'standings' as const, label: 'Standings', leftIcon: Trophy },
  { value: 'feed' as const, label: 'Feed', leftIcon: Gauge },
];

function LeagueTabs({
  leagueId,
  leagueName,
}: {
  leagueId: Id<'leagues'>;
  leagueName: string;
}) {
  const search = leagueRouteApi.useSearch();
  const navigate = leagueRouteApi.useNavigate();
  const view: LeagueView = search.view ?? 'standings';

  return (
    <div>
      <div className="mb-4">
        <TabSwitch
          value={view}
          onChange={(v) =>
            navigate({
              search: (prev) => ({ ...prev, view: v }),
              replace: true,
            })
          }
          options={VIEW_OPTIONS}
          className="flex gap-1"
          buttonClassName="flex-1"
          ariaLabel="League view"
        />
      </div>
      {view === 'standings' ? (
        <LeagueMembers leagueId={leagueId} leagueName={leagueName} />
      ) : (
        <LeagueFeed leagueId={leagueId} />
      )}
    </div>
  );
}
