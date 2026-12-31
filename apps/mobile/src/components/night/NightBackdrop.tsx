import type { ReactNode } from 'react';
import { memo, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { colors } from '../../theme/tokens';

export type NightBackdropVariant = 'full' | 'quiet';

const BEAM = '#e6ff8a';
const HAZE = '#8a8247';
const LAMP = '#f3ffc4';

/**
 * Strengths. In `quiet` the brightest point still leaves muted text over
 * 4.5:1. `full` does not: use `text-foreground` or `text-soft` straight on it,
 * and keep muted text for panels.
 */
const LIGHT = {
  full: { beam: 0.3, haze: 0.5 },
  quiet: { beam: 0.13, haze: 0.22 },
} as const;

/** Shorter than this, a status bar has no room for a lamp. */
const MIN_LAMP_INSET = 20;

const CROWD_SIZE = 64;
const HEAD = 'M8 54C6 22 26 4 50 4s44 18 42 50v60H8Z';

function Crowd({ width, height }: { width: number; height: number }) {
  return [0, 1].map((row) => {
    const y = height - CROWD_SIZE * (1.05 - row * 0.55);
    const heads = Array.from(
      { length: Math.ceil(width / CROWD_SIZE) + 1 },
      (_, index) =>
        index * CROWD_SIZE - CROWD_SIZE / 2 + (row * CROWD_SIZE) / 2,
    );
    return heads.map((x) => (
      <G
        key={`${row}-${x}`}
        transform={`translate(${x} ${y}) scale(${CROWD_SIZE / 104})`}
      >
        <Path
          d={HEAD}
          fill={row === 1 ? '#29261a' : '#221f15'}
          stroke={colors.ink}
          strokeWidth={6}
        />
        <Rect fill="#16140d" height={26} rx={13} width={70} x={15} y={36} />
      </G>
    ));
  });
}

/**
 * The floodlit night behind a screen. Takes no touches and says nothing.
 *
 * The lamps hang in the status bar strip at the two edges, the one place no
 * screen puts text, and are left out where that strip is too short for them.
 * Android has none: its clock and battery sit in those two corners.
 * `full` is for the game: lamps, bright beams and the crowd. `quiet` is for
 * lists and settings: the same light, low enough to read over.
 */
const NightBackdrop = memo(function NightBackdrop({
  variant = 'full',
  lamps = true,
}: {
  variant?: NightBackdropVariant;
  /** Off where the screen does not start at the top of the glass. */
  lamps?: boolean;
}) {
  const window = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const [size, setSize] = useState<{ width: number; height: number }>();
  const { width, height } = size ?? window;
  const light = LIGHT[variant];
  const hung = lamps && Platform.OS !== 'android' && top >= MIN_LAMP_INSET;
  const lampScale = Math.min(1, (top - 6) / 40);
  const lampY = hung ? top - 20 * lampScale : 0;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent: { layout } }) => {
        setSize((current) =>
          current?.width === layout.width && current.height === layout.height
            ? current
            : { width: layout.width, height: layout.height },
        );
      }}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.page }]}
    >
      <Svg
        height="100%"
        preserveAspectRatio="none"
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
      >
        <Defs>
          <LinearGradient id="beam" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor={BEAM} stopOpacity={light.beam} />
            <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
          </LinearGradient>
          <RadialGradient cx="50%" cy="50%" id="haze" r="50%">
            <Stop offset="0" stopColor={HAZE} stopOpacity={light.haze} />
            <Stop offset="1" stopColor={HAZE} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={width / 2}
          cy={height * 0.46}
          fill="url(#haze)"
          rx={width * 0.72}
          ry={height * 0.42}
        />
        {[0.02, 0.98].map((side) => {
          const x = side * width;
          const middle = width / 2 + (x - width / 2) * 0.25;
          const spread = width > 700 ? 170 : 130;
          return (
            <G key={side}>
              <Path
                d={`M${x - 22} ${lampY}H${x + 22}L${middle + spread} ${height * 0.82}H${middle - spread}Z`}
                fill="url(#beam)"
              />
              {variant === 'full' ? (
                <Path
                  d={`M${x} ${lampY}V${height}`}
                  stroke={colors.ink}
                  strokeWidth={7}
                />
              ) : null}
              {hung ? (
                <G transform={`translate(${x} ${lampY}) scale(${lampScale})`}>
                  <Rect
                    fill={colors.ink}
                    height={36}
                    rx={8}
                    width={64}
                    x={-32}
                    y={-19}
                  />
                  {[0, 1, 2, 3, 4, 5].map((bulb) => (
                    <Circle
                      cx={-19 + (bulb % 3) * 19}
                      cy={-9 + Math.floor(bulb / 3) * 16}
                      fill={LAMP}
                      key={bulb}
                      r={6}
                    />
                  ))}
                </G>
              ) : null}
            </G>
          );
        })}
        {variant === 'full' ? <Crowd height={height} width={width} /> : null}
      </Svg>
    </View>
  );
});

/** A screen standing on the night. Nothing inside may paint `bg-page`. */
export function NightScreen({
  variant,
  lamps,
  children,
}: {
  variant?: NightBackdropVariant;
  lamps?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={{ backgroundColor: colors.page, flex: 1 }}>
      <NightBackdrop lamps={lamps} variant={variant} />
      {children}
    </View>
  );
}
