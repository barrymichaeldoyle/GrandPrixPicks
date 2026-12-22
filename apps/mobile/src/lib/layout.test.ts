import { describe, expect, it } from 'vitest';

import {
  layoutClassForWidth,
  tabBarHeight,
  tabBarPaddingBottom,
} from './layout';

describe('layoutClassForWidth', () => {
  it('keeps every phone compact, including the largest', () => {
    expect(layoutClassForWidth(375)).toBe('compact');
    expect(layoutClassForWidth(440)).toBe('compact');
  });

  it('gives one column to the Duo inner display upright and iPads in portrait', () => {
    expect(layoutClassForWidth(626)).toBe('medium');
    expect(layoutClassForWidth(744)).toBe('medium');
    expect(layoutClassForWidth(834)).toBe('medium');
  });

  it('gives two columns from 840 up', () => {
    expect(layoutClassForWidth(840)).toBe('expanded');
    expect(layoutClassForWidth(1032)).toBe('expanded');
    expect(layoutClassForWidth(1376)).toBe('expanded');
  });
});

describe('tabBarHeight', () => {
  it('is the 76pt the bar was fixed at on a Face ID iPhone', () => {
    expect(tabBarHeight(34, 'ios')).toBe(76);
  });

  it('does not keep the home indicator space on a phone without one', () => {
    expect(tabBarHeight(0, 'ios')).toBe(56);
  });

  it('follows a smaller inset, as on an iPad', () => {
    expect(tabBarHeight(20, 'ios')).toBe(62);
  });

  it('keeps the items clear of the Android navigation area', () => {
    for (const inset of [0, 24, 48]) {
      const items =
        tabBarHeight(inset, 'android') - tabBarPaddingBottom(inset, 'android');
      expect(items).toBe(50);
    }
  });
});
