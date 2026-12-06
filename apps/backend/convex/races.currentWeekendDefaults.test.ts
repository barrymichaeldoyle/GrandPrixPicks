/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from './_generated/api';
import {
  insertMatchups,
  insertPlayer,
  insertRace,
  insertRoster,
} from './lib/testing/seasonPicksFixture';
import schema from './schema';
import { pairingsForRound } from '@grandprixpicks/shared/teams';

const modules = import.meta.glob('./**/*.{ts,tsx}');

// After 2027 testing starts, when 2027 weekends open (`weekendPicksOpenAt`).
const AFTER_TESTING = Date.UTC(2027, 1, 25, 12);

const HOUR = 60 * 60 * 1000;

/**
 * `races.getCurrentWeekend` reports `hasTop5` / `hasH2H` as "the player picked
 * this session". A session filled at its lock from the player's default picks
 * (`defaultPicks.ts`, `source: 'default'`) is not that.
 */
describe('getCurrentWeekend: default-applied picks are not the player picking', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports a default-applied session as not picked and an own pick as picked', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(AFTER_TESTING);
    const t = convexTest(schema, modules);
    const now = Date.now();
    await t.run(async (ctx) => {
      const d = await insertRoster(ctx, 2027);
      const matchups = await insertMatchups(
        ctx,
        2027,
        d,
        pairingsForRound(1, 2027),
      );
      const playerId = await insertPlayer(ctx, 'player');
      const raceId = await insertRace(ctx, {
        season: 2027,
        round: 1,
        slug: 'australia-2027',
        status: 'upcoming',
        // Qualifying has locked; the race is still open.
        qualiLockAt: now - HOUR,
        predictionLockAt: now + 24 * HOUR,
      });
      const topFive = [d.NOR, d.PIA, d.VER, d.LEC, d.RUS];
      await ctx.db.insert('predictions', {
        userId: playerId,
        raceId,
        sessionType: 'quali',
        picks: topFive,
        source: 'default',
        submittedAt: now - HOUR,
        updatedAt: now - HOUR,
      });
      await ctx.db.insert('h2hPredictions', {
        userId: playerId,
        raceId,
        sessionType: 'quali',
        matchupId: matchups['McLaren:1'],
        predictedWinnerId: d.NOR,
        source: 'default',
        submittedAt: now - HOUR,
        updatedAt: now - HOUR,
      });
      await ctx.db.insert('predictions', {
        userId: playerId,
        raceId,
        sessionType: 'race',
        picks: topFive,
        submittedAt: now - 2 * HOUR,
        updatedAt: now - 2 * HOUR,
      });
      await ctx.db.insert('h2hPredictions', {
        userId: playerId,
        raceId,
        sessionType: 'race',
        matchupId: matchups['McLaren:1'],
        predictedWinnerId: d.PIA,
        submittedAt: now - 2 * HOUR,
        updatedAt: now - 2 * HOUR,
      });
    });

    const weekend = await t
      .withIdentity({ subject: 'player' })
      .query(api.races.getCurrentWeekend, {});
    const bySession = Object.fromEntries(
      (weekend?.sessions ?? []).map((session) => [
        session.sessionType,
        { hasTop5: session.hasTop5, hasH2H: session.hasH2H },
      ]),
    );
    expect(bySession).toEqual({
      quali: { hasTop5: false, hasH2H: false },
      race: { hasTop5: true, hasH2H: true },
    });
  });
});
