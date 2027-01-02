/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2027, 0, 1, 12));
});
afterEach(() => {
  vi.useRealTimers();
});

function makeTest() {
  return convexTest(schema, modules);
}
type Test = ReturnType<typeof makeTest>;

async function signUp(t: Test, subject: string) {
  const player = t.withIdentity({ subject });
  await player.mutation(api.users.syncProfile, {});
  await player.mutation(api.users.updateProfile, { username: subject });
  const me = await player.query(api.users.me, {});
  return { player, userId: me!._id };
}

async function seedRaces(
  t: Test,
  rounds: number,
  options: { season?: number; cancelled?: number[]; lastOpen?: boolean } = {},
) {
  const season = options.season ?? 2026;
  return await t.run(async (ctx) => {
    const ids: Id<'races'>[] = [];
    for (let round = 1; round <= rounds; round += 1) {
      const at = Date.UTC(season, 2, round * 7);
      ids.push(
        await ctx.db.insert('races', {
          season,
          round,
          name: `Round ${round}`,
          slug: `round-${round}-${season}`,
          raceStartAt: at,
          predictionLockAt: at,
          status: options.cancelled?.includes(round)
            ? 'cancelled'
            : options.lastOpen && round === rounds
              ? 'upcoming'
              : 'finished',
          createdAt: 0,
          updatedAt: 0,
        }),
      );
    }
    return ids;
  });
}

async function score(
  t: Test,
  userId: Id<'users'>,
  raceId: Id<'races'>,
  points: number,
  options: { source?: 'default'; familyPlayer?: true } = {},
) {
  return await t.run(async (ctx) => {
    await ctx.db.insert('predictions', {
      userId,
      raceId,
      sessionType: 'race',
      picks: [],
      source: options.source,
      submittedAt: 0,
      updatedAt: 0,
    });
    return await ctx.db.insert('scores', {
      userId,
      raceId,
      sessionType: 'race',
      points,
      familyPlayer: options.familyPlayer,
      createdAt: 0,
      updatedAt: 0,
    });
  });
}

async function standing(t: Test, userId: Id<'users'>, totalPoints: number) {
  await t.run((ctx) =>
    ctx.db.insert('seasonStandings', {
      userId,
      season: 2026,
      totalPoints,
      raceCount: 1,
      updatedAt: 0,
    }),
  );
}

async function settle(t: Test, raceId: Id<'races'>, silent = false) {
  await t.mutation(internal.accessories.settleRace, { raceId, silent });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
}

async function bells(t: Test, userId: Id<'users'>) {
  return await t.run(async (ctx) =>
    (
      await ctx.db
        .query('inAppNotifications')
        .withIndex('by_user_created', (q) => q.eq('userId', userId))
        .collect()
    ).map((row) => row.title),
  );
}

describe('earning accessories', () => {
  it('gives the hat and plate for playing, and the wreath to the winner', async () => {
    const t = makeTest();
    const lando = await signUp(t, 'lando');
    const oscar = await signUp(t, 'oscar');
    const [race] = await seedRaces(t, 2, { lastOpen: true });
    await score(t, lando.userId, race!, 12);
    await score(t, oscar.userId, race!, 9);
    await settle(t, race!);

    expect(
      (await lando.player.query(api.accessories.myAccessories, {})).sort(),
    ).toEqual(['laurel', 'party_hat', 'plate_2026']);
    expect(
      (await oscar.player.query(api.accessories.myAccessories, {})).sort(),
    ).toEqual(['party_hat', 'plate_2026']);
  });

  it('gives the halo for a perfect 25 only', async () => {
    const t = makeTest();
    const lando = await signUp(t, 'lando');
    const oscar = await signUp(t, 'oscar');
    const [race] = await seedRaces(t, 1);
    await score(t, lando.userId, race!, 25);
    await score(t, oscar.userId, race!, 23);
    await settle(t, race!);
    expect(
      await lando.player.query(api.accessories.myAccessories, {}),
    ).toContain('halo');
    expect(
      await oscar.player.query(api.accessories.myAccessories, {}),
    ).not.toContain('halo');
  });

  it('counts five weekends in a row across a cancelled round', async () => {
    const t = makeTest();
    const lando = await signUp(t, 'lando');
    const oscar = await signUp(t, 'oscar');
    const races = await seedRaces(t, 6, { cancelled: [3] });
    for (const [index, race] of races.entries()) {
      if (index === 2) {
        continue;
      }
      await score(t, lando.userId, race, 5);
      // Oscar's fourth round was filled in from default picks.
      await score(t, oscar.userId, race, 5, {
        source: index === 3 ? 'default' : undefined,
      });
    }
    await settle(t, races[5]!);
    expect(
      await lando.player.query(api.accessories.myAccessories, {}),
    ).toContain('propeller_cap');
    expect(
      await oscar.player.query(api.accessories.myAccessories, {}),
    ).not.toContain('propeller_cap');
  });

  it('rings the bell once per accessory, and never on a silent rescore', async () => {
    const t = makeTest();
    const lando = await signUp(t, 'lando');
    const oscar = await signUp(t, 'oscar');
    const [first, second] = await seedRaces(t, 3, { lastOpen: true });
    await score(t, lando.userId, first!, 12);
    await settle(t, first!);
    await settle(t, first!);
    expect((await bells(t, lando.userId)).sort()).toEqual([
      'You earned a new helmet extra',
      'You earned the 2026 plate',
      'You earned the party hat',
    ]);

    await score(t, oscar.userId, second!, 12);
    await settle(t, second!, true);
    expect(await bells(t, oscar.userId)).toEqual([]);
  });

  it('takes a wreath back, and off, when a correction changes the winner', async () => {
    const t = makeTest();
    const lando = await signUp(t, 'lando');
    const oscar = await signUp(t, 'oscar');
    const [race] = await seedRaces(t, 1);
    const landoScore = await score(t, lando.userId, race!, 12);
    await score(t, oscar.userId, race!, 9);
    await settle(t, race!);
    await lando.player.mutation(api.accessories.setMyAccessory, {
      accessory: 'laurel',
    });

    await t.run((ctx) => ctx.db.patch(landoScore, { points: 3 }));
    await settle(t, race!, true);
    expect(
      await lando.player.query(api.accessories.myAccessories, {}),
    ).not.toContain('laurel');
    expect((await lando.player.query(api.users.me, {}))?.accessory).toBeNull();
    expect(
      await oscar.player.query(api.accessories.myAccessories, {}),
    ).toContain('laurel');
  });
});

describe('season crowns', () => {
  it('go to the top three once the season is over, and go on by themselves', async () => {
    const t = makeTest();
    const names = ['gold', 'silver', 'bronze', 'fourth'];
    const players: Array<Awaited<ReturnType<typeof signUp>>> = [];
    for (const [index, name] of names.entries()) {
      const signedUp = await signUp(t, name);
      await standing(t, signedUp.userId, 100 - index * 10);
      players.push(signedUp);
    }
    const races = await seedRaces(t, 2, { lastOpen: true });
    await settle(t, races[0]!);
    expect(
      await players[0]!.player.query(api.accessories.myAccessories, {}),
    ).toEqual([]);

    // Silver has already chosen to wear nothing, so the crown waits.
    await t.run(async (ctx) => {
      await ctx.db.patch(races[1]!, { status: 'finished' });
      await ctx.db.patch(players[1]!.userId, { accessory: null });
    });
    await t.mutation(internal.accessories.backfill, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const worn = [];
    const owned = [];
    for (const { player } of players) {
      worn.push((await player.query(api.users.me, {}))?.accessory);
      owned.push(await player.query(api.accessories.myAccessories, {}));
    }
    expect(owned).toEqual([
      ['crown_gold_2026'],
      ['crown_silver_2026'],
      ['crown_bronze_2026'],
      [],
    ]);
    expect(worn).toEqual([
      'crown_gold_2026',
      null,
      'crown_bronze_2026',
      undefined,
    ]);
    expect(await bells(t, players[0]!.userId)).toEqual([]);
  });
});

describe('setMyAccessory', () => {
  it('refuses one that is not earned', async () => {
    const t = makeTest();
    const { player } = await signUp(t, 'lando');
    await expect(
      player.mutation(api.accessories.setMyAccessory, { accessory: 'halo' }),
    ).rejects.toThrow('earned');
  });

  it('shows on standings rows, and taking it off clears them', async () => {
    const t = makeTest();
    const { player, userId } = await signUp(t, 'lando');
    const [race] = await seedRaces(t, 2, { lastOpen: true });
    await score(t, userId, race!, 5);
    await standing(t, userId, 5);
    await settle(t, race!);

    async function row() {
      return await t.run((ctx) => ctx.db.query('seasonStandings').unique());
    }
    for (const accessory of ['party_hat', null] as const) {
      await player.mutation(api.accessories.setMyAccessory, { accessory });
      await t.finishAllScheduledFunctions(vi.runAllTimers);
      expect((await row())?.accessory).toBe(accessory);
    }
  });

  it('dresses a family player for their account holder only', async () => {
    const t = makeTest();
    const parent = await signUp(t, 'parent');
    const stranger = await signUp(t, 'stranger');
    const playerId = await parent.player.mutation(
      api.familyPlayers.addFamilyPlayer,
      { nickname: 'Sam' },
    );
    const [race] = await seedRaces(t, 2, { lastOpen: true });
    await score(t, playerId, race!, 9, { familyPlayer: true });
    await score(t, parent.userId, race!, 9);
    await settle(t, race!);

    const args = { accessory: 'laurel', playerId } as const;
    await expect(
      stranger.player.mutation(api.accessories.setMyAccessory, args),
    ).rejects.toThrow('Player not found');
    expect(
      await stranger.player.query(api.accessories.myAccessories, { playerId }),
    ).toEqual([]);
    await parent.player.mutation(api.accessories.setMyAccessory, args);
    expect(
      await parent.player.query(api.familyPlayers.myFamilyPlayers, {}),
    ).toMatchObject([{ _id: playerId, accessory: 'laurel' }]);
    expect(await bells(t, playerId)).toEqual([]);
  });
});
