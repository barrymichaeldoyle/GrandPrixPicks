import { describe, expect, it } from 'vitest';

import { RUBIK, rubikFamily, rubikStyle } from './rubik';

describe('rubikFamily', () => {
  it('picks the nearest loaded face for every weight in use', () => {
    expect(rubikFamily(undefined)).toBe(RUBIK.regular);
    expect(rubikFamily('400')).toBe(RUBIK.regular);
    expect(rubikFamily(500)).toBe(RUBIK.medium);
    expect(rubikFamily('600')).toBe(RUBIK.bold);
    expect(rubikFamily('bold')).toBe(RUBIK.bold);
    expect(rubikFamily('800')).toBe(RUBIK.black);
    expect(rubikFamily(900)).toBe(RUBIK.black);
  });
});

describe('rubikStyle', () => {
  it('swaps the weight for a face', () => {
    expect(rubikStyle({ fontWeight: '700' }, false)).toEqual({
      fontFamily: RUBIK.bold,
      fontWeight: undefined,
      fontVariant: ['tabular-nums'],
    });
  });

  it('leaves another font alone', () => {
    expect(
      rubikStyle({ fontFamily: 'Ionicons', fontWeight: '700' }, false),
    ).toBe(null);
  });

  it('drops the weight beside an explicit Rubik face', () => {
    const style = rubikStyle(
      { fontFamily: RUBIK.black, fontWeight: '500' },
      false,
    );
    expect(style).toEqual({ fontWeight: undefined });
  });

  it('lets text inside text inherit, unless it sets a weight', () => {
    expect(rubikStyle({ color: 'red' }, true)).toBe(null);
    expect(rubikStyle({ fontWeight: '700' }, true)?.fontFamily).toBe(
      RUBIK.bold,
    );
  });
});
