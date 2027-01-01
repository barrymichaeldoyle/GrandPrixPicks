import { internal } from '../_generated/api';
import type { Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { toUserIdentity, type UserIdentity } from './userIdentity';
import { isFamilyPlayer } from './familyPlayers';

export const STANDINGS_SYNC_BATCH_SIZE = 200;
export const STANDINGS_SYNC_STEPS = [
  'season_standings',
  'h2h_season_standings',
  'scores',
] as const;

export type StandingsSyncStep = (typeof STANDINGS_SYNC_STEPS)[number];
export type StandingsSyncFields = UserIdentity;

export function normalizeStandingsSyncFields(
  fields: StandingsSyncFields,
): StandingsSyncFields {
  const normalized: StandingsSyncFields = {};
  if (fields.username !== undefined) {
    normalized.username = fields.username;
  }
  if (fields.displayName !== undefined) {
    normalized.displayName = fields.displayName;
  }
  if (fields.avatarUrl !== undefined) {
    normalized.avatarUrl = fields.avatarUrl;
  }
  if (fields.helmetColor !== undefined) {
    normalized.helmetColor = fields.helmetColor;
  }
  if (fields.carColor !== undefined) {
    normalized.carColor = fields.carColor;
  }
  if (fields.accessory !== undefined) {
    normalized.accessory = fields.accessory;
  }
  return normalized;
}

export function nextStandingsSyncStep(
  step: StandingsSyncStep,
): StandingsSyncStep | null {
  const currentIndex = STANDINGS_SYNC_STEPS.indexOf(step);
  if (currentIndex < 0 || currentIndex === STANDINGS_SYNC_STEPS.length - 1) {
    return null;
  }
  return STANDINGS_SYNC_STEPS[currentIndex + 1] ?? null;
}

/** Sync denormalized user fields to all standings and score rows for this user. */
export async function syncUserToStandings(
  ctx: MutationCtx,
  userId: Id<'users'>,
  fields: StandingsSyncFields,
) {
  const normalizedFields = normalizeStandingsSyncFields(fields);
  if (Object.keys(normalizedFields).length === 0) {
    return;
  }

  await ctx.scheduler.runAfter(0, internal.users.syncUserToStandingsBatch, {
    userId,
    fields: normalizedFields,
    step: 'season_standings',
    cursor: null,
  });
}

// ============ Season standings recompute ============

/**
 * Every race id in a season, the set a season standing may sum over.
 *
 * `scores` and `h2hScores` carry no season, so the season comes from the
 * race. Summing a player's rows without this filter added every earlier
 * season's points into the new season's table.
 */
export async function loadSeasonRaceIds(
  ctx: QueryCtx,
  season: number,
): Promise<Array<Id<'races'>>> {
  const raceIds: Array<Id<'races'>> = [];
  for await (const race of ctx.db
    .query('races')
    .withIndex('by_season_round', (q) => q.eq('season', season))) {
    raceIds.push(race._id);
  }
  return raceIds;
}

type SeasonTotals = {
  totalPoints: number;
  raceCount: number;
  correctPicks: number;
  totalPicks: number;
};

/** A weekend has at most four sessions; the margin is for safety only. */
const MAX_SESSIONS_PER_RACE = 8;

/**
 * Sum one player's session scores over the given races. Each race is a
 * bounded index read on `by_user_race_session`, so the cost is set by the
 * season's calendar, not by how many seasons the player has played.
 */
async function sumSeasonScores(
  ctx: QueryCtx,
  table: 'scores' | 'h2hScores',
  userId: Id<'users'>,
  raceIds: ReadonlyArray<Id<'races'>>,
): Promise<SeasonTotals> {
  const perRace = await Promise.all(
    raceIds.map(async (raceId) => {
      if (table === 'scores') {
        const rows = await ctx.db
          .query('scores')
          .withIndex('by_user_race_session', (q) =>
            q.eq('userId', userId).eq('raceId', raceId),
          )
          .take(MAX_SESSIONS_PER_RACE);
        return rows.map((row) => ({
          points: row.points,
          correctPicks: 0,
          totalPicks: 0,
        }));
      }
      const rows = await ctx.db
        .query('h2hScores')
        .withIndex('by_user_race_session', (q) =>
          q.eq('userId', userId).eq('raceId', raceId),
        )
        .take(MAX_SESSIONS_PER_RACE);
      return rows.map((row) => ({
        points: row.points,
        correctPicks: row.correctPicks,
        totalPicks: row.totalPicks,
      }));
    }),
  );

  const totals: SeasonTotals = {
    totalPoints: 0,
    raceCount: 0,
    correctPicks: 0,
    totalPicks: 0,
  };
  for (const rows of perRace) {
    if (rows.length > 0) {
      totals.raceCount += 1;
    }
    for (const row of rows) {
      totals.totalPoints += row.points;
      totals.correctPicks += row.correctPicks;
      totals.totalPicks += row.totalPicks;
    }
  }
  return totals;
}

export type StandingsKind = 'top5' | 'h2h';

/**
 * Recompute one player's season standing for Top 5 or H2H from that season's
 * scores, and write it.
 *
 * Pass `seasonRaceIds` when updating several players at once so the calendar
 * is read once per batch rather than once per player.
 */
export async function upsertSeasonStanding(
  ctx: MutationCtx,
  kind: StandingsKind,
  userId: Id<'users'>,
  season: number,
  seasonRaceIds?: ReadonlyArray<Id<'races'>>,
) {
  const raceIds = seasonRaceIds ?? (await loadSeasonRaceIds(ctx, season));
  const [totals, user] = await Promise.all([
    sumSeasonScores(
      ctx,
      kind === 'top5' ? 'scores' : 'h2hScores',
      userId,
      raceIds,
    ),
    ctx.db.get(userId),
  ]);
  const now = Date.now();
  const identity = {
    ...toUserIdentity(user),
    familyPlayer: isFamilyPlayer(user) ? true : undefined,
  };

  if (kind === 'top5') {
    const fields = {
      totalPoints: totals.totalPoints,
      raceCount: totals.raceCount,
      ...identity,
      updatedAt: now,
    };
    const existing = await ctx.db
      .query('seasonStandings')
      .withIndex('by_user_season', (q) =>
        q.eq('userId', userId).eq('season', season),
      )
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert('seasonStandings', { userId, season, ...fields });
    }
    return;
  }

  const fields = {
    totalPoints: totals.totalPoints,
    raceCount: totals.raceCount,
    correctPicks: totals.correctPicks,
    totalPicks: totals.totalPicks,
    ...identity,
    updatedAt: now,
  };
  const existing = await ctx.db
    .query('h2hSeasonStandings')
    .withIndex('by_user_season', (q) =>
      q.eq('userId', userId).eq('season', season),
    )
    .unique();
  if (existing) {
    await ctx.db.patch(existing._id, fields);
  } else {
    await ctx.db.insert('h2hSeasonStandings', { userId, season, ...fields });
  }
}

/** Recompute the season standing of every player in `userIds`. */
export async function upsertSeasonStandingsForUsers(
  ctx: MutationCtx,
  kinds: ReadonlyArray<StandingsKind>,
  userIds: Iterable<Id<'users'>>,
  season: number,
) {
  const raceIds = await loadSeasonRaceIds(ctx, season);
  for (const userId of userIds) {
    for (const kind of kinds) {
      await upsertSeasonStanding(ctx, kind, userId, season, raceIds);
    }
  }
}
