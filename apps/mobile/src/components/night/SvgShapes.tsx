import type { Shape } from '@grandprixpicks/shared/gridArt';
import { memo } from 'react';
import type { DimensionValue, StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text } from 'react-native-svg';

import { useTypography } from '../../theme/typography';

/** The eye group closed to a slit, about the middle of the visor. */
const SHUT = 'translate(0 45.9) scale(1 0.1)';
/** Spelled out: react-native-svg keeps the last transform if it is removed. */
const OPEN = 'translate(0 0) scale(1 1)';

/** One shape, for a drawing that puts several pictures in one `Svg`. */
export function ShapeNode({
  shape,
  shut,
  fontFamily,
}: {
  shape: Shape;
  shut: boolean;
  fontFamily?: string;
}) {
  const { tag, children, text, role, ...props } = shape;
  switch (tag) {
    case 'path':
      return <Path {...props} />;
    case 'circle':
      return <Circle {...props} />;
    case 'rect':
      return <Rect {...props} />;
    case 'text':
      return (
        <Text
          {...props}
          fontFamily={fontFamily}
          fontSize={24}
          fontWeight={fontFamily ? undefined : '900'}
          textAnchor="middle"
        >
          {text}
        </Text>
      );
    case 'g':
      return (
        <G
          {...props}
          {...(role === 'eyes' ? { transform: shut ? SHUT : OPEN } : null)}
        >
          {children?.map((child, index) => (
            <ShapeNode
              fontFamily={fontFamily}
              key={index}
              shape={child}
              shut={shut}
            />
          ))}
        </G>
      );
    default:
      return null;
  }
}

type SvgShapesProps = {
  shapes: readonly Shape[];
  viewBox: string;
  /** Points, or a percentage of the parent. The height follows the drawing. */
  width: DimensionValue;
  /** Draws the eyes closed, for a blink. */
  shut?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Draws a `gridArt` picture. Always decoration: hidden from VoiceOver and
 * TalkBack and never touchable, so the name or code goes beside it as text.
 */
export const SvgShapes = memo(function SvgShapes({
  shapes,
  viewBox,
  width,
  shut = false,
  style,
}: SvgShapesProps) {
  const { headlineFontFamily } = useTypography();
  const [, , boxWidth = 1, boxHeight = 1] = viewBox.split(' ').map(Number);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[{ width, aspectRatio: boxWidth / boxHeight }, style]}
    >
      <Svg height="100%" viewBox={viewBox} width="100%">
        {shapes.map((shape, index) => (
          <ShapeNode
            fontFamily={headlineFontFamily}
            key={index}
            shape={shape}
            shut={shut}
          />
        ))}
      </Svg>
    </View>
  );
});
