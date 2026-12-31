import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { colors } from '../../theme/tokens';
import { useTypography } from '../../theme/typography';
import { Text, View } from '../../tw';

const stripes = Array.from(
  { length: 65 },
  (_, i) => `M${i * 8} 0l-64 140`,
).join('');

/** The artwork is independent of the title height and never intercepts touches. */
export function NightField() {
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessible={false}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 140"
        preserveAspectRatio="none"
      >
        <Rect width="400" height="140" fill={colors.panel} />
        <Path d="M260 0H400V140H196Z" fill={colors.panelDeep} />
        <Path d="M260 0H288L224 140H196Z" fill={colors.glow} />
        <Path d={stripes} stroke="white" strokeOpacity={0.05} />
      </Svg>
    </View>
  );
}

export function NightTitle({
  children,
  compact = false,
}: {
  children: ReactNode;
  compact?: boolean;
}) {
  const { headlineFontFamily } = useTypography();
  return (
    <Text
      accessibilityRole="header"
      className="text-white uppercase"
      style={{
        fontFamily: headlineFontFamily,
        fontWeight: headlineFontFamily ? undefined : '900',
        fontSize: compact ? 21 : 29,
        lineHeight: compact ? 25 : 33,
        letterSpacing: -0.65,
        paddingRight: 4,
      }}
    >
      {children}
    </Text>
  );
}
