import type { Id } from '@convex-generated/dataModel';
import { Link } from '@tanstack/react-router';
import type { LucideIcon } from 'lucide-react';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button/Button';
import { FollowButton } from '@/components/FollowButton';
import { NoticeCard } from '@/components/NoticeCard';
import { resolveDisplayName } from '@grandprixpicks/shared/displayName';
import { keepSeenRows } from '@grandprixpicks/shared/follows';

type FollowListUser = {
  _id: Id<'users'>;
  avatarUrl?: string | null;
  username?: string | null;
  displayName?: string | null;
};

type FollowListPageProps = {
  username: string;
  displayName: string;
  heading: string;
  emptyMessage: string;
  icon: LucideIcon;
  profileExists: boolean;
  users: FollowListUser[] | null;
  viewerUserId?: Id<'users'>;
};

function FollowListStateShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-full bg-page">
      <div className="mx-auto max-w-2xl px-4 py-6">{children}</div>
    </div>
  );
}

function FollowListUserRow({
  user,
  viewerUserId,
}: {
  user: FollowListUser;
  viewerUserId?: Id<'users'>;
}) {
  const isViewer = viewerUserId !== undefined && user._id === viewerUserId;
  return (
    <li key={user._id}>
      <Link
        to="/p/$username"
        params={{ username: user.username ?? 'anonymous' }}
        search={{ from: undefined, fromLabel: undefined }}
        className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
          isViewer
            ? 'border-accent/30 bg-accent/10'
            : 'border-border bg-surface hover:bg-surface-muted'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar
            avatarUrl={user.avatarUrl}
            username={user.username}
            size="md"
          />
          <div className="min-w-0">
            <p className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium text-text">
                {resolveDisplayName(user)}
              </span>
              {isViewer && (
                <span className="shrink-0 rounded-full bg-accent px-1.5 text-xs font-extrabold text-text-on-accent">
                  You
                </span>
              )}
            </p>
            {user.username && (
              <p className="truncate text-sm text-text-muted">
                @{user.username}
              </p>
            )}
          </div>
        </div>
        {!isViewer && (
          <div
            className="shrink-0"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <FollowButton followeeId={user._id} />
          </div>
        )}
      </Link>
    </li>
  );
}

export function FollowListPage({
  username,
  displayName,
  heading,
  emptyMessage,
  icon: Icon,
  profileExists,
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

  if (!profileExists) {
    return (
      <FollowListStateShell>
        <NoticeCard
          description="User not found."
          action={
            <Link
              to="/leaderboard"
              className="mt-4 inline-block text-accent hover:underline"
            >
              View Leaderboard
            </Link>
          }
        />
      </FollowListStateShell>
    );
  }

  return (
    <FollowListStateShell>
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
          Back to {displayName}
        </Link>
      </Button>
      <div className="mb-6 flex items-center gap-3">
        <Icon className="h-8 w-8 text-accent" aria-hidden />
        <h1 className="text-2xl font-semibold text-text">{heading}</h1>
      </div>

      {rows === null ? (
        <div className="rounded-xl border border-border bg-surface p-6 text-center text-text-muted">
          You must be signed in to view this list.
        </div>
      ) : rows.length === 0 ? (
        <NoticeCard icon={Icon} description={emptyMessage} />
      ) : (
        <ul className="space-y-2">
          {rows.map((user) => (
            <FollowListUserRow
              key={user._id}
              user={user}
              viewerUserId={viewerUserId}
            />
          ))}
        </ul>
      )}
    </FollowListStateShell>
  );
}
