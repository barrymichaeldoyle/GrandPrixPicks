import type { Id } from '@convex-generated/dataModel';
import { hasProfile } from '@grandprixpicks/shared/displayName';
import { Link } from '@tanstack/react-router';

import { FollowButton } from '@/components/FollowButton';
import { InlineLoader } from '@/components/InlineLoader';
import { TrackLane } from '@/components/night/TrackLane';
import { trackProgress } from '@/components/night/trackProgress';

import { useFollowColumn } from './followColumn';
import type { LeaderboardEntry } from './types';

export function LeaderboardRow({
  entry,
  leaderPoints,
  floor,
  dense = false,
}: {
  entry: LeaderboardEntry;
  leaderPoints: number;
  /** The score at the left edge of the track. See `trackFloor`. */
  floor: number;
  /** No car: far down a long board. The viewer always keeps theirs. */
  dense?: boolean;
}) {
  // Present once a viewer is signed in. Unsigned responses strip it (see
  // `toBoardEntry`). The fallback is that rule, not defensive coding.
  const name = entry.displayName ?? entry.username;
  const followedIds = useFollowColumn();

  return (
    <TrackLane
      player={entry}
      rank={entry.rank}
      points={entry.points}
      progress={trackProgress(entry.points, leaderPoints, floor)}
      isViewer={entry.isViewer}
      mood={entry.rank <= 3 ? 'happy' : 'ok'}
      dense={dense && !entry.isViewer}
      testId="leaderboard-entry"
      name={
        <>
          {name}
          {entry.isViewer ? <span className="sr-only"> (you)</span> : null}
        </>
      }
      renderRoad={
        // No username, so no profile: a link here pointed at /p/Anonymous.
        hasProfile(entry.username)
          ? (road) => (
              <Link
                to="/p/$username"
                params={{ username: entry.username }}
                search={{ from: undefined, fromLabel: undefined }}
                {...road}
              />
            )
          : undefined
      }
      // The board is where a player sees who is around their rank, so it is
      // where they can follow them. The viewer's own lane keeps the space, so
      // every car runs on the same length of road.
      trailing={
        followedIds ? (
          <span className="flex w-[3.25rem] shrink-0 sm:w-14">
            {entry.isViewer ? null : (
              <FollowButton
                followeeId={entry.userId as Id<'users'>}
                isFollowing={followedIds.has(entry.userId)}
                source="leaderboard"
                quiet
              />
            )}
          </span>
        ) : null
      }
    />
  );
}

export function LeaderboardContentLoader() {
  return (
    <div className="py-15.25">
      <InlineLoader />
    </div>
  );
}
