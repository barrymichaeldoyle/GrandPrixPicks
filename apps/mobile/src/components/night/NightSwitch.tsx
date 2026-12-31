import { useEffect } from 'react';
// The raw Pressable: this one never carries an `active:` class.
import { Pressable } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '../../theme/tokens';
import { Ionicons } from '../ui/Ionicons';

const WIDTH = 66;
const HEIGHT = 38;
const BORDER = 4;
const THUMB = HEIGHT - BORDER * 2 - 4;
const TRAVEL = WIDTH - BORDER * 2 - 4 - THUMB;

/**
 * On or off. On is a yellow track with an ink thumb and a tick; off is a dark
 * track with a grey thumb at the other end, so the two never look like one
 * control that is merely disabled.
 */
export function NightSwitch({
  value,
  onValueChange,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  disabled?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const shift = useSharedValue(value ? TRAVEL : 0);
  useEffect(() => {
    const to = value ? TRAVEL : 0;
    shift.set(reduceMotion ? to : withTiming(to, { duration: 140 }));
  }, [value, reduceMotion, shift]);
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: shift.value }],
  }));

  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={() => onValueChange(!value)}
      style={{
        backgroundColor: value ? colors.accent : colors.panelDeep,
        borderColor: colors.ink,
        borderRadius: HEIGHT / 2,
        borderWidth: BORDER,
        height: HEIGHT,
        padding: 2,
        width: WIDTH,
      }}
    >
      <Animated.View
        style={[
          {
            alignItems: 'center',
            backgroundColor: value ? colors.ink : colors.textMuted,
            borderRadius: THUMB / 2,
            height: THUMB,
            justifyContent: 'center',
            width: THUMB,
          },
          thumb,
        ]}
      >
        {value ? (
          <Ionicons color={colors.accent} name="checkmark-sharp" size={18} />
        ) : null}
      </Animated.View>
    </Pressable>
  );
}
