import { createContext, use } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  artScale,
  type LayoutClass,
  layoutClassForWidth,
  READABLE_MAX_WIDTH,
} from './layout';

/**
 * The window's width less its side insets. They are 0 on a phone and an iPad;
 * the iPhone Duo keeps a strip down one side for its clock and camera, which
 * `NightScreen` pads the screen clear of.
 */
export function useContentWidth(): number {
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  return width - left - right;
}

/**
 * The window's size class, live: it changes as a Stage Manager window is
 * resized, a Split View divider moves or an iPhone Duo is opened or closed.
 */
export function useLayoutClass(): LayoutClass {
  return layoutClassForWidth(useContentWidth());
}

/** Set by whatever lays out a column that is not the one readable column. */
export const ColumnWidth = createContext<number | null>(null);

/** The width of the column this is drawn in, before its own padding. */
export function useColumnWidth(): number {
  const column = use(ColumnWidth);
  const content = useContentWidth();
  return column ?? Math.min(content, READABLE_MAX_WIDTH);
}

/** `artScale` for the column this is drawn in. */
export function useArtScale(): number {
  return artScale(useColumnWidth());
}

/** Taller than it is wide, so two big cards go one above the other. */
export function useIsUpright(): boolean {
  const { height, width } = useWindowDimensions();
  return height > width;
}
