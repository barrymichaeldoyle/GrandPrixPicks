import { Crown, UserCheck, UserPlus } from 'lucide-react';
import type { ReactNode } from 'react';

import { Track } from './night/Track';
import { TrackLane } from './night/TrackLane';
import { trackFloor, trackProgress } from './night/trackProgress';

/** From this place down, the viewer's own lane is pinned above the board. */
const PINNED_FROM = 8;
/** Past this many players the lanes are short and have no car. */
const CARS_UP_TO = 50;

export type LeagueMembersListItem = {
  _id: string;
  userId: string;
  username: string;
  displayName: string;
  helmetColor?: string;
  carColor?: string;
  accessory?: string | null;
  role: 'admin' | 'member';
  top5Picked?: boolean;
  h2hPicked?: boolean;
  isViewer: boolean;
  isFollowing?: boolean;
  /**
   * A family player (`docs/family-players.md`): a nickname with no profile,
   * so no link, no handle and no follow button.
   */
  familyPlayer?: boolean;
  rank?: number;
  points?: number;
  correctPicks?: number;
  totalPicks?: number;
};

type ProfileLinkProps = {
  username: string;
  className?: string;
  children: ReactNode;
};

type Props = {
  members: LeagueMembersListItem[];
  showPredictionStatus: boolean;
  gameMode?: 'combined' | 'top5' | 'h2h';
  /** A season of points: start the track near last place, not at zero. */
  season?: boolean;
  renderProfileLink: (props: ProfileLinkProps) => ReactNode;
  onFollow?: (userId: string) => void;
  onUnfollow?: (userId: string) => void;
};

function getPredictionIndicatorLabel(
  top5Picked?: boolean,
  h2hPicked?: boolean,
): string | null {
  if (top5Picked === undefined || h2hPicked === undefined) {
    return null;
  }
  if (top5Picked && h2hPicked) {
    return 'Top 5 and team-mates picked';
  }
  if (top5Picked && !h2hPicked) {
    return 'Top 5 picked, team-mates not picked';
  }
  if (!top5Picked && h2hPicked) {
    return 'Team-mates picked, Top 5 not picked';
  }
  return 'No picks yet';
}

export function LeagueMembersListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="night-track animate-pulse" aria-hidden>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="night-lane h-18" />
      ))}
    </div>
  );
}

/**
 * A league's standings as a track. Members without a score are at the start of
 * it, with no rank.
 */
export function LeagueMembersList({
  members,
  showPredictionStatus,
  gameMode = 'top5',
  season = false,
  renderProfileLink,
  onFollow,
  onUnfollow,
}: Props) {
  const scores = members.flatMap((member) => member.points ?? []);
  const leaderPoints = Math.max(0, ...scores);
  const floor = season ? trackFloor(scores) : 0;
  const viewerIndex = members.findIndex((member) => member.isViewer);
  const offersFollow = members.some((member) => canFollow(member));

  function lane(member: LeagueMembersListItem, dense: boolean) {
    const picked = showPredictionStatus
      ? getPredictionIndicatorLabel(member.top5Picked, member.h2hPicked)
      : null;
    const correct =
      gameMode === 'h2h' &&
      member.correctPicks !== undefined &&
      member.totalPicks !== undefined
        ? `${member.correctPicks}/${member.totalPicks} correct`
        : null;
    const notes = [
      member.familyPlayer ? 'Family player' : null,
      correct,
      picked,
    ].filter((note) => note !== null);
    return (
      <TrackLane
        key={member._id}
        player={member}
        rank={member.rank ?? null}
        points={member.points ?? null}
        progress={trackProgress(member.points ?? 0, leaderPoints, floor)}
        isViewer={member.isViewer}
        mood={member.rank !== undefined && member.rank <= 3 ? 'happy' : 'ok'}
        dense={dense}
        name={
          <>
            {member.displayName}
            {member.isViewer ? <span className="sr-only"> (you)</span> : null}
            {member.role === 'admin' ? (
              <>
                <Crown
                  className="ml-1.5 inline size-4 align-[-0.125em]"
                  strokeWidth={3}
                  aria-hidden
                />
                <span className="sr-only"> Admin</span>
              </>
            ) : null}
          </>
        }
        renderRoad={
          member.familyPlayer
            ? undefined
            : (road) =>
                renderProfileLink({ username: member.username, ...road })
        }
        trailing={
          offersFollow ? (
            <span className="flex w-[3.25rem] shrink-0 sm:w-14">
              {canFollow(member) ? (
                <button
                  type="button"
                  onClick={() =>
                    member.isFollowing
                      ? onUnfollow?.(member.userId)
                      : onFollow?.(member.userId)
                  }
                  aria-label={
                    member.isFollowing
                      ? `Unfollow @${member.username}`
                      : `Follow @${member.username}`
                  }
                  className="night-btn night-btn-sm night-btn-dark w-10 shrink-0 px-0 pointer-coarse:w-11"
                >
                  {member.isFollowing ? (
                    <UserCheck
                      className="size-4 text-accent"
                      strokeWidth={3}
                      aria-hidden
                    />
                  ) : (
                    <UserPlus className="size-4" strokeWidth={3} aria-hidden />
                  )}
                </button>
              ) : null}
            </span>
          ) : null
        }
      >
        {notes.length > 0 ? (
          <p className="px-3 pb-2 text-sm font-bold text-text-soft">
            {notes.join(' · ')}
          </p>
        ) : null}
      </TrackLane>
    );
  }

  return (
    <div className="space-y-3">
      {viewerIndex >= PINNED_FROM ? (
        <Track>{lane(members[viewerIndex]!, false)}</Track>
      ) : null}
      <Track>
        {members.map((member, index) =>
          lane(member, index >= CARS_UP_TO && !member.isViewer),
        )}
      </Track>
    </div>
  );
}

function canFollow(member: LeagueMembersListItem): boolean {
  return (
    !member.isViewer && !member.familyPlayer && member.isFollowing !== undefined
  );
}
