import type { ComponentProps } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
// The raw Pressable, not the `tw` one: its look comes from `pressed`, and
// adding or removing an `active:` class after the first render remounts it.
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { colors } from '../../theme/tokens';
import { Text } from '../../tw';
import { Ionicons } from '../ui/Ionicons';
import { Slab } from './Slab';

export type NightButtonTone = 'yellow' | 'dark' | 'cream';
export type NightButtonSize = 'lg' | 'md' | 'sm';

const TONES = {
  yellow: {
    face: colors.accent,
    edge: colors.buttonAccentShadow,
    ink: colors.ink,
  },
  dark: { face: colors.panel, edge: colors.panelDeep, ink: colors.text },
  cream: { face: colors.text, edge: '#b9ad88', ink: colors.ink },
} as const;

const SIZES = {
  lg: { height: 68, radius: 20, depth: 8, text: 24, icon: 24, padding: 20 },
  md: { height: 56, radius: 18, depth: 7, text: 19, icon: 20, padding: 16 },
  sm: { height: 44, radius: 14, depth: 5, text: 15, icon: 16, padding: 12 },
} as const;

type IconName = ComponentProps<typeof Ionicons>['name'];

type NightButtonProps = {
  onPress: () => void;
  /** The one thing to do is yellow. Everything beside it is dark or cream. */
  tone?: NightButtonTone;
  size?: NightButtonSize;
  disabled?: boolean;
  /** Shows a spinner in place of the label and ignores presses. */
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
} & (
  | {
      label: string;
      icon?: IconName | null;
      iconPosition?: 'start' | 'end';
      accessibilityLabel?: string;
    }
  | {
      /** An icon on its own makes a square button, and needs a name. */
      label?: undefined;
      icon: IconName;
      iconPosition?: undefined;
      accessibilityLabel: string;
    }
);

/** The chunky button. It squashes when pressed. */
export function NightButton({
  label,
  onPress,
  tone = 'yellow',
  size = 'md',
  icon,
  iconPosition = 'end',
  disabled = false,
  busy = false,
  accessibilityLabel,
  style,
  testID,
}: NightButtonProps) {
  const reduceMotion = useReducedMotion();
  const metrics = SIZES[size];
  const paint = disabled
    ? { ...TONES.dark, ink: colors.textMuted }
    : TONES[tone];
  const glyph = icon ? (
    <Ionicons color={paint.ink} name={icon} size={metrics.icon} />
  ) : null;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: disabled || busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={style}
      testID={testID}
    >
      {({ pressed }) => (
        <Slab
          color={paint.face}
          depth={metrics.depth}
          edge={paint.edge}
          faceStyle={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: 8,
            justifyContent: 'center',
            paddingHorizontal: label ? metrics.padding : 0,
          }}
          pressed={pressed}
          radius={metrics.radius}
          style={[
            { minHeight: metrics.height },
            label ? null : { width: metrics.height },
            pressed && !reduceMotion ? { transform: [{ scale: 0.96 }] } : null,
          ]}
        >
          {busy ? (
            <ActivityIndicator color={paint.ink} />
          ) : (
            <>
              {iconPosition === 'start' ? glyph : null}
              {label ? (
                <View style={{ flexShrink: 1, paddingVertical: 4 }}>
                  <Text
                    className="text-center font-black"
                    style={{
                      color: paint.ink,
                      fontSize: metrics.text,
                      letterSpacing: -0.3,
                      lineHeight: Math.round(metrics.text * 1.15),
                    }}
                  >
                    {label}
                  </Text>
                </View>
              ) : null}
              {iconPosition === 'end' ? glyph : null}
            </>
          )}
        </Slab>
      )}
    </Pressable>
  );
}
