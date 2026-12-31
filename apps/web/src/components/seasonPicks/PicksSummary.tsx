import type { Id } from '@convex-generated/dataModel';

import { H2HPicksBar } from '@/components/H2HPicksBar';
import { TopFivePicksBar } from '@/components/TopFivePicksBar';
import { TopFivePodium } from '@/components/TopFivePodium';

import type { SeasonGrid, TeamSelections } from './grid';
import { gridAsMatchups } from './grid';

/**
 * Saved season picks or default picks, read-only: drawn like the
 * dashboard's saved weekend.
 */
export function PicksSummary({
  grid,
  topFive,
  selections,
  top5Title,
  big = false,
}: {
  grid: SeasonGrid;
  topFive: Id<'drivers'>[];
  selections: TeamSelections;
  top5Title: string;
  /** The podium instead of the one-line bar, where the picks lead the page. */
  big?: boolean;
}) {
  const matchups = gridAsMatchups(grid);
  const called = matchups.filter((matchup) => selections[matchup._id]).length;
  return (
    <div className="space-y-5">
      <div>
        <p className="text-lg font-black text-text">{top5Title}</p>
        {big ? (
          <TopFivePodium
            picks={topFive}
            drivers={grid.drivers}
            className="mt-3"
          />
        ) : (
          <TopFivePicksBar picks={topFive} drivers={grid.drivers} />
        )}
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-lg font-black text-text">Team-mates</p>
          {called < matchups.length ? (
            <p className="text-sm font-semibold text-text-muted">
              {called} of {matchups.length} picked
            </p>
          ) : null}
        </div>
        <H2HPicksBar
          matchups={matchups}
          selections={selections}
          ariaLabel="Team-mate picks"
        />
      </div>
    </div>
  );
}
