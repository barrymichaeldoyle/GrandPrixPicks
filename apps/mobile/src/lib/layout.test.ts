import { describe, expect, it } from 'vitest';

import {
  artScale,
  editorColumnWidth,
  layoutClassForWidth,
  paneWidths,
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

describe('paneWidths', () => {
  it('gives the side column a phone and the main one the rest', () => {
    // The Duo opened flat, less the strip its clock and camera take.
    expect(paneWidths(867)).toEqual({ main: 507, side: 360 });
    expect(paneWidths(1032)).toEqual({ main: 640, side: 392 });
  });

  it('stops growing, so a 13-inch iPad on its side gets margins', () => {
    expect(paneWidths(1376)).toEqual({ main: 760, side: 460 });
  });

  it('never runs wider than the window', () => {
    for (const width of [840, 867, 1032, 1210, 1376]) {
      const { main, side } = paneWidths(width);
      expect(main + side).toBeLessThanOrEqual(width);
    }
  });
});

describe('editorColumnWidth', () => {
  it('is the whole window on a phone', () => {
    expect(editorColumnWidth(402)).toBe(402);
    expect(editorColumnWidth(440)).toBe(440);
  });

  it('goes wider than a column of rows on an iPad, and then stops', () => {
    expect(editorColumnWidth(669)).toBe(640);
    expect(editorColumnWidth(744)).toBe(680);
    expect(editorColumnWidth(1376)).toBe(760);
  });
});

describe('artScale', () => {
  it('leaves every phone alone', () => {
    for (const width of [320, 375, 402, 440]) {
      expect(artScale(width)).toBe(1);
    }
  });

  it('grows with the column up to a limit', () => {
    expect(artScale(640)).toBeCloseTo(1.42);
    expect(artScale(760)).toBe(1.6);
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
