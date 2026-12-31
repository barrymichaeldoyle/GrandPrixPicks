import { outline, readingColors } from '@grandprixpicks/shared/tokens';
import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { colors } from '../../theme/tokens';

const { kerb, kerbRed } = readingColors.dark;

/** Enough blocks for the widest window; the view clips the rest. */
const MAX_WIDTH = 3000;

function blocks(size: number): string {
  let path = '';
  for (let x = 0; x < MAX_WIDTH; x += size * 2) {
    path += `M${x} 0h${size}v40h-${size}z`;
  }
  return path;
}

const PATHS = { edge: blocks(46), strip: blocks(22) };

/**
 * Red and cream kerb. `edge` runs wall to wall, where the game stops and the
 * reading starts. `strip` is the thin round-ended divider inside the game.
 */
export const Kerb = memo(function Kerb({
  variant = 'edge',
}: {
  variant?: 'edge' | 'strip';
}) {
  const edge = variant === 'edge';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{
        borderBottomWidth: edge ? outline.base : outline.thin,
        borderColor: colors.ink,
        borderLeftWidth: edge ? 0 : outline.thin,
        borderRadius: edge ? 0 : 6,
        borderRightWidth: edge ? 0 : outline.thin,
        borderTopWidth: edge ? outline.base : outline.thin,
        height: edge ? 20 : 15,
        overflow: 'hidden',
      }}
    >
      <Svg height={40} width={MAX_WIDTH}>
        <Rect fill={kerb} height={40} width={MAX_WIDTH} />
        <Path d={PATHS[variant]} fill={kerbRed} />
      </Svg>
    </View>
  );
});
