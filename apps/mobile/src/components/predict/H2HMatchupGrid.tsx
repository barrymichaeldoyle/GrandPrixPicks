import {
  Pressable as RNPressable,
  useWindowDimensions,
  View as RNView,
} from 'react-native';

import { displayTeamName, getTeamFill } from '../../lib/teamColors';
import { useColumnWidth, useLayoutClass } from '../../lib/useLayoutClass';
import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';
import { FADES_AS_ONE } from '../night/fade';
import { DriverHelmet } from '../night/Helmet';
import { Slab } from '../night/Slab';
import { NationalityFlag } from '../ui/FlagImage';
import type { H2HDuelDriver, H2HDuelMatchup } from './H2HDuelQuestion';

type H2HMatchupGridProps = {
  matchups: ReadonlyArray<H2HDuelMatchup>;
  selections: Record<string, string>;
  mode: 'interactive' | 'readonly';
  onSelect?: (matchupId: string, driverId: string) => void;
};

const CELL_HEIGHT = 62;
/** Low enough for the whole card on an upright iPhone Duo. */
const MIN_CELL_HEIGHT = 56;
const MAX_CELL_HEIGHT = 104;
/** What a helmet, a code and a flag take at phone size, with their margins. */
const CELL_WIDTH_NEEDED = 190;
const GAP = 8;
/** The bars, the title and the save button around the battles. */
const OTHER_PARTS = 230;

/**
 * One battle to a row on a phone. A big window fits the whole card on screen:
 * one column, or two where it is wide but not tall.
 */
function useBattleGrid(count: number): {
  columns: 1 | 2;
  cellHeight: number;
  /** Of what is drawn in a cell. */
  scale: number;
} {
  const { height } = useWindowDimensions();
  const width = useColumnWidth();
  if (useLayoutClass() === 'compact') {
    return { columns: 1, cellHeight: CELL_HEIGHT, scale: 1 };
  }
  const room = height - OTHER_PARTS;
  const one = room / count - GAP;
  const fourAcross = width / 4 >= CELL_WIDTH_NEEDED;
  const columns = one >= MIN_CELL_HEIGHT || !fourAcross ? 1 : 2;
  const fits = columns === 1 ? one : room / Math.ceil(count / 2) - GAP;
  const cellHeight = Math.round(
    Math.min(MAX_CELL_HEIGHT, Math.max(MIN_CELL_HEIGHT, fits)),
  );
  return {
    columns,
    cellHeight,
    scale: Math.min(
      cellHeight / CELL_HEIGHT,
      width / columns / 2 / CELL_WIDTH_NEEDED,
    ),
  };
}

/**
 * Every battle at once, for someone editing a saved card or picking a season,
 * where scanning beats stepping. The same two cards as a duel, small: the one
 * you called smiles, the other fades.
 */
export function H2HMatchupGrid({
  matchups,
  selections,
  mode,
  onSelect,
}: H2HMatchupGridProps) {
  const { columns, cellHeight, scale } = useBattleGrid(matchups.length);
  if (matchups.length === 0) {
    return (
      <Text className="text-foreground py-4 text-center text-[16px]">
        No team-mate battles this season.
      </Text>
    );
  }

  return (
    <View className="flex-row flex-wrap justify-center gap-x-5 gap-y-2">
      {matchups.map((matchup) => {
        const selected = selections[matchup._id];
        return (
          <RNView
            key={matchup._id}
            style={{
              flexDirection: 'row',
              gap: GAP,
              width: columns === 1 ? '100%' : '48%',
            }}
          >
            {[matchup.driver1, matchup.driver2].map((driver) => (
              <DriverCell
                driver={driver}
                height={cellHeight}
                scale={scale}
                interactive={mode === 'interactive'}
                key={driver._id}
                lost={selected !== undefined && selected !== driver._id}
                onPress={() => onSelect?.(matchup._id, driver._id)}
                team={matchup.team}
                won={selected === driver._id}
              />
            ))}
            <RNView
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              style={{
                alignItems: 'center',
                bottom: 0,
                justifyContent: 'center',
                left: 0,
                position: 'absolute',
                right: 0,
                top: 0,
              }}
            >
              <RNView
                style={{
                  alignItems: 'center',
                  backgroundColor: colors.accent,
                  borderColor: colors.ink,
                  borderRadius: 15,
                  borderWidth: 3,
                  height: 30,
                  justifyContent: 'center',
                  width: 30,
                }}
              >
                <Text
                  className="font-black text-ink"
                  maxFontSizeMultiplier={1}
                  style={{ fontSize: 12, lineHeight: 15 }}
                >
                  vs
                </Text>
              </RNView>
            </RNView>
          </RNView>
        );
      })}
    </View>
  );
}

function DriverCell({
  driver,
  height,
  scale,
  team,
  won,
  lost,
  interactive,
  onPress,
}: {
  driver: H2HDuelDriver;
  height: number;
  scale: number;
  team: string;
  won: boolean;
  lost: boolean;
  interactive: boolean;
  onPress: () => void;
}) {
  const { fill, ink } = getTeamFill(team);
  return (
    <RNPressable
      {...(lost ? FADES_AS_ONE : null)}
      accessibilityLabel={`${displayTeamName(team)}, ${driver.displayName ?? driver.code}`}
      accessibilityRole={interactive ? 'button' : 'text'}
      accessibilityState={{ selected: won }}
      disabled={!interactive}
      onPress={onPress}
      style={{ flex: 1, opacity: lost ? 0.4 : 1 }}
    >
      {({ pressed }) => (
        <Slab
          color={fill}
          depth={6}
          faceStyle={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: 8,
            justifyContent: 'center',
            paddingHorizontal: 8,
          }}
          pressed={pressed}
          radius={16}
          style={{ minHeight: height }}
        >
          <DriverHelmet
            code={driver.code}
            mood={won ? 'happy' : lost ? 'sad' : 'ok'}
            size={42 * scale}
            team={team}
          />
          <Text
            className="font-black"
            maxFontSizeMultiplier={1.1}
            numberOfLines={1}
            style={{
              color: ink,
              fontSize: 25 * scale,
              letterSpacing: -0.8,
              lineHeight: 29 * scale,
            }}
          >
            {driver.code}
          </Text>
          {driver.nationality ? (
            <NationalityFlag
              code={driver.nationality}
              width={Math.round(24 * scale)}
            />
          ) : null}
        </Slab>
      )}
    </RNPressable>
  );
}
