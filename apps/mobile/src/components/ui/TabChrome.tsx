import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ComponentProps, ReactNode } from 'react';
import Animated from 'react-native-reanimated';

import { TAB_CHROME_HEIGHT } from '../../lib/hideOnScroll';
import { useTypography } from '../../theme/typography';
import { Text, View } from '../../tw';
import { BroadcastField } from './Broadcast';
import { BrandMark } from './BrandMark';
import { OfflineBanner } from './OfflineBanner';

// Clip the same artwork into two slices so the system icons stay on blue
// while the title slides out of view. Only the lower 44 points scroll.
export function TabStatusBar() {
  const { top } = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={{ height: top, overflow: 'hidden' }}>
      <View style={{ height: top + TAB_CHROME_HEIGHT }}>
        <BroadcastField />
      </View>
    </View>
  );
}

type TabChromeProps = {
  /** Right-side action (e.g. Mark all read). Hides with the chrome. */
  action?: ReactNode;
} & ({ brand: true; title?: never } | { brand?: false; title: string });

/**
 * Compact identity bar for a tab root. Home uses the brand mark and wordmark;
 * the other tabs use the screen name — the tab bar already says which app
 * this is, and repeating Grand Prix Picks on Leaderboard stacked three labels
 * on the same fact.
 *
 * Always 44pt. Hide-on-scroll is the parent `CollapsingChrome` clipping this
 * via a transform, so the inner layout never squashes.
 */
export function TabChrome({ brand, title, action }: TabChromeProps) {
  const { top } = useSafeAreaInsets();
  const { broadcastFontFamily } = useTypography();

  return (
    <View
      accessibilityRole="header"
      className="flex-row items-center justify-between gap-3 overflow-hidden bg-broadcast-blue px-4"
      style={{ height: TAB_CHROME_HEIGHT }}
    >
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: top + TAB_CHROME_HEIGHT,
        }}
      >
        <BroadcastField />
      </View>
      {brand ? (
        <View
          accessibilityLabel="Grand Prix Picks"
          accessible
          className="min-w-0 flex-1 flex-row items-center gap-1.5"
        >
          <BrandMark size={20} />
          <Text
            className="text-[17px] text-white uppercase"
            numberOfLines={1}
            style={{ fontFamily: broadcastFontFamily }}
          >
            Grand Prix Picks
          </Text>
        </View>
      ) : (
        <Text
          className="text-foreground min-w-0 flex-1 text-[17px] uppercase"
          numberOfLines={1}
          style={{ fontFamily: broadcastFontFamily }}
        >
          {title}
        </Text>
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
    <View className="flex-1 bg-page" style={{ overflow: 'hidden' }}>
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
