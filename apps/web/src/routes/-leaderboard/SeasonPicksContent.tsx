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

import { Avatar } from '@/components/Avatar';
import { Flag } from '@/components/Flag';
import { NoticeCard } from '@/components/NoticeCard';
import type { SeasonGrid } from '@/components/seasonPicks/grid';
import { podiumClasses } from '@/lib/podium';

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

  return (
    <div className="space-y-3" data-testid="season-picks-board">
      <p className="text-sm text-text-muted" data-testid="season-picks-status">
        {status}
      </p>
      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <table className="broadcast-table w-full table-fixed">
          <thead>
            <tr className="border-b border-border">
              <th className="w-14 py-2.5 pr-2 pl-4 text-left text-xs font-medium text-text-muted">
                Rank
              </th>
              <th className="py-2.5 pr-2 text-left text-xs font-medium text-text-muted">
                Player
              </th>
              <th className="hidden py-2.5 pr-2 text-left text-xs font-medium text-text-muted sm:table-cell">
                {SEASON_PICKS_TOP5_TITLE}
              </th>
              <th className="w-20 py-2.5 pr-4 pl-2 text-right text-xs font-medium text-text-muted">
                Points
              </th>
            </tr>
          </thead>
          <tbody>
            {board.entries.map((entry) => {
              const isViewer = entry.userId === viewerId;
              const name = entry.username ?? ANONYMOUS_NAME;
              return (
                <tr
                  key={entry.userId}
                  className={`border-b border-border last:border-0 ${
                    isViewer ? 'bg-surface-elevated' : ''
                  }`}
                  data-viewer={isViewer}
                  data-testid="season-picks-entry"
                >
                  <td
                    className={`w-14 py-2.5 pr-2 pl-4 ${isViewer ? 'gpp-stripe' : ''}`}
                  >
                    {entry.rank === null ? (
                      <span className="text-text-muted">–</span>
                    ) : (
                      <span
                        className={`gpp-mono inline-flex h-7 w-7 items-center justify-center rounded-sm border text-sm ${
                          podiumClasses(entry.rank) ??
                          `border-transparent ${isViewer ? 'text-accent' : 'text-text-muted'}`
                        }`}
                      >
                        {entry.rank}
                      </span>
                    )}
                  </td>
                  <td className="max-w-0 py-2.5 pr-2">
                    {entry.username ? (
                      <Link
                        to="/p/$username"
                        params={{ username: entry.username }}
                        search={{ from: undefined, fromLabel: undefined }}
                        className="flex min-w-0 items-center gap-3 font-medium text-text hover:text-accent"
                      >
                        <Avatar
                          avatarUrl={entry.avatarUrl ?? undefined}
                          username={name}
                          size="sm"
                        />
                        <span className="truncate">{name}</span>
                      </Link>
                    ) : (
                      <span className="flex min-w-0 items-center gap-3 font-medium text-text">
                        <Avatar username={name} size="sm" />
                        <span className="truncate">{name}</span>
                      </span>
                    )}
                  </td>
                  <td className="hidden py-2.5 pr-2 sm:table-cell">
                    <ol
                      className="flex flex-wrap items-center gap-x-2.5 gap-y-1"
                      aria-label={`${name}’s championship Top 5`}
                    >
                      {entry.topFive.map((driverId, index) => {
                        const driver = drivers.get(driverId);
                        return (
                          <li
                            key={driverId}
                            className="flex items-center gap-1 text-xs text-text"
                          >
                            <span className="gpp-mono text-text-muted">
                              P{index + 1}
                            </span>
                            {driver?.nationality ? (
                              <Flag code={driver.nationality} size="xs" />
                            ) : null}
                            <span className="gpp-mono">
                              {driver?.code ?? '???'}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  </td>
                  <td className="py-2.5 pr-4 pl-2 text-right">
                    <span className="gpp-mono font-medium text-text">
                      {entry.score ? entry.score.points : '–'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
