import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../../theme/tokens';

/**
 * Wraps the content of a `pageSheet` or `formSheet` Modal. iOS draws those as
 * cards below the status bar. Android draws them full screen, edge to edge,
 * so the header lands under the status bar unless something insets it.
 *
 * The insets are the app's own: the Modal covers the same window. Measuring
 * them again inside the Modal ran while it was still sliding in, and sometimes
 * settled on 0.
 */
export function SheetSafeArea({ children }: { children: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  if (Platform.OS !== 'android') {
    return children;
  }
  return (
    <View
      style={{
        backgroundColor: colors.page,
        flex: 1,
        paddingBottom: bottom,
        paddingTop: top,
      }}
    >
      {children}
    </View>
  );
}
