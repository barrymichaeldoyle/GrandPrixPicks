import { describe, expect, it } from 'vitest';

import { pickScoreBandClass } from './pickScoreBand';

describe('pickScoreBandClass', () => {
  it('maps scoring bands to the web sector colours', () => {
    expect(pickScoreBandClass(5)).toBe('text-result-exact');
    expect(pickScoreBandClass(3)).toBe('text-result-near');
    expect(pickScoreBandClass(1)).toBe('text-result-top5');
    expect(pickScoreBandClass(0)).toBe('text-muted');
  });

  it('treats an unknown score as a miss', () => {
    expect(pickScoreBandClass(2)).toBe('text-muted');
  });

  it('uses muted text for unscored picks', () => {
    expect(pickScoreBandClass(undefined)).toBe('text-muted');
  });
});
