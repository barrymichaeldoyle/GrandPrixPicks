import { outline } from '@grandprixpicks/shared/tokens';
import { memo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';

import { getTeamFill } from '../../lib/teamColors';
import { colors } from '../../theme/tokens';
import { Text } from '../../tw';

export type CodePlateSize = 'sm' | 'md' | 'lg';

const SIZES = {
  sm: { height: 27, minWidth: 46, radius: 8, text: 14, padding: 5 },
  md: { height: 35, minWidth: 58, radius: 10, text: 18, padding: 7 },
  lg: { height: 44, minWidth: 74, radius: 12, text: 23, padding: 9 },
} as const;

/** A driver's code on their team's colour. */
export const CodePlate = memo(function CodePlate({
  code,
  team,
  size = 'md',
  number,
  highlighted = false,
  style,
}: {
  code: string;
  team?: string | null;
  size?: CodePlateSize;
  /** The car number, before the code. */
  number?: number | null;
  /** Yellow outline: this one is yours. */
  highlighted?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { fill, ink } = getTeamFill(team);
  const metrics = SIZES[size];
  const text = {
    color: ink,
    fontSize: metrics.text,
    letterSpacing: -0.4,
    lineHeight: Math.round(metrics.text * 1.2),
  };
  return (
    <View
      style={[
        {
          alignItems: 'center',
          backgroundColor: fill,
          borderColor: highlighted ? colors.accent : colors.ink,
          borderRadius: metrics.radius,
          borderWidth: outline.thin,
          flexDirection: 'row',
          gap: 4,
          justifyContent: 'center',
          minHeight: metrics.height,
          minWidth: metrics.minWidth,
          paddingHorizontal: metrics.padding,
        },
        style,
      ]}
    >
      {number == null ? null : (
        <Text
          className="font-bold"
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
          style={text}
        >
          {number}
        </Text>
      )}
      <Text
        className="font-black"
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}
        style={text}
      >
        {code}
      </Text>
    </View>
  );
});
