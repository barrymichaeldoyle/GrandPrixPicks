/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';

import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';
import { loadCombinedStanding, loadSeasonRecap } from './seasonRecap';

const modules = import.meta.glob('./**/*.ts');

type Ctx = Parameters<Parameters<ReturnType<typeof convexTest>['run']>[0]>[0];

async function addUser(ctx: Ctx, username: string) {
  return await ctx.db.insert('users', {
    clerkUserId: username,
    username,
    displayName: username,
    createdAt: 0,
    updatedAt: 0,
  });
}

async function addRace(
  ctx: Ctx,
  round: number,
  status: 'upcoming' | 'finished' | 'cancelled',
) {
  return await ctx.db.insert('races', {
    season: 2026,
    round,
    name: `Race ${round}`,
    slug: `race-${round}-2026`,
    raceStartAt: round * 1000,
    predictionLockAt: round * 1000,
    status,
    createdAt: 0,
    updatedAt: 0,
  });
}

async function addDriver(ctx: Ctx, code: string, team: string) {
  return await ctx.db.insert('drivers', {
    code,
    displayName: code,
    team,
    createdAt: 0,
    updatedAt: 0,
  });
}

type Pick = {
  driverId: Id<'drivers'>;
  predictedPosition: number;
  actualPosition?: number;
  points: number;
};

async function addScore(
  ctx: Ctx,
  userId: Id<'users'>,
  raceId: Id<'races'>,
  sessionType: 'quali' | 'race' | 'sprint' | 'sprint_quali',
  breakdown: Pick[],
) {
  await ctx.db.insert('scores', {
    userId,
    raceId,
    sessionType,
    points: breakdown.reduce((sum, pick) => sum + pick.points, 0),
    breakdown,
    createdAt: 0,
    updatedAt: 0,
  });
}

describe('seasonRecap.getSeasonRecap', () => {
  it('returns null for an unknown username', async () => {
    const t = convexTest(schema, modules);
    expect(
      await t.query(api.seasonRecap.getSeasonRecap, { username: 'nobody' }),
    ).toBeNull();
  });

  it('sums a season from published scores and ranks the player', async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const me = await addUser(ctx, 'me');
      const rival = await addUser(ctx, 'rival');
      const ver = await addDriver(ctx, 'VER', 'Red Bull Racing');
      const nor = await addDriver(ctx, 'NOR', 'McLaren');
      const r1 = await addRace(ctx, 1, 'finished');
      const r2 = await addRace(ctx, 2, 'finished');
      await addRace(ctx, 3, 'cancelled');
      await addRace(ctx, 4, 'upcoming');

      // Round 1: VER called as the winner, NOR one place off.
      await addScore(ctx, me, r1, 'race', [
        { driverId: ver, predictedPosition: 1, actualPosition: 1, points: 5 },
        { driverId: nor, predictedPosition: 2, actualPosition: 3, points: 3 },
      ]);
      // Round 2: VER in the top 5 but two off, NOR missed.
      await addScore(ctx, me, r2, 'race', [
        { driverId: ver, predictedPosition: 1, actualPosition: 3, points: 1 },
        { driverId: nor, predictedPosition: 2, actualPosition: 9, points: 0 },
      ]);
      await addScore(ctx, me, r2, 'quali', [
        { driverId: ver, predictedPosition: 1, actualPosition: 1, points: 5 },
      ]);
      // The rival beats me in round 2 only.
      await addScore(ctx, rival, r2, 'race', [
        { driverId: nor, predictedPosition: 1, actualPosition: 1, points: 5 },
        { driverId: ver, predictedPosition: 2, actualPosition: 3, points: 3 },
      ]);

      for (const [userId, totalPoints] of [
        [me, 14],
        [rival, 8],
      ] as const) {
        await ctx.db.insert('seasonStandings', {
          userId,
          season: 2026,
          totalPoints,
          raceCount: 2,
          updatedAt: 0,
        });
      }
      await ctx.db.insert('h2hSeasonStandings', {
        userId: me,
        season: 2026,
        totalPoints: 7,
        raceCount: 2,
        correctPicks: 7,
        totalPicks: 11,
        updatedAt: 0,
      });
    });

    const recap = await t.query(api.seasonRecap.getSeasonRecap, {
      username: 'me',
    });
    expect(recap).not.toBeNull();
    expect(recap!.season).toBe(2026);
    // The cancelled round is not a round; the upcoming one keeps it open.
    expect(recap!.roundsInSeason).toBe(3);
    expect(recap!.roundsFinished).toBe(2);
    expect(recap!.seasonComplete).toBe(false);

    // The headline is the season board: 14 Top 5 + 7 H2H.
    expect(recap!.combined).toEqual({
      points: 21,
      top5Points: 14,
      h2hPoints: 7,
      rank: 1,
      players: 2,
      weekendsScored: 2,
    });
    expect(recap!.topFive).toEqual({
      points: 14,
      rank: 1,
      players: 2,
      weekendsScored: 2,
      sessionsScored: 3,
      exactPicks: 2,
      nearPicks: 1,
      topFivePicks: 1,
      totalPicks: 5,
      winnerCalls: 2,
    });
    expect(recap!.h2h).toEqual({
      points: 7,
      rank: 1,
      players: 1,
      correct: 7,
      total: 11,
    });

    expect(recap!.bestWeekend).toMatchObject({
      round: 1,
      points: 8,
      rank: 1,
      players: 1,
    });
    expect(recap!.bestSession).toMatchObject({
      round: 1,
      sessionType: 'race',
      points: 8,
    });
    expect(recap!.mostBacked).toEqual({
      code: 'VER',
      name: 'VER',
      team: 'Red Bull Racing',
      timesPicked: 3,
      timesInTopFive: 3,
    });
    expect(recap!.weekends.map((w) => [w.round, w.points, w.rank])).toEqual([
      [1, 8, 1],
      [2, 6, 2],
    ]);
  });

  it('reports a complete season once every real round has finished', async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await addUser(ctx, 'me');
      await addRace(ctx, 1, 'finished');
      await addRace(ctx, 2, 'cancelled');
    });
    const recap = await t.query(api.seasonRecap.getSeasonRecap, {
      username: 'me',
    });
    expect(recap!.seasonComplete).toBe(true);
    expect(recap!.combined).toMatchObject({
      points: 0,
      rank: null,
      players: 0,
      weekendsScored: 0,
    });
    expect(recap!.topFive.points).toBe(0);
    expect(recap!.h2h).toBeNull();
    expect(recap!.mostBacked).toBeNull();
    expect(recap!.bestWeekend).toBeNull();
  });

  it('ranks the player exactly where the combined season leaderboard does, ties included', async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const ver = await addDriver(ctx, 'VER', 'Red Bull Racing');
      const r1 = await addRace(ctx, 1, 'finished');
      const r2 = await addRace(ctx, 2, 'finished');
      function pick(points: number) {
        return [
          { driverId: ver, predictedPosition: 1, actualPosition: 1, points },
        ];
      }
      async function h2hScore(
        userId: Id<'users'>,
        raceId: Id<'races'>,
        points: number,
      ) {
        await ctx.db.insert('h2hScores', {
          userId,
          raceId,
          sessionType: 'race',
          points,
          correctPicks: points,
          totalPicks: 11,
          createdAt: 0,
          updatedAt: 0,
        });
      }
      async function standings(
        userId: Id<'users'>,
        top5: number | null,
        h2h: number | null,
      ) {
        // Standings carry the name the board prints.
        const username = (await ctx.db.get(userId))!.username;
        if (top5 !== null) {
          await ctx.db.insert('seasonStandings', {
            userId,
            season: 2026,
            totalPoints: top5,
            raceCount: 2,
            username,
            updatedAt: 0,
          });
        }
        if (h2h !== null) {
          await ctx.db.insert('h2hSeasonStandings', {
            userId,
            season: 2026,
            totalPoints: h2h,
            raceCount: 2,
            correctPicks: h2h,
            totalPicks: 22,
            username,
            updatedAt: 0,
          });
        }
      }

      // leader: 40 Top 5 only. P1.
      const leader = await addUser(ctx, 'leader');
      await addScore(ctx, leader, r1, 'race', pick(20));
      await addScore(ctx, leader, r2, 'race', pick(20));
      await standings(leader, 40, null);
      // both: 20 Top 5 + 10 H2H = 30, level with "topfive". Its best Top 5
      // weekend is round 1, but round 2 is its best once duels count.
      const both = await addUser(ctx, 'both');
      await addScore(ctx, both, r1, 'race', pick(12));
      await addScore(ctx, both, r2, 'race', pick(8));
      await h2hScore(both, r1, 1);
      await h2hScore(both, r2, 9);
      await standings(both, 20, 10);
      // topfive: 30 Top 5, no duels. Tied P2 with "both".
      const topfive = await addUser(ctx, 'topfive');
      await addScore(ctx, topfive, r1, 'race', pick(30));
      await standings(topfive, 30, null);
      // duels: 12 H2H, never a Top 5. P4.
      const duels = await addUser(ctx, 'duels');
      await h2hScore(duels, r1, 6);
      await h2hScore(duels, r2, 6);
      await standings(duels, null, 12);
    });

    const board = await t.query(api.leaderboards.getCombinedSeasonLeaderboard, {
      season: 2026,
      limit: 50,
    });
    expect(board.entries.map((entry) => [entry.username, entry.rank])).toEqual(
      expect.arrayContaining([
        ['leader', 1],
        ['both', 2],
        ['topfive', 2],
        ['duels', 4],
      ]),
    );

    for (const entry of board.entries) {
      const recap = await t.query(api.seasonRecap.getSeasonRecap, {
        username: entry.username,
        season: 2026,
      });
      expect(recap!.combined).toMatchObject({
        points: entry.points,
        rank: entry.rank,
        players: board.totalCount,
      });
    }

    // The season recap email's narrow loader gives the recap's own figures,
    // ties included, and for a player who is not on the board.
    await t.run(async (ctx) => {
      const offBoard = await addUser(ctx, 'offboard');
      for (const username of [
        'leader',
        'both',
        'topfive',
        'duels',
        'offboard',
      ]) {
        const user = (await ctx.db
          .query('users')
          .withIndex('by_username', (q) => q.eq('username', username))
          .unique())!;
        expect(await loadCombinedStanding(ctx, user._id, 2026)).toEqual(
          (await loadSeasonRecap(ctx, user, 2026)).combined,
        );
      }
      expect(await loadCombinedStanding(ctx, offBoard, 2026)).toMatchObject({
        rank: null,
        weekendsScored: 0,
      });
    });

    const both = await t.query(api.seasonRecap.getSeasonRecap, {
      username: 'both',
      season: 2026,
    });
    // Best weekend and best session on the same terms: Top 5 plus H2H.
    expect(both!.bestWeekend).toMatchObject({
      round: 2,
      points: 17,
      top5Points: 8,
      h2hPoints: 9,
      // 17 behind the leader's 20, ahead of "duels" on 6.
      rank: 2,
      players: 3,
    });
    expect(both!.bestSession).toMatchObject({ round: 2, points: 17 });

    // A player who only made duel picks still has a season.
    const duels = await t.query(api.seasonRecap.getSeasonRecap, {
      username: 'duels',
      season: 2026,
    });
    expect(duels!.combined).toMatchObject({
      points: 12,
      top5Points: 0,
      h2hPoints: 12,
      rank: 4,
      weekendsScored: 2,
    });
    expect(duels!.topFive.weekendsScored).toBe(0);
    // Equal points both weekends: the better finish on the weekend board wins.
    const [w1, w2] = duels!.weekends;
    expect(w2!.rank! < w1!.rank! || w2!.players > w1!.players).toBe(true);
    expect(duels!.bestWeekend).toMatchObject({ round: 2, points: 6 });
    expect(duels!.weekends.map((w) => [w.round, w.points])).toEqual([
      [1, 6],
      [2, 6],
    ]);
  });
  it('picks the best weekend on finishing position, not points', async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const ver = await addDriver(ctx, 'VER', 'Red Bull Racing');
      const me = await addUser(ctx, 'me');
      const rival = await addUser(ctx, 'rival');
      const r1 = await addRace(ctx, 1, 'finished');
      const r2 = await addRace(ctx, 2, 'finished');
      function pick(points: number) {
        return [
          { driverId: ver, predictedPosition: 1, actualPosition: 1, points },
        ];
      }
      // Round 1, a sprint weekend: 30 points, but second to a rival's 40.
      await addScore(ctx, me, r1, 'sprint', pick(10));
      await addScore(ctx, me, r1, 'quali', pick(10));
      await addScore(ctx, me, r1, 'race', pick(10));
      await addScore(ctx, rival, r1, 'race', pick(40));
      // Round 2, a regular weekend: 15 points, and first.
      await addScore(ctx, me, r2, 'quali', pick(5));
      await addScore(ctx, me, r2, 'race', pick(10));
      await addScore(ctx, rival, r2, 'race', pick(3));
    });

    const recap = await t.query(api.seasonRecap.getSeasonRecap, {
      username: 'me',
      season: 2026,
    });
    expect(recap!.bestWeekend).toMatchObject({
      round: 2,
      points: 15,
      rank: 1,
      players: 2,
    });
    expect(recap!.weekends.map((w) => [w.round, w.points, w.rank])).toEqual([
      [1, 30, 2],
      [2, 15, 1],
    ]);
  });
});
