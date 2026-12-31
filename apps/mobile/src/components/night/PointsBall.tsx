import { memo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';

import { colors } from '../../theme/tokens';
import { Text } from '../../tw';

export type PointsBallSize = 'sm' | 'md' | 'lg';

const SIZES = {
  sm: { box: 28, border: 3, text: 15 },
  md: { box: 36, border: 3, text: 20 },
  lg: { box: 48, border: 4, text: 27 },
} as const;

/** The scoring band's colour. The number is what carries the meaning. */
function pointsColor(points: number): string {
  if (points >= 5) {
    return colors.resultExact;
  }
  if (points >= 3) {
    return colors.resultNear;
  }
  return points >= 1 ? colors.resultTop5 : colors.resultMiss;
}

/** The points one Top 5 pick scored: 5, 3, 1 or 0. */
export const PointsBall = memo(function PointsBall({
  points,
  size = 'md',
  style,
}: {
  points: number;
  size?: PointsBallSize;
  style?: StyleProp<ViewStyle>;
}) {
  const { box, border, text } = SIZES[size];
  return (
    <View
      style={[
        {
          alignItems: 'center',
          backgroundColor: pointsColor(points),
          borderColor: colors.ink,
          borderRadius: box / 2,
          borderWidth: border,
          height: box,
          justifyContent: 'center',
          width: box,
        },
        style,
      ]}
    >
      <Text
        className="font-black"
        maxFontSizeMultiplier={1.1}
        style={{ color: colors.ink, fontSize: text, lineHeight: text * 1.15 }}
      >
        {points}
      </Text>
    </View>
  );
});
