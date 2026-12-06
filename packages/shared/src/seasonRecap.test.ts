import { describe, expect, it } from 'vitest';

import { seasonRecapPath } from './seasonRecap';

describe('seasonRecapPath', () => {
  it('names the season when given one', () => {
    expect(seasonRecapPath('max_33', 2026)).toBe(
      '/p/max_33/season?season=2026',
    );
  });

  it('leaves the season to the page without one', () => {
    expect(seasonRecapPath('max_33')).toBe('/p/max_33/season');
  });

  it('encodes the username', () => {
    expect(seasonRecapPath('a b/c')).toBe('/p/a%20b%2Fc/season');
  });
});
