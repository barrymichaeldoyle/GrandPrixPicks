import { Ionicons } from './Ionicons';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarHeight } from '../../lib/layout';
import { colors } from '../../theme/tokens';
import { AnimatedView, Text, View } from '../../tw';

type ToastVariant = 'success' | 'error' | 'info';

export type ToastState = {
  message: string;
  variant: ToastVariant;
  /** Bump this every time you want to re-show, even with the same message. */
  nonce: number;
} | null;

type ToastProps = {
  state: ToastState;
  /** Auto-dismiss after this many ms. Default 2200ms. */
  durationMs?: number;
  /** Called after the toast animates out so the parent can clear `state`. */
  onDismiss?: () => void;
  /**
   * Sit above the tab bar. The root toast does: resting on the safe area
   * alone put every "Saved" message on top of the tab icons. A toast inside
   * an editor's own window has no bar under it.
   */
  aboveTabBar?: boolean;
};

const VARIANT_ICONS: Record<
  ToastVariant,
  { fg: string; icon: React.ComponentProps<typeof Ionicons>['name'] }
> = {
  success: { fg: colors.success, icon: 'checkmark-circle' },
  error: { fg: colors.error, icon: 'alert-circle' },
  info: { fg: colors.accent, icon: 'information-circle' },
};

/**
 * Slide-up toast anchored to the bottom of the screen. Controlled via the
 * `state` prop — set to an object to show, set to `null` to clear immediately.
 * Auto-dismisses after `durationMs` (calls `onDismiss` once the slide-out
 * animation finishes).
 *
 * Render once near the root of a screen so multiple sources can drive it.
 */
export function Toast({
  state,
  durationMs = 2200,
  onDismiss,
  aboveTabBar = false,
}: ToastProps) {
  const insets = useSafeAreaInsets();
  const translate = useSharedValue(120);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!state) {
      return;
    }
    // Reanimated shared values are mutable by design; the React rule cannot
    // distinguish them from ordinary values returned by hooks.
    // oxlint-disable-next-line react/immutability
    translate.value = withSpring(0, { damping: 18, stiffness: 220 });
    // oxlint-disable-next-line react/immutability
    opacity.value = withTiming(1, { duration: 180 });
    const timeout = setTimeout(() => {
      translate.value = withTiming(120, { duration: 220 });
      opacity.value = withTiming(0, { duration: 200 }, (finished) => {
        // Hop off the worklet thread before calling React state setters.
        if (finished && onDismiss) {
          runOnJS(onDismiss)();
        }
      });
    }, durationMs);
    return () => clearTimeout(timeout);
  }, [durationMs, onDismiss, opacity, state, translate]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translate.value }],
  }));

  if (!state) {
    return null;
  }
  const variant = VARIANT_ICONS[state.variant];

  return (
    <View
      className="absolute bottom-0 items-center"
      // Nothing here is tappable, so a tap goes to whatever is underneath.
      pointerEvents="none"
      style={{
        left: insets.left + 16,
        right: insets.right + 16,
        paddingBottom:
          (aboveTabBar
            ? tabBarHeight(insets.bottom, Platform.OS)
            : insets.bottom) + 12,
      }}
    >
      <AnimatedView
        className={`w-full max-w-[520px] flex-row items-center gap-2.5 rounded-lg border-4 border-ink bg-panel px-3.5 py-3`}
        style={containerStyle}
      >
        <Ionicons color={variant.fg} name={variant.icon} size={22} />
        <Text
          className="text-foreground flex-1 text-[16px] leading-[21px] font-bold"
          numberOfLines={2}
        >
          {state.message}
        </Text>
      </AnimatedView>
    </View>
  );
}
