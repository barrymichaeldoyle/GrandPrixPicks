import Svg, { G, Rect } from 'react-native-svg';

import { colors } from '../../theme/tokens';

/**
 * The three-bar brand mark, in the same geometry as apps/web/public/favicon.svg,
 * as yellow bars with an ink outline.
 *
 * It exists so there is one mark on mobile rather than a copy pasted into
 * whichever screen needed it. Colours come from tokens.
 */
export function BrandMark({ size = 56 }: { size?: number }) {
  return (
    <Svg height={size} viewBox="0 3 32 26" width={(size * 32) / 26}>
      {/* Skewed about the centre, matching the favicon's transform. */}
      <G
        fill={colors.accent}
        stroke={colors.ink}
        strokeLinejoin="round"
        strokeWidth={2}
        transform="translate(16 16) skewX(-12) translate(-16 -16)"
      >
        <Rect height={12} width={7} x={3.5} y={13} />
        <Rect height={18} width={7} x={12.5} y={7} />
        <Rect height={9} width={7} x={21.5} y={16} />
      </G>
    </Svg>
  );
}
