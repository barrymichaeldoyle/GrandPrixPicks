/// <reference types="vite/client" />
import {
  SEASON_PICKS_ANNOUNCED,
  seasonPicksLockAt,
} from '@grandprixpicks/shared/seasonPicks';
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { loadDeclaredPairings } from './lib/seasonPicks';
import { seasonPicksStatus } from './seasonPicks';
import {
  insertPlayer,
  insertRace,
  insertRoster,
} from './lib/testing/seasonPicksFixture';
import schema from './schema';

const modules = import.meta.glob('./**/*.{ts,tsx}');

const SEASON = 2027;
const NOW = Date.UTC(2026, 11, 5, 12);
const LOCK = seasonPicksLockAt(SEASON)!;

async function setup() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => ({
    d: await insertRoster(ctx, SEASON, ['TSU']),
    playerId: await insertPlayer(ctx, 'player'),
    rivalId: await insertPlayer(ctx, 'rival'),
  }));
  return {
    t,
    player: t.withIdentity({ subject: 'player' }),
    rival: t.withIdentity({ subject: 'rival' }),
    ...ids,
  };
}

type Drivers = Record<string, Id<'drivers'>>;

function picks(d: Drivers) {
  return {
    topFive: [d.VER, d.LEC, d.NOR, d.PIA, d.ALO],
    teammatePicks: [
      { team: 'McLaren', driverId: d.NOR },
      { team: 'Ferrari', driverId: d.HAM },
    ],
  };
}

describe('season picks', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves and edits before the lock, filling in each team-mate', async () => {
    const { player, d } = await setup();
    await player.mutation(api.seasonPicks.saveMySeasonPicks, picks(d));
    await player.mutation(api.seasonPicks.saveMySeasonPicks, {
      ...picks(d),
      topFive: [d.NOR, d.VER, d.LEC, d.PIA, d.RUS],
    });

    const mine = await player.query(api.seasonPicks.getMySeasonPicks, {});
    expect(mine).toMatchObject({
      season: SEASON,
      lockAt: LOCK,
      isLocked: false,
    });
    expect(mine?.picks?.topFive).toEqual([d.NOR, d.VER, d.LEC, d.PIA, d.RUS]);
    expect(mine?.picks?.teammatePicks).toEqual([
      { team: 'McLaren', driverId: d.NOR, teammateId: d.PIA },
      { team: 'Ferrari', driverId: d.HAM, teammateId: d.LEC },
    ]);
  });

  it('refuses a Top 5 off the grid, a repeat, or a driver for the wrong team', async () => {
    const { player, d } = await setup();
    await expect(
      player.mutation(api.seasonPicks.saveMySeasonPicks, {
        ...picks(d),
        topFive: [d.VER, d.LEC, d.NOR, d.PIA, d.TSU],
      }),
    ).rejects.toThrow(/grid/);
    await expect(
      player.mutation(api.seasonPicks.saveMySeasonPicks, {
        ...picks(d),
        topFive: [d.VER, d.VER, d.NOR, d.PIA, d.ALO],
      }),
    ).rejects.toThrow(/unique/);
    await expect(
      player.mutation(api.seasonPicks.saveMySeasonPicks, {
        ...picks(d),
        teammatePicks: [{ team: 'McLaren', driverId: d.VER }],
      }),
    ).rejects.toThrow(/McLaren/);
  });

  it('refuses every save after the lock, and keeps the saved picks', async () => {
    const { player, d } = await setup();
    await player.mutation(api.seasonPicks.saveMySeasonPicks, picks(d));

    vi.setSystemTime(LOCK);
    await expect(
      player.mutation(api.seasonPicks.saveMySeasonPicks, {
        ...picks(d),
        topFive: [d.NOR, d.VER, d.LEC, d.PIA, d.RUS],
      }),
    ).rejects.toThrow(/locked/);

    const mine = await player.query(api.seasonPicks.getMySeasonPicks, {});
    expect(mine?.isLocked).toBe(true);
    expect(mine?.picks?.topFive).toEqual(picks(d).topFive);
  });

  it('hides a player’s picks from everyone else until the lock', async () => {
    const { player, rival, playerId, d } = await setup();
    await player.mutation(api.seasonPicks.saveMySeasonPicks, picks(d));

    expect(
      await rival.query(api.seasonPicks.getUserSeasonPicks, {
        userId: playerId,
      }),
    ).toMatchObject({ isHidden: true, picks: null });
    expect(
      (
        await player.query(api.seasonPicks.getUserSeasonPicks, {
          userId: playerId,
        })
      )?.picks?.topFive,
    ).toEqual(picks(d).topFive);
    const board = await rival.query(api.seasonPicks.getSeasonPicksBoard, {});
    expect(board).toMatchObject({ isLocked: false, entries: [] });

    vi.setSystemTime(LOCK);
    expect(
      await rival.query(api.seasonPicks.getUserSeasonPicks, {
        userId: playerId,
      }),
    ).toMatchObject({ isHidden: false, picks: { topFive: picks(d).topFive } });
  });

  it('scores nothing while the season has no result', async () => {
    const { t, player, d } = await setup();
    await player.mutation(api.seasonPicks.saveMySeasonPicks, picks(d));
    vi.setSystemTime(LOCK);

    const board = await t.query(api.seasonPicks.getSeasonPicksBoard, {});
    expect(board).toMatchObject({ hasResults: false, isFinal: false });
    expect(board?.entries).toHaveLength(1);
    expect(board?.entries[0]).toMatchObject({ rank: null, score: null });
  });

  it('scores the Top 5 and team-mate picks against the championship as it stands', async () => {
    const { t, player, rival, d } = await setup();
    await player.mutation(api.seasonPicks.saveMySeasonPicks, picks(d));
    await rival.mutation(api.seasonPicks.saveMySeasonPicks, {
      topFive: [d.VER, d.NOR, d.LEC, d.RUS, d.PIA],
      teammatePicks: [],
    });

    vi.setSystemTime(LOCK + 30 * 86_400_000);
    // Round 1: VER, NOR, LEC, RUS, PIA, HAM, then the rest; ALO eleventh.
    const order = [
      'VER',
      'NOR',
      'LEC',
      'RUS',
      'PIA',
      'HAM',
      'ANT',
      'GAS',
      'ALB',
      'SAI',
      'ALO',
      'STR',
      'COL',
      'HAD',
      'LAW',
      'LIN',
      'HUL',
      'BOR',
      'CAM',
      'BEA',
      'BOT',
      'PER',
    ];
    await t.run(async (ctx) => {
      const raceId = await insertRace(ctx, {
        season: SEASON,
        round: 1,
        slug: 'australia-2027',
        status: 'finished',
        predictionLockAt: LOCK + 20 * 86_400_000,
      });
      await insertRace(ctx, {
        season: SEASON,
        round: 2,
        slug: 'china-2027',
        status: 'upcoming',
        predictionLockAt: LOCK + 40 * 86_400_000,
      });
      await ctx.db.insert('results', {
        raceId,
        sessionType: 'race',
        classification: order.map((code) => d[code]),
        publishedAt: LOCK + 21 * 86_400_000,
        updatedAt: LOCK + 21 * 86_400_000,
      });
    });

    const board = await t.query(api.seasonPicks.getSeasonPicksBoard, {});
    expect(board).toMatchObject({
      hasResults: true,
      isFinal: false,
      roundsScored: 1,
      roundsTotal: 2,
    });
    const [first, second] = board!.entries;
    // Rival: exact on all five.
    expect(first).toMatchObject({ username: 'rival', rank: 1 });
    expect(first.score?.points).toBe(25);
    // Player: VER exact 5, LEC and NOR one out 3 each, PIA one out 3, ALO 0;
    // NOR ahead of PIA 1, HAM behind LEC 0.
    expect(second).toMatchObject({ username: 'player', rank: 2 });
    expect(second.score).toMatchObject({
      points: 15,
      topFivePoints: 14,
      teammatePoints: 1,
    });
    expect(
      second.score?.teammateResults.map((r) => [r.team, r.correct]),
    ).toEqual([
      ['McLaren', true],
      ['Ferrari', false],
    ]);
  });
});

describe('the 2027 grid against the roster', () => {
  it('finds all 22 drivers of the 2027 grid in the seeded roster', async () => {
    const t = convexTest(schema, modules);
    // In convex-test's memory only: the roster seeder, not any real deployment.
    await t.mutation(internal.seed.seedDrivers, {});
    const pairings = await t.run((ctx) => loadDeclaredPairings(ctx, SEASON));
    expect(pairings).toHaveLength(11);
    expect(
      new Set(pairings.flatMap((p) => [p.driver1Id, p.driver2Id])).size,
    ).toBe(22);
  });
});

describe('getSeasonPicksStatus', () => {
  it('answers with the shared flag', async () => {
    const { t } = await setup();
    const status = await t.query(api.seasonPicks.getSeasonPicksStatus, {});
    expect(status.announced).toBe(SEASON_PICKS_ANNOUNCED);
  });

  it('says nothing about the season while unannounced', () => {
    expect(seasonPicksStatus(false, NOW)).toEqual({
      announced: false,
      season: null,
      lockAt: null,
      isLocked: false,
    });
  });

  it('names the open season and its lock once announced', () => {
    expect(seasonPicksStatus(true, NOW)).toEqual({
      announced: true,
      season: SEASON,
      lockAt: LOCK,
      isLocked: false,
    });
    expect(seasonPicksStatus(true, LOCK)).toMatchObject({
      season: SEASON,
      isLocked: true,
    });
  });
});
