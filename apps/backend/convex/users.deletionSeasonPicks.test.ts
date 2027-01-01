/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';

import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { insertPlayer, insertRoster } from './lib/testing/seasonPicksFixture';
import schema from './schema';

const modules = import.meta.glob('./**/*.{ts,tsx}');

/** The deletion summary as it stands when the season picks step is reached. */
const SUMMARY = {
  follows: 0,
  supportRequests: 0,
  userSeasonPasses: 0,
  pushSubscriptions: 0,
  processedPaddleWebhookEvents: 0,
  predictions: 0,
  h2hPredictions: 0,
  scores: 0,
  h2hScores: 0,
  seasonStandings: 0,
  h2hSeasonStandings: 0,
  leagueMemberships: 0,
  leaguesDeleted: 0,
  leaguesReassigned: 0,
  leagueAdminsPromoted: 0,
  users: 0,
};

async function setup() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const d = await insertRoster(ctx, 2027);
    const playerId = await insertPlayer(ctx, 'player');
    const rivalId = await insertPlayer(ctx, 'rival');
    const topFive = [d.NOR, d.PIA, d.VER, d.LEC, d.RUS];
    const duels = [{ team: 'McLaren', driverId: d.NOR, teammateId: d.PIA }];
    for (const userId of [playerId, rivalId]) {
      await ctx.db.insert('seasonPicks', {
        userId,
        season: 2027,
        topFive,
        teammatePicks: duels,
        submittedAt: 0,
        updatedAt: 0,
      });
      await ctx.db.insert('defaultPicks', {
        userId,
        season: 2027,
        topFive,
        duels,
        source: 'season_picks',
        createdAt: 0,
        updatedAt: 0,
      });
    }
    // A second season's default, to prove the step is not season-scoped.
    await ctx.db.insert('defaultPicks', {
      userId: playerId,
      season: 2028,
      topFive,
      duels: [],
      source: 'manual',
      createdAt: 0,
      updatedAt: 0,
    });
    return { playerId, rivalId };
  });
  return { t, ...ids };
}

async function rowsFor(
  t: Awaited<ReturnType<typeof setup>>['t'],
  userId: Id<'users'>,
): Promise<{ seasonPicks: number; defaultPicks: number }> {
  return await t.run(async (ctx) => ({
    seasonPicks: (
      await ctx.db
        .query('seasonPicks')
        .withIndex('by_user_season', (q) => q.eq('userId', userId))
        .collect()
    ).length,
    defaultPicks: (
      await ctx.db
        .query('defaultPicks')
        .withIndex('by_user_season', (q) => q.eq('userId', userId))
        .collect()
    ).length,
  }));
}

describe('account deletion: season picks and default picks', () => {
  it('deletes the player’s season picks, then their default picks, and counts both', async () => {
    const { t, playerId, rivalId } = await setup();

    const afterStandings = await t.mutation(
      internal.users.processUserDeletionBatch,
      {
        userId: playerId,
        clerkUserId: 'player',
        step: 'h2h_season_standings',
        summary: SUMMARY,
      },
    );
    expect(afterStandings.scheduledStep).toBe('season_picks');

    const afterSeasonPicks = await t.mutation(
      internal.users.processUserDeletionBatch,
      {
        userId: playerId,
        clerkUserId: 'player',
        step: 'season_picks',
        summary: afterStandings.summary,
      },
    );
    expect(afterSeasonPicks.scheduledStep).toBe('default_picks');
    expect(afterSeasonPicks.summary.seasonPicks).toBe(1);
    expect(await rowsFor(t, playerId)).toEqual({
      seasonPicks: 0,
      defaultPicks: 2,
    });

    const afterDefaults = await t.mutation(
      internal.users.processUserDeletionBatch,
      {
        userId: playerId,
        clerkUserId: 'player',
        step: 'default_picks',
        summary: afterSeasonPicks.summary,
      },
    );
    expect(afterDefaults.scheduledStep).toBe('user_accessories');
    expect(afterDefaults.summary.defaultPicks).toBe(2);
    expect(await rowsFor(t, playerId)).toEqual({
      seasonPicks: 0,
      defaultPicks: 0,
    });

    // Nobody else's rows go with them.
    expect(await rowsFor(t, rivalId)).toEqual({
      seasonPicks: 1,
      defaultPicks: 1,
    });
  });

  it('accepts a summary from a deletion that started before these steps existed', async () => {
    const { t, playerId } = await setup();
    const result = await t.mutation(internal.users.processUserDeletionBatch, {
      userId: playerId,
      clerkUserId: 'player',
      step: 'season_picks',
      summary: SUMMARY,
    });
    expect(result.summary.seasonPicks).toBe(1);
  });
});
