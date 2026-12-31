import { describe, expect, it } from 'vitest';

import { PAINT_BLACK, playerStripe } from './gridArt';
import { defaultPaint, PAINT_IDS, playerPaintIds } from './playerPaint';

describe('player paint', () => {
  it('starts everyone on a settled pair of different colours', () => {
    for (let index = 0; index < 500; index += 1) {
      const paint = defaultPaint(`player-${index}`);
      expect(paint).toEqual(defaultPaint(`player-${index}`));
      expect(PAINT_IDS).toContain(paint.helmet);
      expect(PAINT_IDS).toContain(paint.car);
      expect(paint.helmet).not.toBe(paint.car);
    }
  });

  it('uses the player’s choice and ignores a colour that does not exist', () => {
    const start = defaultPaint('kate');
    expect(
      playerPaintIds('kate', { helmetColor: 'pink', carColor: 'nope' }),
    ).toEqual({ helmet: 'pink', car: start.car });
  });

  it('keeps the helmet stripe visible', () => {
    expect(playerStripe('#a05cff', '#fff6dc')).toBe('#a05cff');
    expect(playerStripe('#fff6dc', '#fff6dc')).not.toBe('#fff6dc');
    expect(playerStripe(PAINT_BLACK, PAINT_BLACK)).toBe('#fff6dc');
  });
});
