/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';

import { api } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

describe('myWeekendPickCodes', () => {
  it("names the viewer's picks by code, in slot order, per session", async () => {
    const t = convexTest(schema, modules);
    const raceId = await t.run(async (ctx) => {
      const userId = await ctx.db.insert('users', {
        clerkUserId: 'viewer',
        createdAt: 0,
        updatedAt: 0,
      });
      const raceId = await ctx.db.insert('races', {
        season: 2026,
        round: 1,
        name: 'Round 1',
        slug: 'round-1',
        raceStartAt: 2000,
        predictionLockAt: 1000,
        status: 'upcoming',
        createdAt: 0,
        updatedAt: 0,
      });
      const picks = [];
      for (const code of ['NOR', 'PIA', 'ANT']) {
        picks.push(
          await ctx.db.insert('drivers', {
            code,
            displayName: code,
            createdAt: 0,
            updatedAt: 0,
          }),
        );
      }
      await ctx.db.insert('predictions', {
        userId,
        raceId,
        sessionType: 'quali',
        picks,
        submittedAt: 0,
        updatedAt: 0,
      });
      return raceId;
    });

    expect(
      await t
        .withIdentity({ subject: 'viewer' })
        .query(api.predictions.myWeekendPickCodes, { raceId }),
    ).toEqual({
      quali: ['NOR', 'PIA', 'ANT'],
      sprint_quali: null,
      sprint: null,
      race: null,
    });
    // A guest has no picks to mark.
    expect(
      await t.query(api.predictions.myWeekendPickCodes, { raceId }),
    ).toBeNull();
  });
});
