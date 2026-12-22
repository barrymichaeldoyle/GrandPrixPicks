import { describe, expect, it } from 'vitest';

import {
  SEASON_PICKS_ANNOUNCED_AT,
  seasonPicksAnnounced,
  seasonPicksLockAt,
  seasonPicksOpenAt,
} from './seasonPicks';
import {
  NEXT_SEASON_OPENER,
  seasonPicksPhase,
  seasonPicksSentence,
  startLights,
} from './startLights';

const OPEN = seasonPicksOpenAt(2027)!;
const LATER = Date.UTC(2027, 0, 9);

describe('the season picks announcement switch', () => {
  it('is on for 2027 from the moment picks can be saved', () => {
    expect(SEASON_PICKS_ANNOUNCED_AT).toBe(OPEN);
    expect(seasonPicksAnnounced(OPEN - 1)).toBe(false);
    expect(seasonPicksAnnounced(OPEN)).toBe(true);
    expect(seasonPicksPhase(OPEN, 2027)?.phase).toBe('open');
    expect(seasonPicksPhase(seasonPicksLockAt(2027)!, 2027)).toBeNull();
  });

  it('announces nothing while it is null', () => {
    expect(seasonPicksAnnounced(LATER, null)).toBe(false);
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
    expect(seasonPicksPhase(OPEN - 1, 2027, null)?.opens).toBe('22 Dec');
    expect(seasonPicksPhase(OPEN - 1, 2027, LATER)?.opens).toBe('9 Jan');
    expect(seasonPicksPhase(LATER - 1, 2027, LATER)?.phase).toBe('soon');
    expect(seasonPicksPhase(LATER, 2027, LATER)?.phase).toBe('open');
  });
});
