import type { AccessoryId } from '@grandprixpicks/shared/accessories';
import {
  ACCESSORY_IDS,
  findAccessory,
  PROPELLER_CAP_WEEKENDS,
  SEASON_CROWNS,
  SEASON_PLATES,
} from '@grandprixpicks/shared/accessories';
import { ConvexError, v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from './_generated/server';
import { insertInAppNotification } from './inAppNotifications';
import { loadCombinedSeasonRows } from './leaderboards';
import { getOrCreateViewer, getViewer, requireViewer } from './lib/auth';
import { calendarRaces } from './lib/calendarRaces';
import {
  isPublicRow,
  resolvePlayer,
  resolvePlayerOrNull,
} from './lib/familyPlayers';
import { syncUserToStandings } from './lib/standings';
import { accessoryIdValidator } from './lib/validators';

/**
 * What players earn to wear on their helmets.
 *
 * Nothing here is granted by an event. Each rule is worked out again from the
 * scores every time a session is scored, and the stored rows are made to
 * match, so a corrected result both gives and takes back, and running any of
 * it twice changes nothing.
 */

/** Players settled per transaction: each one's whole scored history is read. */
const PLAYER_BATCH = 15;
/** Every round of every season so far, with years to spare. */
const MAX_RACES = 400;
/** A weekend's team-mate picks for one player: 4 sessions of 11 or 12 teams. */
const MAX_DUELS_PER_RACE = 60;

/** The rules settled per player. Wreaths and crowns are settled per board. */
const PLAYER_ACCESSORIES = [
  'party_hat',
  'propeller_cap',
  'halo',
  ...Object.values(SEASON_PLATES),
] as AccessoryId[];

const PERFECT_TOP_FIVE = 25;

// ============ What a player sees and chooses ============

/** What the viewer, or a family player they manage, has earned. */
export const myAccessories = query({
  args: { playerId: v.optional(v.id('users')) },
  returns: v.array(accessoryIdValidator),
  handler: async (ctx, { playerId }) => {
    const player = await resolvePlayerOrNull(
      ctx,
      await getViewer(ctx),
      playerId,
    );
    return player ? await loadOwned(ctx, player._id) : [];
  },
});

/** Put an earned accessory on, or take it off with null. */
export const setMyAccessory = mutation({
  args: {
    accessory: v.union(accessoryIdValidator, v.null()),
    playerId: v.optional(v.id('users')),
  },
  returns: v.null(),
  handler: async (ctx, { accessory, playerId }) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    const player = await resolvePlayer(ctx, viewer, playerId);
    if (accessory !== null && !(await owns(ctx, player._id, accessory))) {
      throw new ConvexError('You haven’t earned that yet');
    }
    await wear(ctx, player, accessory);
    return null;
  },
});

// ============ Settling ============

/** Everything one weekend's scores can change. Runs after each is scored. */
export const settleRace = internalMutation({
  args: {
    raceId: v.id('races'),
    /** No bell. Set for a rescore, like every other results notice. */
    silent: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, { raceId, silent }) => {
    const race = await ctx.db.get(raceId);
    if (!race || calendarRaces([race]).length === 0) {
      return null;
    }
    const totals = await loadWeekendTotals(ctx, raceId);
    await settleWinners(ctx, race, totals, silent);

    const userIds = totals.map((total) => total.userId);
    for (let start = 0; start < userIds.length; start += PLAYER_BATCH) {
      await ctx.scheduler.runAfter(0, internal.accessories.settlePlayers, {
        userIds: userIds.slice(start, start + PLAYER_BATCH),
        silent,
      });
    }
    await ctx.scheduler.runAfter(0, internal.accessories.settleSeason, {
      season: race.season,
      silent,
    });
    return null;
  },
});

export const settlePlayers = internalMutation({
  args: { userIds: v.array(v.id('users')), silent: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { userIds, silent }) => {
    const races = await loadRacesInOrder(ctx);
    for (const userId of userIds) {
      const earned = await earnedByPlaying(ctx, userId, races);
      for (const accessory of PLAYER_ACCESSORIES) {
        if (earned.has(accessory)) {
          await grant(ctx, userId, accessory, { silent });
        } else {
          await revoke(ctx, userId, accessory);
        }
      }
    }
    return null;
  },
});

/** The season crowns, once every round of the season has finished. */
export const settleSeason = internalMutation({
  args: { season: v.number(), silent: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { season, silent }) => {
    const podium = await loadSeasonPodium(ctx, season);
    if (!podium) {
      return null;
    }
    for (const { accessory, userIds } of podium) {
      const holders = await ctx.db
        .query('userAccessories')
        .withIndex('by_accessory', (q) => q.eq('accessory', accessory))
        .collect();
      for (const holder of holders) {
        if (!userIds.includes(holder.userId)) {
          await revoke(ctx, holder.userId, accessory);
        }
      }
      for (const userId of userIds) {
        await grant(ctx, userId, accessory, { silent, putOn: true });
      }
    }
    return null;
  },
});

/**
 * Settle every player and every weekend from scratch, without a bell. For the
 * first run, and for a rule or an accessory added later:
 * `scripts/gpp.mjs run accessories:backfill '{}' --prod --apply`.
 */
export const backfill = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  returns: v.object({ players: v.number(), done: v.boolean() }),
  handler: async (ctx, { cursor }) => {
    if (!cursor) {
      const races = await loadRacesInOrder(ctx);
      for (const race of races) {
        await ctx.scheduler.runAfter(0, internal.accessories.settleWeekend, {
          raceId: race._id,
        });
      }
      for (const season of new Set(races.map((race) => race.season))) {
        await ctx.scheduler.runAfter(0, internal.accessories.settleSeason, {
          season,
          silent: true,
        });
      }
    }
    const page = await ctx.db
      .query('users')
      .paginate({ numItems: PLAYER_BATCH, cursor: cursor ?? null });
    await ctx.scheduler.runAfter(0, internal.accessories.settlePlayers, {
      userIds: page.page.map((user) => user._id),
      silent: true,
    });
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.accessories.backfill, {
        cursor: page.continueCursor,
      });
    }
    return { players: page.page.length, done: page.isDone };
  },
});

/** One weekend's wreaths, silently. Only the backfill needs it on its own. */
export const settleWeekend = internalMutation({
  args: { raceId: v.id('races') },
  returns: v.null(),
  handler: async (ctx, { raceId }) => {
    const race = await ctx.db.get(raceId);
    if (race) {
      const totals = await loadWeekendTotals(ctx, raceId);
      await settleWinners(ctx, race, totals, true);
    }
    return null;
  },
});

/** For the operator: who holds what, and who the season crowns belong to. */
export const inspect = internalQuery({
  args: { season: v.number() },
  returns: v.object({
    podium: v.array(
      v.object({
        accessory: accessoryIdValidator,
        players: v.array(v.string()),
      }),
    ),
    holders: v.array(
      v.object({
        accessory: accessoryIdValidator,
        players: v.number(),
        wearing: v.number(),
      }),
    ),
  }),
  handler: async (ctx, { season }) => {
    async function name(userId: Id<'users'>) {
      return (await ctx.db.get(userId))?.username ?? userId;
    }
    const podium = (await loadSeasonPodium(ctx, season)) ?? [];
    return {
      podium: await Promise.all(
        podium.map(async ({ accessory, userIds }) => ({
          accessory,
          players: await Promise.all(userIds.map(name)),
        })),
      ),
      holders: await Promise.all(
        ACCESSORY_IDS.map(async (accessory) => {
          const rows = await ctx.db
            .query('userAccessories')
            .withIndex('by_accessory', (q) => q.eq('accessory', accessory))
            .collect();
          const userIds = [...new Set(rows.map((row) => row.userId))];
          const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));
          return {
            accessory,
            players: userIds.length,
            wearing: users.filter((user) => user?.accessory === accessory)
              .length,
          };
        }),
      ),
    };
  },
});

// ============ The rules ============

type WeekendTotal = {
  userId: Id<'users'>;
  points: number;
  isPublic: boolean;
};

/** Everyone scored at a weekend, with Top 5 and team-mate points together. */
async function loadWeekendTotals(
  ctx: QueryCtx,
  raceId: Id<'races'>,
): Promise<WeekendTotal[]> {
  const totals = new Map<Id<'users'>, WeekendTotal>();
  for (const table of ['scores', 'h2hScores'] as const) {
    for await (const score of ctx.db
      .query(table)
      .withIndex('by_race_session', (q) => q.eq('raceId', raceId))) {
      const total = totals.get(score.userId) ?? {
        userId: score.userId,
        points: 0,
        isPublic: isPublicRow(score),
      };
      total.points += score.points;
      totals.set(score.userId, total);
    }
  }
  return [...totals.values()];
}

/**
 * The weekend's wreaths: the top of its public board, a tie sharing it. A
 * family player is on no public board, so theirs is for matching the winner.
 */
async function settleWinners(
  ctx: MutationCtx,
  race: Doc<'races'>,
  totals: WeekendTotal[],
  silent: boolean,
) {
  const best = Math.max(
    0,
    ...totals.filter((total) => total.isPublic).map((total) => total.points),
  );
  const winners =
    race.status === 'finished' && best > 0
      ? totals
          .filter((total) => total.points >= best)
          .map((total) => total.userId)
      : [];
  const wreaths = await ctx.db
    .query('userAccessories')
    .withIndex('by_race', (q) => q.eq('raceId', race._id))
    .collect();
  for (const wreath of wreaths) {
    if (!winners.includes(wreath.userId)) {
      await ctx.db.delete(wreath._id);
      await takeOffIfLost(ctx, wreath.userId, 'laurel');
    }
  }
  for (const userId of winners) {
    if (!wreaths.some((wreath) => wreath.userId === userId)) {
      await grant(ctx, userId, 'laurel', { silent, raceId: race._id });
    }
  }
}

/** Calendar races that were run or will be, oldest first, across seasons. */
async function loadRacesInOrder(ctx: QueryCtx): Promise<Doc<'races'>[]> {
  const races = await ctx.db
    .query('races')
    .withIndex('by_raceStartAt')
    .take(MAX_RACES);
  return calendarRaces(races).filter((race) => race.status !== 'cancelled');
}

async function earnedByPlaying(
  ctx: QueryCtx,
  userId: Id<'users'>,
  races: ReadonlyArray<Doc<'races'>>,
): Promise<Set<AccessoryId>> {
  const earned = new Set<AccessoryId>();
  const [scores, duelScores, predictions] = await Promise.all([
    ctx.db
      .query('scores')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .collect(),
    ctx.db
      .query('h2hScores')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .collect(),
    ctx.db
      .query('predictions')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .collect(),
  ]);
  const calendar = new Set(races.map((race) => race._id));
  if (
    scores.some(
      (score) =>
        calendar.has(score.raceId) && score.points === PERFECT_TOP_FIVE,
    )
  ) {
    earned.add('halo');
  }

  // A weekend counts once it is scored and the player made a pick for it
  // themselves: default picks filled in at the lock are not turning up.
  const scored = new Set(
    [...scores, ...duelScores].map((score) => score.raceId),
  );
  const ownTopFive = new Set(
    predictions
      .filter((prediction) => prediction.source !== 'default')
      .map((prediction) => prediction.raceId),
  );
  let run = 0;
  for (const race of races) {
    const played =
      scored.has(race._id) &&
      (ownTopFive.has(race._id) ||
        (await madeOwnDuelPick(ctx, userId, race._id)));
    if (!played) {
      run = 0;
      continue;
    }
    run += 1;
    earned.add('party_hat');
    if (run >= PROPELLER_CAP_WEEKENDS) {
      earned.add('propeller_cap');
    }
    const plate = SEASON_PLATES[race.season];
    if (plate) {
      earned.add(plate);
    }
  }
  return earned;
}

/** Only asked about a scored weekend with no Top 5 of the player's own. */
async function madeOwnDuelPick(
  ctx: QueryCtx,
  userId: Id<'users'>,
  raceId: Id<'races'>,
): Promise<boolean> {
  const picks = await ctx.db
    .query('h2hPredictions')
    .withIndex('by_user_race_session', (q) =>
      q.eq('userId', userId).eq('raceId', raceId),
    )
    .take(MAX_DUELS_PER_RACE);
  return picks.some((pick) => pick.source !== 'default');
}

/**
 * Who a season's crowns belong to, off the season board, ties sharing a crown.
 * Null for a season with no crowns or with a round still to finish.
 */
async function loadSeasonPodium(
  ctx: QueryCtx,
  season: number,
): Promise<Array<{
  accessory: AccessoryId;
  userIds: Id<'users'>[];
}> | null> {
  const crowns = SEASON_CROWNS[season];
  if (!crowns) {
    return null;
  }
  const races = (await loadRacesInOrder(ctx)).filter(
    (race) => race.season === season,
  );
  if (races.length === 0 || races.some((race) => race.status !== 'finished')) {
    return null;
  }
  const board = await loadCombinedSeasonRows(ctx, { season });
  return crowns.map((accessory, index) => ({
    accessory,
    userIds: board
      .filter((row) => row.rank === index + 1)
      .map((row) => row.userId),
  }));
}

// ============ Writing it down ============

async function loadOwned(
  ctx: QueryCtx,
  userId: Id<'users'>,
): Promise<AccessoryId[]> {
  const rows = await ctx.db
    .query('userAccessories')
    .withIndex('by_user_and_accessory', (q) => q.eq('userId', userId))
    .collect();
  return [...new Set(rows.map((row) => row.accessory))];
}

async function owns(
  ctx: QueryCtx,
  userId: Id<'users'>,
  accessory: AccessoryId,
): Promise<boolean> {
  const row = await ctx.db
    .query('userAccessories')
    .withIndex('by_user_and_accessory', (q) =>
      q.eq('userId', userId).eq('accessory', accessory),
    )
    .first();
  return row !== null;
}

/**
 * Earned by how well a weekend's picks did, so naming one in the inbox tells
 * someone yet to watch how it went: a halo means their Top 5 was the result.
 */
const GIVES_AWAY_A_RESULT: ReadonlySet<AccessoryId> = new Set([
  'halo',
  'laurel',
]);

async function grant(
  ctx: MutationCtx,
  userId: Id<'users'>,
  accessory: AccessoryId,
  options: {
    silent: boolean;
    raceId?: Id<'races'>;
    /** Wear it straight away, unless the player has ever chosen for themselves. */
    putOn?: boolean;
  },
) {
  const alreadyOwned = await owns(ctx, userId, accessory);
  if (alreadyOwned && !options.raceId) {
    return;
  }
  const user = await ctx.db.get(userId);
  if (!user || user.deletingAt !== undefined) {
    return;
  }
  await ctx.db.insert('userAccessories', {
    userId,
    accessory,
    raceId: options.raceId,
    earnedAt: Date.now(),
  });
  if (alreadyOwned) {
    return;
  }
  if (options.putOn && user.accessory === undefined) {
    await wear(ctx, user, accessory);
  }
  if (!options.silent && user.username) {
    // An announcement row: every version of the app already draws one.
    await insertInAppNotification(ctx, {
      userId,
      type: 'announcement',
      title: GIVES_AWAY_A_RESULT.has(accessory)
        ? 'You earned a new helmet extra'
        : `You earned the ${findAccessory(accessory)!.label.toLowerCase()}`,
      linkPath: `/p/${user.username}`,
      createdAt: Date.now(),
    });
  }
}

async function revoke(
  ctx: MutationCtx,
  userId: Id<'users'>,
  accessory: AccessoryId,
) {
  const rows = await ctx.db
    .query('userAccessories')
    .withIndex('by_user_and_accessory', (q) =>
      q.eq('userId', userId).eq('accessory', accessory),
    )
    .collect();
  if (rows.length === 0) {
    return;
  }
  for (const row of rows) {
    await ctx.db.delete(row._id);
  }
  await takeOffIfLost(ctx, userId, accessory);
}

async function takeOffIfLost(
  ctx: MutationCtx,
  userId: Id<'users'>,
  accessory: AccessoryId,
) {
  const user = await ctx.db.get(userId);
  if (user?.accessory === accessory && !(await owns(ctx, userId, accessory))) {
    await wear(ctx, user, null);
  }
}

async function wear(
  ctx: MutationCtx,
  user: Doc<'users'>,
  accessory: AccessoryId | null,
) {
  if (user.accessory === accessory) {
    return;
  }
  await ctx.db.patch(user._id, { accessory, updatedAt: Date.now() });
  await syncUserToStandings(ctx, user._id, { accessory });
}
