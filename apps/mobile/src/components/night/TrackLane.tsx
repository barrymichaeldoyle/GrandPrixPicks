import type { HelmetMood } from '@grandprixpicks/shared/gridArt';
import { memo } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { useArtScale } from '../../lib/useLayoutClass';
import { colors } from '../../theme/tokens';
import { Text } from '../../tw';
import { PlayerCar } from './Car';
import type { NightPlayer } from './Helmet';

/** On a phone. */
const CAR_WIDTH = 78;

/**
 * How far along its lane a car stands, from 0 to 1. `from` is the points at
 * the left end: 0 for one weekend, a little under last place for a season, so
 * the cars spread out instead of bunching at the right.
 */
export function trackProgress(
  points: number,
  leaderPoints: number,
  from = 0,
): number {
  const range = leaderPoints - from;
  if (range <= 0) {
    return leaderPoints > 0 ? 1 : 0;
  }
  return Math.min(1, Math.max(0, (points - from) / range));
}

/**
 * One player's lane in the standings: rank, name, their car placed by points,
 * and the points. Lanes sit in a panel (`nightTrack` in `classes.ts`). The
 * viewer's own lane is solid yellow, whatever colour their car is.
 */
export const TrackLane = memo(function TrackLane({
  player,
  name,
  rank,
  points,
  progress,
  isViewer = false,
  last = false,
  selected = false,
  mood,
  onPress,
  accessibilityLabel,
}: {
  player: NightPlayer;
  name: string;
  rank: number | null;
  points: number;
  /** From `trackProgress`. */
  progress: number;
  isViewer?: boolean;
  /** The last lane has no line under it. */
  last?: boolean;
  /** Its profile is open beside the board. */
  selected?: boolean;
  mood?: HelmetMood;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const scale = Math.min(1.3, useArtScale());
  const carWidth = Math.round(CAR_WIDTH * scale);
  const ink = isViewer ? colors.ink : colors.text;
  const at = Math.min(1, Math.max(0, progress));

  const road = (
    <>
      <Text
        className="text-center font-black"
        maxFontSizeMultiplier={1.1}
        numberOfLines={1}
        style={{
          color: ink,
          fontSize: (rank !== null && rank > 99 ? 18 : 25) * scale,
          paddingLeft: 6,
          width: 48 * scale,
        }}
      >
        {rank ?? '–'}
      </Text>
      <View style={{ flex: 1, height: 60 * scale, minWidth: 0 }}>
        <Text
          className="font-bold"
          maxFontSizeMultiplier={1.15}
          numberOfLines={1}
          style={{
            color: ink,
            fontSize: 14 * scale,
            lineHeight: 18 * scale,
            marginTop: 4,
          }}
        >
          {name}
        </Text>
        {/* Placed by percentage, less its own width at the far end, so the
            lane never needs measuring. */}
        <PlayerCar
          mood={mood}
          player={player}
          size={carWidth}
          style={{
            bottom: 1,
            left: `${at * 100}%`,
            marginLeft: -carWidth * at,
            position: 'absolute',
          }}
        />
      </View>
      {/* Wide enough for four digits, so every lane is the same length and a
          three-digit score cannot push its car past the leader. */}
      <Text
        className="text-right font-black"
        maxFontSizeMultiplier={1.1}
        numberOfLines={1}
        style={{
          color: ink,
          fontSize: 25 * scale,
          minWidth: 84 * scale,
          paddingLeft: 6,
          paddingRight: 13,
        }}
      >
        {points}
      </Text>
      {isViewer || last ? null : (
        <View
          pointerEvents="none"
          style={{
            bottom: 0,
            height: 3,
            left: 0,
            position: 'absolute',
            right: 0,
          }}
        >
          <Svg height={3} width="100%">
            <Line
              stroke={colors.edge}
              strokeDasharray="7 5"
              strokeWidth={3}
              x1="0"
              x2="100%"
              y1={1.5}
              y2={1.5}
            />
          </Svg>
        </View>
      )}
    </>
  );

  const style = {
    alignItems: 'center',
    backgroundColor: isViewer
      ? colors.accent
      : selected
        ? colors.surfaceHover
        : colors.rowHover,
    borderBottomWidth: isViewer && !last ? 4 : 0,
    borderColor: colors.ink,
    flexDirection: 'row',
    minHeight: 63 * scale,
  } as const;

  return onPress ? (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ selected: isViewer || selected }}
      onPress={onPress}
      style={({ pressed }) => [style, pressed ? { opacity: 0.8 } : null]}
    >
      {road}
    </Pressable>
  ) : (
    <View
      accessibilityLabel={accessibilityLabel}
      accessible={accessibilityLabel !== undefined}
      style={style}
    >
      {road}
    </View>
  );
});
