import { describe, expect, it } from 'vitest';

import { Route } from './leaderboard';

describe('/leaderboard search while season picks are unannounced', () => {
  const validate = Route.options.validateSearch as (
    search: Record<string, unknown>,
  ) => { time?: string };

  it('ignores a link to the season picks board', () => {
    expect(validate({ time: 'season_picks' }).time).toBeUndefined();
  });

  it('keeps the boards it always had', () => {
    expect(validate({ time: 'season' }).time).toBe('season');
    expect(validate({ time: 'weekend' }).time).toBe('weekend');
  });
});
