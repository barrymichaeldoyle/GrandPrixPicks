import {
  seasonPicksLockAt,
  seasonPicksOpenAt,
} from '@grandprixpicks/shared/seasonPicks';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { seasonPicksBoardVisible } from '@/lib/seasonPicksFlag';
import { Route } from './leaderboard';

describe('/leaderboard search and season picks', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const validate = Route.options.validateSearch as (
    search: Record<string, unknown>,
  ) => { time?: string };

  it('ignores a link to the season picks board before the announcement', () => {
    vi.useFakeTimers();
    vi.setSystemTime(seasonPicksOpenAt(2027)! - 1);
    expect(validate({ time: 'season_picks' }).time).toBeUndefined();
  });

  it('offers no board until the lock, as picks are private', () => {
    expect(seasonPicksBoardVisible(true, seasonPicksOpenAt(2027)!)).toBe(false);
    expect(seasonPicksBoardVisible(true, seasonPicksLockAt(2027)!)).toBe(true);
  });

  it('keeps the boards it always had', () => {
    expect(validate({ time: 'season' }).time).toBe('season');
    expect(validate({ time: 'weekend' }).time).toBe('weekend');
  });
});
