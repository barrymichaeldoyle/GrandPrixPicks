import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../../theme/tokens';

/**
 * Wraps the content of a `pageSheet` or `formSheet` Modal. iOS draws those as
 * cards below the status bar. Android draws them full screen, edge to edge,
 * so the header lands under the status bar unless something insets it. A
 * Modal sits outside the app's SafeAreaProvider, so it needs its own.
 */
export function SheetSafeArea({ children }: { children: ReactNode }) {
  if (Platform.OS !== 'android') {
    return children;
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView
        edges={['top', 'bottom']}
        style={{ flex: 1, backgroundColor: colors.page }}
      >
        {children}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
