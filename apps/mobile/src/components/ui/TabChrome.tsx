import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ComponentProps, ReactNode } from 'react';
import Animated from 'react-native-reanimated';

import { TAB_CHROME_HEIGHT } from '../../lib/hideOnScroll';
import { paneWidths, READABLE_MAX_WIDTH } from '../../lib/layout';
import { useContentWidth, useLayoutClass } from '../../lib/useLayoutClass';
import { View } from '../../tw';
import { NightTitle } from './Night';
import { BrandMark } from './BrandMark';
import { OfflineBanner } from './OfflineBanner';

/** The status bar's height, left clear so the backdrop's lamps show in it. */
export function TabStatusBar() {
  const { top } = useSafeAreaInsets();
  return <View pointerEvents="none" style={{ height: top }} />;
}

type TabChromeProps = {
  /** Right-side action (e.g. Mark all read). Hides with the chrome. */
  action?: ReactNode;
  /** The screen is a `TwoPane` in an expanded window. */
  twoPane?: boolean;
} & ({ brand: true; title?: never } | { brand?: false; title: string });

/**
 * Compact identity bar for a tab root. Home uses the brand mark and wordmark;
 * the other tabs use the screen name — the tab bar already says which app
 * this is, and repeating Grand Prix Picks on Leaderboard stacked three labels
 * on the same fact.
 *
 * The title starts where the content under it does, so in a big window it
 * stands over the column and not at the edge of the glass.
 *
 * Always 44pt. Hide-on-scroll is the parent `CollapsingChrome` clipping this
 * via a transform, so the inner layout never squashes.
 */
export function TabChrome({
  brand,
  title,
  action,
  twoPane = false,
}: TabChromeProps) {
  const panes = paneWidths(useContentWidth());
  const wide = useLayoutClass() === 'expanded' && twoPane;
  return (
    <View
      accessibilityRole="header"
      className="flex-row items-center justify-between gap-3 overflow-hidden px-4"
      style={{
        alignSelf: 'center',
        height: TAB_CHROME_HEIGHT,
        maxWidth: wide ? panes.main + panes.side : READABLE_MAX_WIDTH,
        width: '100%',
      }}
    >
      {brand ? (
        <View
          accessibilityLabel="Grand Prix Picks"
          accessible
          className="min-w-0 flex-1 flex-row items-center gap-2"
        >
          <BrandMark blinks size={28} />
          <View className="min-w-0 shrink">
            <NightTitle numberOfLines={1} size={22}>
              Grand Prix Picks
            </NightTitle>
          </View>
        </View>
      ) : (
        <View className="min-w-0 flex-1">
          <NightTitle numberOfLines={1} size={26}>
            {title}
          </NightTitle>
        </View>
      )}
      {action ? <View className="shrink-0">{action}</View> : null}
    </View>
  );
}

/**
 * Tab-root shell: the chrome is a sibling of the scroll view so hiding it
 * reclaims the space. Overflow clips the bar as it slides into the status
 * area; the fixed status strip still keeps content below the notch.
 *
 * The bar, banner and list are one sheet, drawn one bar taller than the shell
 * and translated up by however much of the bar is hidden (`useHideOnScroll`).
 * The list's frame never changes, so hiding the bar is a pure transform: no
 * layout, no viewport re-measure, no offset clamp. The price is the bottom
 * `TAB_CHROME_HEIGHT` of the list sitting under the clip while the bar shows,
 * so lists in this shell pad their end by `CHROME_END_PADDING` on top of their
 * own.
 */
export function CollapsingChrome({
  children,
  sheetStyle,
  chrome,
}: {
  children: ReactNode;
  sheetStyle: ComponentProps<typeof Animated.View>['style'];
  chrome: ReactNode;
}) {
  return (
    <View className="flex-1" style={{ overflow: 'hidden' }}>
      <Animated.View
        style={[{ flex: 1, marginBottom: -TAB_CHROME_HEIGHT }, sheetStyle]}
      >
        {chrome}
        {/* Under the tab's own header: mounted above the navigator it drew
            over the status bar, since nothing gave it the safe-area inset. */}
        <OfflineBanner />
        {children}
      </Animated.View>
    </View>
  );
}

/** Extra end padding for a list inside `CollapsingChrome`. */
export const CHROME_END_PADDING = TAB_CHROME_HEIGHT;
