import { describe, expect, it } from 'vitest';

import { SEASON_PICKS_ANNOUNCED_AT, seasonPicksAnnounced } from './seasonPicks';
import {
  NEXT_SEASON_OPENER,
  seasonPicksPhase,
  seasonPicksSentence,
  startLights,
} from './startLights';

const OPEN = Date.UTC(2027, 0, 1);
const LATER = Date.UTC(2027, 0, 9);

describe('the season picks announcement switch', () => {
  it('is off in the code: nothing announces itself on the day', () => {
    expect(SEASON_PICKS_ANNOUNCED_AT).toBeNull();
    expect(seasonPicksAnnounced(LATER)).toBe(false);
  });

  it('says "soon", not a passed date, while the switch is off', () => {
    const phase = seasonPicksPhase(LATER, 2027, null);
    expect(phase).toMatchObject({ phase: 'soon', opens: null });
    expect(seasonPicksSentence(phase, 2027)?.lead).toBe(
      'Season picks open soon',
    );
    const light = startLights(LATER, 2027, NEXT_SEASON_OPENER, null).find(
      (l) => l.key === 'picks',
    );
    expect(light).toMatchObject({ date: null, lit: false });
  });

  it('names the day before it, and opens from the time it is set to', () => {
    expect(seasonPicksPhase(OPEN - 1, 2027, null)?.opens).toBe('1 Jan');
    expect(seasonPicksPhase(OPEN - 1, 2027, LATER)?.opens).toBe('9 Jan');
    expect(seasonPicksPhase(LATER - 1, 2027, LATER)?.phase).toBe('soon');
    expect(seasonPicksPhase(LATER, 2027, LATER)?.phase).toBe('open');
  });
});
