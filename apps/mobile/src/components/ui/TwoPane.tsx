import type { ReactNode } from 'react';

import { paneWidths } from '../../lib/layout';
import { ColumnWidth, useContentWidth } from '../../lib/useLayoutClass';
import { View } from '../../tw';

/**
 * Two columns for an expanded window: the screen's main column, then a
 * supporting one, at the widths `paneWidths` gives. Each pane brings its own
 * scroll view, so the shorter one stays put while the longer one scrolls, the
 * way the web dashboard's rails pin beside its centre column.
 *
 * The pair is centred. Render it only for the `expanded` size class; below
 * that the screen's one column is the layout.
 */
export function TwoPane({ main, side }: { main: ReactNode; side: ReactNode }) {
  const widths = paneWidths(useContentWidth());
  return (
    <View className="flex-1 flex-row justify-center">
      <View style={{ width: widths.main }}>
        <ColumnWidth.Provider value={widths.main}>{main}</ColumnWidth.Provider>
      </View>
      <View style={{ width: widths.side }}>
        <ColumnWidth.Provider value={widths.side}>{side}</ColumnWidth.Provider>
      </View>
    </View>
  );
}
