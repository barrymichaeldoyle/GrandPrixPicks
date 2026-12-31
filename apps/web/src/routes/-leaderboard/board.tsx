import { Trophy } from 'lucide-react';
import type { ReactNode } from 'react';

import { PAGE_SIZE, playerCountFormatter } from './constants';
import { LeaderboardRow } from './rows';
import type { LeaderboardEntry } from './types';
import { Button } from '@/components/Button/Button';
import { Track } from '@/components/night/Track';
import { trackFloor } from '@/components/night/trackProgress';
import { NoticeCard } from '@/components/NoticeCard';

/** From this place down, the viewer's own lane is pinned above the board. */
const PINNED_FROM = 8;

/**
 * Every leaderboard view as a track: a lane per player, their car placed by
 * points. Past the first page the lanes are short and have no car. The season
 * board appends its load-more footer.
 */
export function LeaderboardBoard({
  entries,
  viewerEntry,
  season = false,
  footer,
}: {
  entries: LeaderboardEntry[];
  /** The viewer's own entry, for when they are not on a loaded page. */
  viewerEntry?: LeaderboardEntry | null;
  /** A season of points: start the track near last place, not at zero. */
  season?: boolean;
  footer?: ReactNode;
}) {
  const leaderPoints = entries[0]?.points ?? 0;
  const floor = season
    ? trackFloor(entries.slice(0, PAGE_SIZE).map((entry) => entry.points))
    : 0;
  // Anywhere past the first screen, the viewer's lane is also up here.
  const viewerIndex = entries.findIndex((entry) => entry.isViewer);
  const pinned =
    viewerIndex >= PINNED_FROM
      ? entries[viewerIndex]
      : viewerIndex === -1
        ? viewerEntry
        : null;
  return (
    <div className="space-y-3">
      {pinned ? (
        <Track>
          <LeaderboardRow
            entry={{ ...pinned, isViewer: true }}
            leaderPoints={leaderPoints}
            floor={floor}
          />
        </Track>
      ) : null}
      <Track>
        {entries.map((entry, index) => (
          <LeaderboardRow
            key={entry.userId}
            entry={entry}
            leaderPoints={leaderPoints}
            floor={floor}
            dense={index >= PAGE_SIZE}
          />
        ))}
      </Track>
      {footer}
    </div>
  );
}

export function SeasonLeaderboardLayout({
  entries,
  hasMore,
  totalCount,
  isLoadingMore,
  onLoadMore,
  viewerEntry,
}: {
  entries: LeaderboardEntry[];
  viewerEntry?: LeaderboardEntry | null;
  hasMore: boolean;
  totalCount: number;
  isLoadingMore: boolean;
  onLoadMore?: () => void;
}) {
  if (entries.length === 0) {
    return (
      <NoticeCard
        data-testid="leaderboard-empty"
        icon={Trophy}
        title="No scores yet"
        description="Scores appear after the first session results."
      />
    );
  }

  // Nothing to load and nothing worth saying about the end of a single page:
  // no footer, rather than an empty band under the table.
  const showFooter = hasMore || entries.length > PAGE_SIZE;

  return (
    <LeaderboardBoard
      entries={entries}
      viewerEntry={viewerEntry}
      season
      footer={
        showFooter && (
          <div className="flex min-h-[3rem] flex-col items-center justify-center py-2">
            {hasMore && (
              <Button
                variant="secondary"
                loading={isLoadingMore}
                onClick={onLoadMore}
              >
                Load more
              </Button>
            )}
            {!hasMore && entries.length > PAGE_SIZE && (
              <p className="text-sm text-text-muted">
                {playerCountFormatter.format(totalCount)} players
              </p>
            )}
          </div>
        )
      }
    />
  );
}
