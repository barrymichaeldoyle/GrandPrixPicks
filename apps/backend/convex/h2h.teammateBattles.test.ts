/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { expect, it } from 'vitest';

import { api } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

it('marks the records final only once every round is finished', async () => {
  const t = convexTest(schema, modules);
  const { lastRaceId } = await t.run(async (ctx) => {
    const driverIds = [];
    for (const code of ['AAA', 'BBB']) {
      driverIds.push(
        await ctx.db.insert('drivers', {
          code,
          displayName: code,
          team: 'McLaren',
          createdAt: 0,
          updatedAt: 0,
        }),
      );
    }
    await ctx.db.insert('h2hMatchups', {
      season: 2026,
      team: 'McLaren',
      driver1Id: driverIds[0],
      driver2Id: driverIds[1],
      fromRound: 1,
      createdAt: 0,
      updatedAt: 0,
    });
    function race(
      round: number,
      status: 'finished' | 'upcoming' | 'cancelled',
    ) {
      return ctx.db.insert('races', {
        season: 2026,
        round,
        name: `Race ${round}`,
        slug: `race-${round}`,
        status,
        raceStartAt: round,
        predictionLockAt: round,
        createdAt: 0,
        updatedAt: 0,
      });
    }
    await race(1, 'finished');
    // A cancelled round never runs, so it cannot hold the season open.
    await race(2, 'cancelled');
    const lastRaceId = await race(3, 'upcoming');
    return { lastRaceId };
  });

  const before = await t.query(api.h2h.getTeammateBattles, { season: 2026 });
  expect(before.seasonComplete).toBe(false);

  await t.run((ctx) =>
    ctx.db.patch('races', lastRaceId, { status: 'finished' }),
  );
  const after = await t.query(api.h2h.getTeammateBattles, { season: 2026 });
  expect(after.seasonComplete).toBe(true);
});
