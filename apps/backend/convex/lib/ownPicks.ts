import type { Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';

/**
 * "Has this player picked?", counting only picks the player saved. A row with
 * `source: 'default'` was written at a lock from their default picks
 * (`defaultPicks.ts`) and is not them playing, so it must not satisfy a gate,
 * stop a nudge or start a follow-up reminder.
 *
 * Reads are bounded by what a weekend can hold, and filtered here rather than
 * with a database `.filter` (`check-convex-query-hygiene`).
 */

type DbCtx = Pick<QueryCtx, 'db'>;

/** A weekend holds at most four Top 5 rows per player. */
const MAX_TOP5_PER_RACE = 8;
/** One per duel per session; see `h2h.ts` `MAX_H2H_PREDICTIONS_PER_RACE`. */
const MAX_H2H_PER_RACE = 64;

export async function hasOwnTop5ForRace(
  ctx: DbCtx,
  userId: Id<'users'>,
  raceId: Id<'races'>,
): Promise<boolean> {
  const rows = await ctx.db
    .query('predictions')
    .withIndex('by_user_race_session', (q) =>
      q.eq('userId', userId).eq('raceId', raceId),
    )
    .take(MAX_TOP5_PER_RACE);
  return rows.some((row) => row.source !== 'default');
}

export async function hasOwnH2HForRace(
  ctx: DbCtx,
  userId: Id<'users'>,
  raceId: Id<'races'>,
): Promise<boolean> {
  const rows = await ctx.db
    .query('h2hPredictions')
    .withIndex('by_user_race_session', (q) =>
      q.eq('userId', userId).eq('raceId', raceId),
    )
    .take(MAX_H2H_PER_RACE);
  return rows.some((row) => row.source !== 'default');
}

/** Whether the player has ever saved a Top 5. Stops at the first one. */
export async function hasEverPickedTop5(
  ctx: DbCtx,
  userId: Id<'users'>,
): Promise<boolean> {
  for await (const row of ctx.db
    .query('predictions')
    .withIndex('by_user', (q) => q.eq('userId', userId))) {
    if (row.source !== 'default') {
      return true;
    }
  }
  return false;
}
