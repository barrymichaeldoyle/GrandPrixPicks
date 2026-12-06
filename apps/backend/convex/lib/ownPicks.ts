import type { Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import {
  MAX_H2H_PREDICTIONS_PER_RACE,
  MAX_TOP5_PREDICTIONS_PER_RACE,
} from './pickLimits';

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

/** True when the player saved this pick, false when a default wrote it. */
export function isOwnPick(row: { source?: 'default' }): boolean {
  return row.source !== 'default';
}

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
    .take(MAX_TOP5_PREDICTIONS_PER_RACE);
  return rows.some(isOwnPick);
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
    .take(MAX_H2H_PREDICTIONS_PER_RACE);
  return rows.some(isOwnPick);
}

/** Whether the player has ever saved a Top 5. Stops at the first one. */
export async function hasEverPickedTop5(
  ctx: DbCtx,
  userId: Id<'users'>,
): Promise<boolean> {
  for await (const row of ctx.db
    .query('predictions')
    .withIndex('by_user', (q) => q.eq('userId', userId))) {
    if (isOwnPick(row)) {
      return true;
    }
  }
  return false;
}
