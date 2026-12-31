import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { colors } from '../../theme/tokens';
import { Text, View } from '../../tw';

/**
 * Floodlight across a strip of a screen, such as a header block. Kept low
 * enough to put any text on. A whole screen uses `NightBackdrop` instead.
 */
export function NightField() {
  return (
    <View
      accessible={false}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      <Svg
        height="100%"
        preserveAspectRatio="none"
        viewBox="0 0 400 140"
        width="100%"
      >
        <Defs>
          <LinearGradient id="beam" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#e6ff8a" stopOpacity={0.12} />
            <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
          </LinearGradient>
          <RadialGradient cx="50%" cy="50%" id="haze" r="60%">
            <Stop offset="0" stopColor="#8a8247" stopOpacity={0.24} />
            <Stop offset="1" stopColor="#8a8247" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect fill={colors.page} height="140" width="400" />
        <Rect fill="url(#haze)" height="140" width="400" />
        <Path d="M0 0H44L210 140H60Z" fill="url(#beam)" />
        <Path d="M400 0H356L190 140H340Z" fill="url(#beam)" />
      </Svg>
    </View>
  );
}

/** A title: yellow, heavy, standing on an ink drop. */
export function NightTitle({
  children,
  compact = false,
  size = compact ? 26 : 36,
  numberOfLines,
}: {
  children: ReactNode;
  compact?: boolean;
  /** Overrides the two standard sizes, for a hero. */
  size?: number;
  numberOfLines?: number;
}) {
  const drop = Math.max(2, Math.round(size * 0.08));
  return (
    <Text
      accessibilityRole="header"
      className="font-black text-accent"
      numberOfLines={numberOfLines}
      style={{
        fontSize: size,
        letterSpacing: -size * 0.03,
        lineHeight: Math.round(size * 1.08),
        // Room for the drop, which is clipped to the text's own box.
        paddingBottom: drop,
        paddingRight: 2,
        textShadowColor: colors.ink,
        textShadowOffset: { width: 0, height: drop },
        // Not 0: Android drops a shadow with no radius.
        textShadowRadius: 0.01,
      }}
    >
      {children}
    </Text>
  );
}
