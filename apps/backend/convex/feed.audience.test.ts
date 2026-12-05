/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { insertFeedEvent } from './lib/feedSort';
import schema from './schema';

const modules = import.meta.glob('./**/*.{ts,tsx}');

/** Season board, best first: P1 to P14, with the viewer at P7. */
const BOARD = Array.from({ length: 14 }, (_, index) => {
  const rank = index + 1;
  return [rank === 7 ? 'viewer' : `p${rank}`, (15 - rank) * 100] as const;
});

/**
 * Fourteen ranked players. Everyone but `dormant` has an event in the feed; the
 * viewer follows whoever `follows` names.
 */
async function seedFeed({
  follows = [],
  dormant = [],
  blocked = [],
}: {
  follows?: string[];
  dormant?: string[];
  blocked?: string[];
} = {}) {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const now = Date.now();
    const users: Record<string, Id<'users'>> = {};
    const raceId = await ctx.db.insert('races', {
      name: 'Brazilian Grand Prix',
      slug: 'brazil-2026',
      season: 2026,
      round: 20,
      status: 'upcoming',
      raceStartAt: now + 86_400_000,
      predictionLockAt: now + 80_000_000,
      createdAt: now,
      updatedAt: now,
    });
    for (const [name, points] of BOARD) {
      const userId = await ctx.db.insert('users', {
        clerkUserId: name,
        username: name,
        displayName: name,
        createdAt: now,
        updatedAt: now,
      });
      users[name] = userId;
      await ctx.db.insert('seasonStandings', {
        userId,
        season: 2026,
        totalPoints: points,
        raceCount: 1,
        username: name,
        displayName: name,
        updatedAt: now,
      });
      if (!dormant.includes(name)) {
        await insertFeedEvent(ctx, {
          type: 'streak_milestone',
          userId,
          username: name,
          raceId,
          streakCount: 3,
          createdAt: now,
        });
        await insertFeedEvent(ctx, {
          type: 'results_amended',
          userId,
          username: name,
          raceId,
          createdAt: now,
        });
      }
    }
    for (const name of follows) {
      await ctx.db.insert('follows', {
        followerId: users.viewer!,
        followeeId: users[name]!,
        createdAt: now,
      });
    }
    for (const name of blocked) {
      await ctx.db.insert('userBlocks', {
        blockerId: users.viewer!,
        blockedId: users[name]!,
        createdAt: now,
      });
    }
  });
  return t;
}

async function authorsInFeed(t: Awaited<ReturnType<typeof seedFeed>>) {
  const feed = await t
    .withIdentity({ subject: 'viewer' })
    .query(api.feed.getPersonalizedFeed, {});
  return [...new Set(feed?.events.map((event) => event.username))].sort();
}

function players(...ranks: number[]) {
  return [...ranks.map((rank) => `p${rank}`), 'viewer'].sort();
}

describe('who the personalized feed is about', () => {
  it('shows the ten players nearest a viewer who follows nobody', async () => {
    const t = await seedFeed();

    expect(await authorsInFeed(t)).toEqual(
      players(2, 3, 4, 5, 6, 8, 9, 10, 11, 12),
    );
  });

  it('lets each follow take the place of a nearby player', async () => {
    const t = await seedFeed({ follows: ['p1', 'p14'] });

    // Two follows, so eight places left: four either side of the viewer.
    expect(await authorsInFeed(t)).toEqual(
      players(1, 3, 4, 5, 6, 8, 9, 10, 11, 14),
    );
  });

  it('adds nobody once the viewer follows ten people', async () => {
    const followed = [1, 2, 3, 4, 5, 10, 11, 12, 13, 14];
    const t = await seedFeed({ follows: followed.map((rank) => `p${rank}`) });

    expect(await authorsInFeed(t)).toEqual(players(...followed));
  });

  it('passes over a neighbour who is not playing, and a blocked one', async () => {
    const t = await seedFeed({ dormant: ['p6'], blocked: ['p8'] });

    expect(await authorsInFeed(t)).toEqual(
      players(1, 2, 3, 4, 5, 9, 10, 11, 12, 13),
    );
  });
});
