import { hasProfile } from '@grandprixpicks/shared/displayName';
// Manual memo on purpose: mobile has no React Compiler.
// oxlint-disable-next-line no-restricted-imports
import { memo } from 'react';

import { leaderboardRowLabel } from '../lib/leaderboardRowLabel';
import { standingDetail } from '../lib/standings';
import type { NightPlayer } from './night/Helmet';
import { TrackLane, trackProgress } from './night/TrackLane';

export type Standing = NightPlayer & {
  rank: number;
  username: string;
  displayName?: string;
  points: number;
  isViewer?: boolean;
};

/**
 * One player's lane on a board, with what VoiceOver says about it. Lanes sit
 * in a `nightTrack`, or in a list drawn as one.
 */
export const StandingRow = memo(function StandingRow({
  entry,
  leaderPoints,
  from = 0,
  final = false,
  selected,
  last = false,
  onPress,
}: {
  entry: Standing;
  leaderPoints?: number;
  /** Points at the left end of the lane. See `trackProgress`. */
  from?: number;
  final?: boolean;
  /** Open in the column beside the board. */
  selected?: boolean;
  last?: boolean;
  /** Takes the username, so a list can pass one stable function. */
  onPress: (username: string) => void;
}) {
  const name = entry.displayName ?? entry.username;
  return (
    <TrackLane
      accessibilityLabel={leaderboardRowLabel({
        ...entry,
        name,
        subline: standingDetail(entry.rank, entry.points, leaderPoints, final),
      })}
      isViewer={entry.isViewer}
      last={last}
      mood={entry.rank <= 3 ? 'happy' : 'ok'}
      name={name}
      onPress={
        // A player without a username has no profile to open.
        hasProfile(entry.username) ? () => onPress(entry.username) : undefined
      }
      player={entry}
      points={entry.points}
      progress={trackProgress(entry.points, leaderPoints ?? entry.points, from)}
      rank={entry.rank}
      selected={selected}
    />
  );
});
