import { useIsFocused } from '@react-navigation/native';
import { getCircuitLap } from '@grandprixpicks/shared/circuitLaps';
import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
// Manual memo on purpose: mobile has no React Compiler.
// oxlint-disable-next-line no-restricted-imports
import { useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useArtScale } from '../../lib/useLayoutClass';
import { colors } from '../../theme/tokens';

/** In the lap's own units: the lap is about 1000 wide. */
const PAD_X = 60;
const PAD_TOP = 110;
const PAD_BOTTOM = 60;
const ROAD = '#403c2a';
const LAP_MS = 26_000;
/** On a phone. */
const RIDER = 54;

/** The lap as points with the share of the lap done at each. */
function lapPoints(d: string) {
  const points = d
    .split(/[MLZ]/)
    .filter(Boolean)
    .map((pair) => pair.trim().split(/[ ,]+/).map(Number));
  const first = points[0];
  if (first) {
    points.push(first);
  }
  const at = [0];
  for (let index = 1; index < points.length; index += 1) {
    const [x = 0, y = 0] = points[index]!;
    const [px = 0, py = 0] = points[index - 1]!;
    at.push(at[index - 1]! + Math.hypot(x - px, y - py));
  }
  const total = at[at.length - 1] || 1;
  return {
    at: at.map((distance) => distance / total),
    x: points.map((point) => point[0] ?? 0),
    y: points.map((point) => point[1] ?? 0),
  };
}

/**
 * The next circuit, big, with a helmet lapping it the way the race runs. The
 * lap stops under reduced motion and while Home is not on screen. Null for a
 * circuit with no map (`circuitLaps.ts`).
 */
export function HomeCircuit({
  raceSlug,
  rider,
  maxHeight,
}: {
  raceSlug: string;
  /** The viewer's helmet, at the size it is given. */
  rider?: (size: number) => ReactElement;
  maxHeight: number;
}) {
  const lap = getCircuitLap(getCircuitForRace(raceSlug)?.slug);
  const [width, setWidth] = useState(0);
  const riderSize = Math.round(RIDER * useArtScale());
  const points = useMemo(() => (lap ? lapPoints(lap.d) : null), [lap]);
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion || !focused) {
      cancelAnimation(progress);
      return;
    }
    const from = progress.get();
    // The rest of this lap, then whole ones.
    progress.set(
      withTiming(
        1,
        { duration: (1 - from) * LAP_MS, easing: Easing.linear },
        (finished) => {
          if (finished) {
            progress.set(0);
            progress.set(
              withRepeat(
                withTiming(1, { duration: LAP_MS, easing: Easing.linear }),
                -1,
              ),
            );
          }
        },
      ),
    );
    return () => cancelAnimation(progress);
  }, [focused, progress, reduceMotion]);

  const boxWidth = (lap?.width ?? 1000) + PAD_X * 2;
  const boxHeight = (lap?.height ?? 600) + PAD_TOP + PAD_BOTTOM;
  const scale = Math.min(width / boxWidth, maxHeight / boxHeight);

  const style = useAnimatedStyle(() => {
    if (!points) {
      return {};
    }
    const now = progress.value;
    let index = 1;
    while (index < points.at.length - 1 && points.at[index]! < now) {
      index += 1;
    }
    const start = points.at[index - 1]!;
    const part = (now - start) / (points.at[index]! - start || 1);
    const x =
      points.x[index - 1]! + (points.x[index]! - points.x[index - 1]!) * part;
    const y =
      points.y[index - 1]! + (points.y[index]! - points.y[index - 1]!) * part;
    return {
      transform: [
        { translateX: (x + PAD_X) * scale - riderSize / 2 },
        { translateY: (y + PAD_TOP) * scale - riderSize * 0.72 },
      ],
    };
  });

  if (!lap) {
    return null;
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      pointerEvents="none"
      style={{ alignItems: 'center', width: '100%' }}
    >
      {width === 0 ? (
        <View style={{ height: 240 }} />
      ) : (
        <View style={{ height: boxHeight * scale, width: boxWidth * scale }}>
          <Svg
            height="100%"
            viewBox={`${-PAD_X} ${-PAD_TOP} ${boxWidth} ${boxHeight}`}
            width="100%"
          >
            {[
              { stroke: colors.accent, width: 108, opacity: 0.12 },
              { stroke: colors.ink, width: 76, opacity: 1 },
              { stroke: colors.accent, width: 56, opacity: 1 },
              { stroke: ROAD, width: 36, opacity: 1 },
            ].map((line) => (
              <Path
                d={lap.d}
                fill="none"
                key={line.width}
                stroke={line.stroke}
                strokeLinejoin="round"
                strokeOpacity={line.opacity}
                strokeWidth={line.width}
              />
            ))}
            <Path
              d={lap.d}
              fill="none"
              stroke={colors.text}
              strokeDasharray="16 20"
              strokeOpacity={0.5}
              strokeWidth={4}
            />
          </Svg>
          {rider ? (
            <Animated.View
              style={[{ left: 0, position: 'absolute', top: 0 }, style]}
            >
              {rider(riderSize)}
            </Animated.View>
          ) : null}
        </View>
      )}
    </View>
  );
}
