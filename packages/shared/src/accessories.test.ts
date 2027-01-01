import { describe, expect, it } from 'vitest';

import { ACCESSORY_IDS, accessoryShelf, findAccessory } from './accessories';
import { ACCESSORY_ART } from './accessoryArt';
import { helmetShapes } from './gridArt';

describe('accessories', () => {
  it('has a drawing for each', () => {
    expect(Object.keys(ACCESSORY_ART).sort()).toEqual(
      [...ACCESSORY_IDS].sort(),
    );
  });

  it('draws a bare helmet for none, and for one this build does not know', () => {
    const bare = helmetShapes({ fill: '#fff' });
    expect(findAccessory('crown_gold_2031')).toBeNull();
    for (const accessory of [undefined, null, 'crown_gold_2031']) {
      expect(helmetShapes({ fill: '#fff', accessory })).toEqual(bare);
    }
  });

  it('shows what is earned first, and hides what can no longer be earned', () => {
    expect(
      accessoryShelf(['laurel', 'plate_2026']).map(({ id, earned }) => [
        id,
        earned,
      ]),
    ).toEqual([
      ['plate_2026', true],
      ['laurel', true],
      ['party_hat', false],
      ['propeller_cap', false],
      ['halo', false],
    ]);
  });
});
