import { useState } from 'react';
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';
import {
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

import {
  nextHideOffset,
  SHOW_AT_TOP_Y,
  snapHideOffset,
} from '../lib/hideOnScroll';

const SNAP_MS = 160;

/**
 * Hide-on-scroll for the tab chrome. The bar tracks the finger, snaps when
 * the gesture ends, and always returns when the list is back at the top.
 *
 * Pair with `CollapsingChrome` + the returned `scrollProps` on the screen's
 * list. The chrome is a sibling of the list, not inside it: collapsing it
 * must reclaim the space, not leave a gap and not scroll away with the hero.
 *
 * `sheetStyle` is a transform, never a layout property. The first version set
 * a negative `marginTop` on the bar, which resized the list on every scroll
 * frame while the bar moved: each resize re-laid out the list, re-measured its
 * viewport and clamped its offset, so content moved twice as far as the
 * finger and the rows stuttered. Sliding the whole sheet (bar + list, drawn
 * one bar taller than the screen) costs nothing on the UI thread and the list
 * never learns the bar moved.
 *
 * The tracking runs on the UI thread too. It used to be a JS `onScroll`, so
 * the bar followed the finger only as fast as the JS thread was free, and that
 * thread is busiest exactly when a feed page or a board is arriving. The
 * scroll offset is read through the list's ref (`useScrollOffset`), which is
 * why `scrollProps` carries a `ref`; only the rare events (the finger lifting,
 * a size change) still go through JS.
 */
export function useHideOnScroll() {
  // Any scrollable: the screens use a FlatList, a ScrollView and web's.
  // oxlint-disable-next-line typescript/no-explicit-any
  const listRef = useAnimatedRef<any>();
  // The list is not always there: Home holds it back until its first paint,
  // and the two-column layout never attaches one. Reanimated warns about a
  // ref with nothing on it, so it only hears about this one once it has.
  const [attached, setAttached] = useState(false);
  const [attachList] = useState(() => (node: unknown) => {
    listRef(node);
    if (node) {
      setAttached(true);
    }
  });
  const scrollY = useScrollOffset(attached ? listRef : null);
  /** How much of the bar is hidden on screen, mid-animation included. */
  const hiddenPx = useSharedValue(0);
  /** Where the bar is headed: what the next delta is applied to. */
  const target = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const viewportHeight = useSharedValue(0);

  useAnimatedReaction(
    () => scrollY.value,
    (rawY, previousRawY) => {
      const y = Math.max(0, rawY);
      const dy = y - Math.max(0, previousRawY ?? 0);
      const measured = contentHeight.value > 0 && viewportHeight.value > 0;
      const next = nextHideOffset({
        y,
        dy,
        current: target.value,
        maxY: measured
          ? Math.max(0, contentHeight.value - viewportHeight.value)
          : undefined,
      });
      if (y <= SHOW_AT_TOP_Y) {
        // Back at the top: ease the bar in once, not once per frame.
        if (target.value !== next) {
          hiddenPx.value = withTiming(next, { duration: SNAP_MS });
        }
      } else {
        hiddenPx.value = next;
      }
      target.value = next;
    },
  );

  function settle(to?: number) {
    scheduleOnUI(() => {
      'worklet';
      const next = to ?? snapHideOffset(target.value);
      target.value = next;
      hiddenPx.value = withTiming(next, { duration: SNAP_MS });
    });
  }

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -hiddenPx.value }],
  }));

  return {
    sheetStyle,
    scrollProps: {
      ref: attachList,
      onContentSizeChange: (_width: number, height: number) => {
        contentHeight.value = height;
      },
      onLayout: (event: LayoutChangeEvent) => {
        viewportHeight.value = event.nativeEvent.layout.height;
      },
      onMomentumScrollEnd: () => settle(),
      onScrollEndDrag: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        // Momentum will keep scrolling; snap once it actually stops, or the
        // snap fights the scroll that is still coming.
        if (Math.abs(event.nativeEvent.velocity?.y ?? 0) < 0.2) {
          settle();
        }
      },
      onScrollToTop: () => settle(0),
      scrollEventThrottle: 16 as const,
    },
  };
}
