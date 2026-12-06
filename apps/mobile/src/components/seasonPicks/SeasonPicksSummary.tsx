import { gridAsMatchups } from '@grandprixpicks/shared/seasonPicksGrid';

import { Text, View } from '../../tw';
import { H2HPicksBar } from '../picks/H2HPicksBar';
import { TopFivePicksBar } from '../picks/TopFivePicksBar';
import type { SeasonGrid } from './SeasonPicksEditor';

const LABEL = 'text-xs font-medium text-muted';

/**
 * Saved season picks or default picks, read-only: the two bars the weekend
 * card uses for a saved session (web `PicksSummary`).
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
    <View className="gap-5">
      <View>
        <Text className={LABEL}>{top5Title}</Text>
        <TopFivePicksBar drivers={grid.drivers} picks={topFive} />
      </View>
      <View>
        <View className="flex-row items-center justify-between gap-3">
          <Text className={LABEL}>Team-mates</Text>
          {called < matchups.length ? (
            <Text className="text-muted text-xs">
              {`${called} of ${matchups.length} picked`}
            </Text>
          ) : null}
        </View>
        <H2HPicksBar matchups={matchups} selections={selections} tone="quiet" />
      </View>
    </View>
  );
}
