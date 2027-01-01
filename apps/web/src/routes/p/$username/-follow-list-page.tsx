import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';

import { formatPts } from '@/lib/points';
import { Button, primaryButtonStyles } from '@/components/Button/Button';
import { FollowButton } from '@/components/FollowButton';
import { NoticeCard } from '@/components/NoticeCard';
import { PlayerHelmet } from '@/components/night/PlayerHelmet';
import { useQuery } from '@/integrations/convex/query';
import { resolveDisplayName } from '@grandprixpicks/shared/displayName';
import { keepSeenRows } from '@grandprixpicks/shared/follows';

type FollowListKind = 'followers' | 'following';

type FollowListUser = {
  _id: Id<'users'>;
  helmetColor?: string;
  carColor?: string;
  accessory?: string | null;
  username?: string | null;
  displayName?: string | null;
  seasonRank?: number;
  seasonPoints?: number;
  followsViewer?: boolean;
};

type FollowListProfile = {
  _id: Id<'users'>;
  helmetColor?: string;
  carColor?: string;
  accessory?: string | null;
  username?: string | null;
  displayName?: string | null;
  isOwner: boolean;
};

type FollowListPageProps = {
  kind: FollowListKind;
  username: string;
  profile: FollowListProfile | null;
  users: FollowListUser[] | null;
  viewerUserId?: Id<'users'>;
};

/**
 * `/p/:username/followers` and `/following`: one page with a switch between
 * the two lists, under the player they belong to.
 *
 * Each row carries the player's place on the season board and whether they
 * follow you back (`follows.listFollowers` / `listFollowing`), so the list
 * reads as people you race against. Mobile's `FollowListScreen` is the same
 * page; change both.
 */
export function FollowListPage({
  kind,
  username,
  profile,
  users,
  viewerUserId,
}: FollowListPageProps) {
  // The signed-out gate lives in the routes, not here: it has to short-circuit
  // ahead of the profile and follow-list queries this component renders from,
  // so an anonymous visitor never waits on data they will not be shown.

  // Someone unfollowed from this list keeps their row (now reading Follow)
  // for the visit, so a slipped click can be undone in place.
  const [seen, setSeen] = useState<FollowListUser[]>([]);
  const rows = users ? keepSeenRows(seen, users) : users;
  if (rows && rows.length !== seen.length) {
    setSeen(rows);
  }
  const counts = useQuery(
    api.follows.getFollowCounts,
    profile ? { userId: profile._id } : 'skip',
  );

  if (!profile) {
    return (
      <div className="min-h-full">
        <div className="mx-auto max-w-2xl px-4 py-6">
          <NoticeCard
            level="page"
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

  const displayName = resolveDisplayName(profile);
  const profileUsername = profile.username ?? username;

  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-2xl px-4 py-6">
        <Button
          asChild
          size="sm"
          variant="text"
          leftIcon={ArrowLeft}
          className="mb-4"
        >
          <Link
            to="/p/$username"
            params={{ username: profileUsername }}
            search={{ from: undefined, fromLabel: undefined }}
          >
            Back to profile
          </Link>
        </Button>

        <header className="mb-6 flex items-center gap-4">
          <PlayerHelmet
            player={{ ...profile, userId: profile._id }}
            className="w-20 shrink-0 sm:w-24"
          />
          <div className="min-w-0">
            <h1 className="night-title wrap-anywhere">{displayName}</h1>
            {profile.username && (
              <p className="mt-1 truncate font-bold">@{profile.username}</p>
            )}
          </div>
        </header>

        <nav
          aria-label={`${displayName}'s follows`}
          className="night-tog mb-4 grid grid-cols-2"
        >
          <FollowListTab
            active={kind === 'followers'}
            count={counts?.followerCount}
            label="Followers"
            to="/p/$username/followers"
            username={profileUsername}
          />
          <FollowListTab
            active={kind === 'following'}
            count={counts?.followingCount}
            label="Following"
            to="/p/$username/following"
            username={profileUsername}
          />
        </nav>

        {rows === null ? (
          <NoticeCard description="Sign in to see this list." />
        ) : rows.length === 0 ? (
          <NoticeCard
            icon={kind === 'followers' ? Users : UserPlus}
            title={
              kind === 'followers'
                ? 'No followers yet'
                : 'Not following anyone yet'
            }
            action={
              kind === 'following' && profile.isOwner ? (
                <Link to="/leaderboard" className={primaryButtonStyles('sm')}>
                  Find players on the leaderboard
                </Link>
              ) : undefined
            }
          />
        ) : (
          <ul className="space-y-2">
            {rows.map((user) => (
              <FollowListUserRow
                key={user._id}
                user={user}
                isViewer={user._id === viewerUserId}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function FollowListTab({
  active,
  count,
  label,
  to,
  username,
}: {
  active: boolean;
  count: number | undefined;
  label: string;
  to: '/p/$username/followers' | '/p/$username/following';
  username: string;
}) {
  return (
    <Button
      asChild
      variant="tab"
      size="tab"
      active={active}
      className="justify-center"
    >
      <Link
        to={to}
        params={{ username }}
        search={{ from: undefined, fromLabel: undefined }}
        aria-current={active ? 'page' : undefined}
        replace
      >
        {label}
        <span className="ml-1.5 tabular-nums">{count ?? ''}</span>
      </Link>
    </Button>
  );
}

function FollowListUserRow({
  user,
  isViewer,
}: {
  user: FollowListUser;
  isViewer: boolean;
}) {
  const name = resolveDisplayName(user);

  return (
    <li
      className={`night-row relative flex items-center gap-3 px-3 py-2 hover:bg-row-hover ${isViewer ? 'night-you' : ''}`}
    >
      <PlayerHelmet
        player={{ ...user, userId: user._id }}
        className="w-12 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2">
          {/* The name's link covers the row; the follow button sits above it. */}
          <Link
            to="/p/$username"
            params={{ username: user.username ?? 'anonymous' }}
            search={{ from: undefined, fromLabel: undefined }}
            className="truncate text-lg font-black after:absolute after:inset-0"
          >
            {name}
          </Link>
          {isViewer && <span className="sr-only">You</span>}
        </p>
        {user.followsViewer && (
          <p className="text-sm font-bold text-text-soft">Follows you</p>
        )}
      </div>
      {user.seasonRank !== undefined && user.seasonPoints !== undefined && (
        <div className="shrink-0 text-right leading-none">
          <p className="text-2xl font-black tabular-nums">P{user.seasonRank}</p>
          <p className="mt-1 text-xs font-bold tabular-nums">
            {formatPts(user.seasonPoints)}
          </p>
        </div>
      )}
      {!isViewer && (
        <div className="relative z-10 shrink-0">
          <FollowButton compact quiet followeeId={user._id} />
        </div>
      )}
    </li>
  );
}
