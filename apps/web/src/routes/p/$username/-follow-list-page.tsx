import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';

import { Avatar } from '@/components/Avatar';
import { Button, primaryButtonStyles } from '@/components/Button/Button';
import { FollowButton } from '@/components/FollowButton';
import { NoticeCard } from '@/components/NoticeCard';
import { Pill } from '@/components/Pill';
import { useQuery } from '@/integrations/convex/query';
import { resolveDisplayName } from '@grandprixpicks/shared/displayName';
import { keepSeenRows } from '@grandprixpicks/shared/follows';

type FollowListKind = 'followers' | 'following';

type FollowListUser = {
  _id: Id<'users'>;
  avatarUrl?: string | null;
  username?: string | null;
  displayName?: string | null;
  seasonRank?: number;
  seasonPoints?: number;
  followsViewer?: boolean;
};

type FollowListProfile = {
  _id: Id<'users'>;
  avatarUrl?: string | null;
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
      <div className="min-h-full bg-page">
        <div className="mx-auto max-w-2xl px-4 py-6">
          <NoticeCard
            level="page"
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

  const displayName = resolveDisplayName(profile);
  const profileUsername = profile.username ?? username;

  return (
    <div className="min-h-full bg-page">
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

        <header className="broadcast-field mb-5 flex items-center gap-3 px-4 py-5 sm:gap-4 sm:px-6 sm:py-6">
          <Avatar
            avatarUrl={profile.avatarUrl}
            username={profile.username}
            size="lg"
          />
          <div className="min-w-0">
            <h1 className="font-title truncate text-xl font-black wrap-anywhere text-white italic sm:text-2xl">
              {displayName}
            </h1>
            {profile.username && (
              <p className="truncate text-text-muted">@{profile.username}</p>
            )}
          </div>
        </header>

        <nav
          aria-label={`${displayName}'s follows`}
          className="mb-4 grid grid-cols-2 gap-1 rounded-md border border-border bg-surface p-1"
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
          <ul className="divide-y-2 divide-page overflow-hidden bg-broadcast-row">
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
        <span
          className={`ml-1.5 tabular-nums ${active ? '' : 'text-text-muted'}`}
        >
          {count ?? ''}
        </span>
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
    <li className={`relative ${isViewer ? 'bg-accent/10' : ''}`}>
      <div className="flex items-center gap-3 px-3 py-3 transition-colors focus-within:bg-broadcast-hover hover:bg-broadcast-hover sm:px-4">
        <Avatar avatarUrl={user.avatarUrl} username={user.username} size="md" />
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-2">
            {/* The name's link covers the row; the follow button sits above it. */}
            <Link
              to="/p/$username"
              params={{ username: user.username ?? 'anonymous' }}
              search={{ from: undefined, fromLabel: undefined }}
              className="truncate font-semibold text-text after:absolute after:inset-0"
            >
              {name}
            </Link>
            {isViewer && (
              <span className="shrink-0 rounded-full bg-accent px-1.5 text-xs font-extrabold text-text-on-accent">
                You
              </span>
            )}
          </p>
          <p className="flex min-w-0 items-center gap-2 text-sm text-text-muted">
            {user.username && (
              <span className="truncate">@{user.username}</span>
            )}
            {user.followsViewer && (
              <Pill size="sm" className="shrink-0">
                Follows you
              </Pill>
            )}
          </p>
        </div>
        <div className="w-16 shrink-0 text-right leading-tight">
          {user.seasonRank !== undefined && user.seasonPoints !== undefined && (
            <>
              <p className="font-semibold text-text tabular-nums">
                P{user.seasonRank}
              </p>
              <p className="text-xs text-text-muted tabular-nums">
                {user.seasonPoints.toLocaleString('en-GB')} pts
              </p>
            </>
          )}
        </div>
        <div className="relative z-10 w-[5.5rem] shrink-0">
          {!isViewer && <FollowButton compact followeeId={user._id} />}
        </div>
      </div>
    </li>
  );
}
