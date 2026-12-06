import type { Id } from '@convex-generated/dataModel';

import { H2HPicksBar } from '@/components/H2HPicksBar';
import { TopFivePicksBar } from '@/components/TopFivePicksBar';

import type { SeasonGrid, TeamSelections } from './grid';
import { gridAsMatchups } from './grid';

/**
 * Saved season picks or default picks, read-only: the same two bars the
 * dashboard's weekend card uses for a saved session.
 */
export function PicksSummary({
  grid,
  topFive,
  selections,
  top5Title,
}: {
  grid: SeasonGrid;
  topFive: Id<'drivers'>[];
  selections: TeamSelections;
  top5Title: string;
}) {
  const matchups = gridAsMatchups(grid);
  const called = matchups.filter((matchup) => selections[matchup._id]).length;
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium text-text-muted">{top5Title}</p>
        <TopFivePicksBar picks={topFive} drivers={grid.drivers} />
      </div>
      <div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-text-muted">Team-mates</p>
          {called < matchups.length ? (
            <p className="text-xs text-text-muted">
              {called} of {matchups.length} picked
            </p>
          ) : null}
        </div>
        <H2HPicksBar
          matchups={matchups}
          selections={selections}
          ariaLabel="Team-mate picks"
          tone="quiet"
        />
      </div>
    </div>
  );
}
