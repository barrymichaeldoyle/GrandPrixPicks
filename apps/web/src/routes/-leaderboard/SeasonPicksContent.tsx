import { convexQuery } from '@convex-dev/react-query';
import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { ANONYMOUS_NAME } from '@grandprixpicks/shared/displayName';
import {
  SEASON_PICKS_TOP5_TITLE,
  seasonPicksBoardStatus,
} from '@grandprixpicks/shared/seasonPicksSurfaces';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { FunctionReturnType } from 'convex/server';
import { Trophy } from 'lucide-react';

import { CodePlate } from '@/components/night/CodePlate';
import { Track } from '@/components/night/Track';
import { TrackLane } from '@/components/night/TrackLane';
import { trackProgress } from '@/components/night/trackProgress';
import { NoticeCard } from '@/components/NoticeCard';
import type { SeasonGrid } from '@/components/seasonPicks/grid';

import { LeaderboardContentLoader } from './rows';

export type SeasonPicksBoardData = NonNullable<
  FunctionReturnType<typeof api.seasonPicks.getSeasonPicksBoard>
>;

/**
 * The season picks board as a view of `/leaderboard` (`?time=season_picks`),
 * shown only once season picks are announced and locked. Its own board,
 * never part of the season standings beside it (`docs/season-picks.md`).
 */
export function SeasonPicksContent({
  viewerId,
}: {
  viewerId: Id<'users'> | undefined;
}) {
  const { data: board } = useQuery(
    convexQuery(api.seasonPicks.getSeasonPicksBoard, {}),
  );
  const { data: grid } = useQuery(
    convexQuery(
      api.seasonPicks.getSeasonPicksGrid,
      board ? { season: board.season, scope: 'season_picks' } : 'skip',
    ),
  );
  if (board === undefined || (board !== null && grid === undefined)) {
    return <LeaderboardContentLoader />;
  }
  if (board === null || grid === undefined) {
    return null;
  }
  return <SeasonPicksBoard board={board} grid={grid} viewerId={viewerId} />;
}

export function SeasonPicksBoard({
  board,
  grid,
  viewerId,
}: {
  board: SeasonPicksBoardData;
  grid: SeasonGrid;
  viewerId: Id<'users'> | undefined;
}) {
  if (board.entries.length === 0) {
    return (
      <NoticeCard
        data-testid="season-picks-board-empty"
        icon={Trophy}
        title="No season picks"
      />
    );
  }
  const drivers = new Map(grid.drivers.map((driver) => [driver._id, driver]));
  const status = seasonPicksBoardStatus(board);
  const leaderPoints = Math.max(
    0,
    ...board.entries.map((entry) => entry.score?.points ?? 0),
  );

  return (
    <div className="space-y-3" data-testid="season-picks-board">
      <p className="text-sm text-text-muted" data-testid="season-picks-status">
        {status}
      </p>
      <Track>
        {board.entries.map((entry) => {
          const isViewer = entry.userId === viewerId;
          const username = entry.username;
          const name = username ?? ANONYMOUS_NAME;
          const points = entry.score?.points ?? null;
          return (
            <TrackLane
              key={entry.userId}
              player={{ ...entry, userId: entry.userId }}
              rank={entry.rank}
              points={points}
              progress={trackProgress(points ?? 0, leaderPoints)}
              isViewer={isViewer}
              testId="season-picks-entry"
              name={name}
              renderRoad={
                username
                  ? (road) => (
                      <Link
                        to="/p/$username"
                        params={{ username }}
                        search={{ from: undefined, fromLabel: undefined }}
                        {...road}
                      />
                    )
                  : undefined
              }
            >
              <ol
                className="flex gap-1 px-3 pt-1 pb-3 sm:pl-[3.625rem]"
                aria-label={`${name}’s ${SEASON_PICKS_TOP5_TITLE}`}
              >
                {entry.topFive.map((driverId) => {
                  const driver = drivers.get(driverId);
                  return (
                    <li key={driverId}>
                      <CodePlate
                        code={driver?.code ?? '???'}
                        team={driver?.team}
                        size="sm"
                      />
                    </li>
                  );
                })}
              </ol>
            </TrackLane>
          );
        })}
      </Track>
    </div>
  );
}
