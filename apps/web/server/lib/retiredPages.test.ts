import { describe, expect, it } from 'vitest';

import { retiredPageRedirect } from './retiredPages';

function at(path: string) {
  return retiredPageRedirect(new URL(`https://grandprixpicks.com${path}`));
}

describe('retiredPageRedirect', () => {
  it('sends a 2026 write-up to its venue on the 2027 calendar', () => {
    expect(at('/f1-2026-madrid-grand-prix-predictions')).toBe(
      '/races/spain-2027',
    );
    expect(at('/f1-2026-sao-paulo-grand-prix-predictions/')).toBe(
      '/races/brazil-2027',
    );
  });

  it('keeps the query string', () => {
    expect(at('/f1-2026-qatar-grand-prix-predictions?utm_source=x')).toBe(
      '/races/qatar-2027?utm_source=x',
    );
  });

  it('folds the retired guides and the index', () => {
    expect(at('/guides')).toBe('/guides/f1-points-system-explained');
    expect(at('/guides/f1-2027-haas-second-seat')).toBe(
      '/f1-2027-driver-line-up',
    );
    expect(at('/guides/f1-race-weekend-format')).toBe('/how-to-play');
  });

  it('leaves live pages alone', () => {
    expect(at('/guides/f1-points-system-explained')).toBeNull();
    expect(at('/races/qatar-2027')).toBeNull();
    expect(at('/')).toBeNull();
  });
});
