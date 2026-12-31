import { gridAsMatchups } from '@grandprixpicks/shared/seasonPicksGrid';

import { View } from '../../tw';
import { Kerb } from '../night/Kerb';
import { H2HPicksBar } from '../picks/H2HPicksBar';
import { TopFivePicksBar } from '../picks/TopFivePicksBar';
import type { SeasonGrid } from './SeasonPicksEditor';

/**
 * Saved season picks or default picks, read-only, drawn as the
 * weekend card draws a saved session.
 */
export function SeasonPicksSummary({
  grid,
  topFive,
  selections,
  top5Title,
}: {
  grid: SeasonGrid;
  topFive: ReadonlyArray<string>;
  selections: Record<string, string>;
  top5Title: string;
}) {
  const matchups = gridAsMatchups(grid);
  const called = matchups.filter((matchup) => selections[matchup._id]).length;
  return (
    <View className="gap-4">
      <View accessibilityLabel={top5Title}>
        <TopFivePicksBar drivers={grid.drivers} picks={topFive} />
      </View>
      {called === 0 ? null : (
        <>
          <Kerb />
          <H2HPicksBar matchups={matchups} selections={selections} />
        </>
      )}
    </View>
  );
}
