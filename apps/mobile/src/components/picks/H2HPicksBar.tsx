import { teamCode } from '@grandprixpicks/shared/teamCode';
import { useState } from 'react';

import { displayTeamName } from '../../lib/teamColors';
import { Pressable, View } from '../../tw';
import { DriverTile, TILE_GAP, tileGrid } from '../predict/DriverTile';

// `displayName` is what VoiceOver reads: a code like "LEC" is spoken as a word.
type H2HDriver = {
  _id: string;
  code: string;
  displayName?: string | null;
  nationality?: string | null;
};

export type H2HBarMatchup = {
  _id: string;
  team: string;
  driver1: H2HDriver;
  driver2: H2HDriver;
};

/** What VoiceOver reads for one battle, here and on the duel's progress dots. */
export function battleLabel({
  matchup,
  index,
  count,
  selectedId,
  inferred,
}: {
  matchup: H2HBarMatchup;
  index: number;
  count: number;
  selectedId: string | undefined;
  inferred: boolean;
}): string {
  const picked = [matchup.driver1, matchup.driver2].find(
    (driver) => driver._id === selectedId,
  );
  return `Team-mate pick ${index + 1} of ${count}, ${displayTeamName(matchup.team)}. ${
    picked
      ? `${picked.displayName ?? picked.code} picked${inferred ? ' from your Top 5' : ''}`
      : 'Not picked yet'
  }.`;
}

/**
 * Every team-mate battle at a glance: the driver called in each, as a tile
 * from the tray, or the team's code on an empty plate where none is.
 */
export function H2HPicksBar({
  matchups,
  selections,
  inferredMatchupIds,
  onSelectIndex,
}: {
  matchups: ReadonlyArray<H2HBarMatchup>;
  selections: Record<string, string | undefined>;
  /** Calls filled in from the Top 5, which VoiceOver says. */
  inferredMatchupIds?: ReadonlySet<string>;
  onSelectIndex?: (index: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const { tileWidth } = tileGrid(width);

  return (
    <View
      className="flex-row flex-wrap justify-center"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ columnGap: TILE_GAP, minHeight: 62, rowGap: 5 }}
    >
      {width === 0
        ? null
        : matchups.map((matchup, index) => {
            const selectedId = selections[matchup._id];
            const picked = [matchup.driver1, matchup.driver2].find(
              (driver) => driver._id === selectedId,
            );
            const label = battleLabel({
              matchup,
              index,
              count: matchups.length,
              selectedId,
              inferred: Boolean(inferredMatchupIds?.has(matchup._id)),
            });
            const tile = (
              <DriverTile
                code={picked ? picked.code : teamCode(matchup.team)}
                empty={!picked}
                nationality={picked?.nationality}
                team={matchup.team}
                width={tileWidth}
              />
            );
            return onSelectIndex ? (
              <Pressable
                accessibilityLabel={label}
                accessibilityRole="button"
                key={matchup._id}
                onPress={() => onSelectIndex(index)}
              >
                {tile}
              </Pressable>
            ) : (
              <View accessibilityLabel={label} accessible key={matchup._id}>
                {tile}
              </View>
            );
          })}
    </View>
  );
}
