import { api } from '@convex-generated/api';
import type { FunctionReturnType } from 'convex/server';
import { Link } from '@tanstack/react-router';

import { PlayerHelmet } from '@/components/night/PlayerHelmet';
import { InlineLoader } from '@/components/InlineLoader';

type Me = FunctionReturnType<typeof api.users.me>;

export function ProfileCard({ me }: { me: Me | undefined }) {
  if (me === undefined) {
    return (
      <div
        className="night-panel overflow-hidden p-3"
        aria-busy="true"
        aria-label="Loading profile"
      >
        {/* Height matches the helmet row below so nothing shifts when it
            loads; the shape of the row is not drawn, only waited for. */}
        <InlineLoader label="Loading profile" className="h-12" size="sm" />
      </div>
    );
  }

  if (!me?.username) {
    return null;
  }

  const displayName = me.displayName?.trim() || me.username;

  return (
    <Link
      to="/p/$username"
      params={{ username: me.username }}
      search={{ from: undefined, fromLabel: undefined }}
      className="night-panel block p-3 transition-colors hover:bg-row-hover"
    >
      <div className="flex items-center gap-2.5">
        <PlayerHelmet
          player={{ ...me, userId: me._id }}
          className="w-12 shrink-0"
        />
        <div className="min-w-0">
          {/* The rail leaves ~140px for text, so a full three-word name only
              fits once it wraps. Two lines at text-sm covers real names; the
              username below stays single-line because it cannot break. */}
          <p className="line-clamp-2 text-base leading-snug font-black break-words text-text">
            {displayName}
          </p>
          <p className="mt-0.5 truncate text-xs text-text-muted">
            @{me.username}
          </p>
        </div>
      </div>
    </Link>
  );
}
