import { outline } from '@grandprixpicks/shared/tokens';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, View } from 'react-native';

import { colors } from '../../theme/tokens';

/**
 * The chunky shape behind buttons, podium blocks and paint swatches: an ink
 * outline, a round corner and a darker inner bottom edge.
 *
 * The edge is the outer view showing under a shorter face, not a shadow: a
 * hard inset shadow does not draw on Android.
 */
export function Slab({
  color,
  edge,
  depth = 8,
  radius = 16,
  borderWidth = outline.base,
  borderColor = colors.ink,
  pressed = false,
  children,
  style,
  faceStyle,
}: {
  color: string;
  /** The inner bottom edge. Left out, it is the face colour, darkened. */
  edge?: string;
  /** Height of the inner bottom edge. */
  depth?: number;
  radius?: number;
  borderWidth?: number;
  borderColor?: string;
  /** Pushed in: the edge leaves the bottom and shows at the top. */
  pressed?: boolean;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Layout of the children. */
  faceStyle?: StyleProp<ViewStyle>;
}) {
  const inner = Math.max(0, radius - borderWidth);
  const top = pressed ? Math.round(depth * 0.6) : 0;
  return (
    <View
      style={[
        {
          backgroundColor: edge ?? color,
          borderColor,
          borderRadius: radius,
          borderWidth,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {edge ? null : (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.shade]}
        />
      )}
      <View
        style={[
          styles.face,
          {
            backgroundColor: color,
            borderBottomLeftRadius: pressed ? 0 : inner,
            borderBottomRightRadius: pressed ? 0 : inner,
            borderTopLeftRadius: pressed ? inner : 0,
            borderTopRightRadius: pressed ? inner : 0,
            // Pressed or not, the two add up to `depth`, so nothing moves.
            marginBottom: pressed ? 0 : depth,
            marginTop: top,
            paddingBottom: pressed ? depth - top : 0,
          },
          faceStyle,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { flexGrow: 1 },
  shade: { backgroundColor: 'rgba(0, 0, 0, 0.2)' },
});
