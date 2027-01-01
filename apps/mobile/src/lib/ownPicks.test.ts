import {
  DEFAULT_PICKS_USED_LINE,
  TEAMMATES_FILLED_LINE,
} from '@grandprixpicks/shared/ownPicks';
import { describe, expect, it } from 'vitest';

import { defaultPicksSessionLine } from './ownPicks';

describe('defaultPicksSessionLine', () => {
  const locked = { editable: false, hasResult: false, hasCard: true };

  it('says the defaults were used on a locked, unscored session', () => {
    expect(
      defaultPicksSessionLine({
        ...locked,
        defaultApplied: { top5: true, h2h: true },
      }),
    ).toBe(DEFAULT_PICKS_USED_LINE);
  });

  it('never says the Top 5 was replaced when only team-mates were filled', () => {
    expect(
      defaultPicksSessionLine({
        ...locked,
        defaultApplied: { top5: false, h2h: true },
      }),
    ).toBe(TEAMMATES_FILLED_LINE);
  });

  it('says nothing for picks the player made', () => {
    expect(
      defaultPicksSessionLine({
        ...locked,
        defaultApplied: { top5: false, h2h: false },
      }),
    ).toBeNull();
  });

  it('says nothing while open, once scored, or with no card', () => {
    const used = { top5: true, h2h: true };
    expect(
      defaultPicksSessionLine({
        ...locked,
        editable: true,
        defaultApplied: used,
      }),
    ).toBeNull();
    expect(
      defaultPicksSessionLine({
        ...locked,
        hasResult: true,
        defaultApplied: used,
      }),
    ).toBeNull();
    expect(
      defaultPicksSessionLine({
        ...locked,
        hasCard: false,
        defaultApplied: used,
      }),
    ).toBeNull();
  });
});
