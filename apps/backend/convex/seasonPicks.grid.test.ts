/// <reference types="vite/client" />
import { SEASON_PICKS_ANNOUNCED_AT } from '@grandprixpicks/shared/seasonPicks';
import { pairingsForRound } from '@grandprixpicks/shared/teams';
import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import { insertPlayer, insertRoster } from './lib/testing/seasonPicksFixture';
import schema from './schema';

const modules = import.meta.glob('./**/*.{ts,tsx}');

describe('seasonPicks.getSeasonPicksGrid', () => {
  it('returns the declared round-1 grid with each driver in their declared team', async () => {
    const t = convexTest(schema, modules);
    const d = await t.run(async (ctx) => {
      const ids = await insertRoster(ctx, 2027);
      // A stale current team must not leak into next season's grid.
      await ctx.db.patch(ids.HAM, { team: 'Mercedes' });
      return ids;
    });

    const grid = await t.query(api.seasonPicks.getSeasonPicksGrid, {
      season: 2027,
      scope: 'season_picks',
    });

    const declared = pairingsForRound(1, 2027);
    expect(grid.teams.map((team) => team.team)).toEqual(
      declared.map((pairing) => pairing.team),
    );
    expect(grid.drivers).toHaveLength(declared.length * 2);
    expect(grid.drivers.find((driver) => driver._id === d.HAM)?.team).toBe(
      'Ferrari',
    );
  });

  it('drops a team whose drivers are not on the roster', async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await insertRoster(ctx, 2027);
      const cadillac = await ctx.db
        .query('drivers')
        .withIndex('by_code', (q) => q.eq('code', 'BOT'))
        .unique();
      await ctx.db.delete(cadillac!._id);
    });
    const grid = await t.query(api.seasonPicks.getSeasonPicksGrid, {
      season: 2027,
      scope: 'default_picks',
    });
    expect(grid.teams.some((team) => team.team === 'Cadillac')).toBe(false);
  });
});

describe('home.getDashboardPageData: season picks', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function seasonPicksAt(now: number) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await insertRoster(ctx, 2027);
      await insertPlayer(ctx, 'player');
    });
    const data = await t
      .withIdentity({ subject: 'player' })
      .query(api.home.getDashboardPageData, {});
    return data?.seasonPicks;
  }

  it('reads no season picks before they are announced', async () => {
    expect(await seasonPicksAt(SEASON_PICKS_ANNOUNCED_AT - 1)).toBeNull();
  });

  it('shows the card by itself from the announcement on', async () => {
    expect(await seasonPicksAt(SEASON_PICKS_ANNOUNCED_AT)).not.toBeNull();
  });
});
