import type { WithoutSystemFields } from 'convex/server';

import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import type { SessionType } from '@grandprixpicks/shared/sessions';

/** Users or predictions per scoring batch mutation. */
export const SCORING_BATCH_SIZE = 20;

export type UniqueBatchState<T extends string> = {
  seen: Set<T>;
  batch: T[];
};

export function pushUniqueBatchItem<T extends string>(
  state: UniqueBatchState<T>,
  item: T,
  batchSize: number,
): T[] | null {
  if (state.seen.has(item)) {
    return null;
  }

  state.seen.add(item);
  state.batch.push(item);

  if (state.batch.length < batchSize) {
    return null;
  }

  const completed = state.batch;
  state.batch = [];
  return completed;
}

/**
 * Whether a publish should fire the "your results are in" email and push.
 *
 * Only a session's first publication announces it. Every republish (silent
 * correction, reconciliation against the official classification, or a
 * stewards' amendment, which notifies through its own path) must stay quiet.
 * Exported so the rule is pinned by a test: getting this wrong emails the
 * entire user base.
 */
export function shouldSuppressResultNotifications(args: {
  requested?: boolean;
  isRepublish: boolean;
}): boolean {
  return (args.requested ?? false) || args.isRepublish;
}

/**
 * Score a user's H2H picks for one session.
 *
 * A matchup with no published result is void — both drivers failed to start,
 * so there is no order to read — and drops out of the total rather than
 * counting against the player. That is what turns an 11-matchup weekend into
 * "9/10" instead of an unwinnable "9/11".
 */
export function summarizeH2HScore(
  predictions: Array<
    Pick<Doc<'h2hPredictions'>, 'matchupId' | 'predictedWinnerId'>
  >,
  h2hResultMap: Map<string, Id<'drivers'>>,
) {
  let correctPicks = 0;
  let totalPicks = 0;

  for (const prediction of predictions) {
    const actualWinner = h2hResultMap.get(prediction.matchupId.toString());
    if (!actualWinner) {
      continue;
    }
    totalPicks++;
    if (prediction.predictedWinnerId === actualWinner) {
      correctPicks++;
    }
  }

  return {
    correctPicks,
    totalPicks,
    points: correctPicks,
  };
}

type SessionScoreTable = 'scores' | 'h2hScores';

type SessionScoreKey = {
  userId: Id<'users'>;
  raceId: Id<'races'>;
  sessionType: SessionType;
};

type SessionScoreFields<T extends SessionScoreTable> = Omit<
  WithoutSystemFields<Doc<T>>,
  keyof SessionScoreKey | 'createdAt' | 'updatedAt'
>;

/**
 * Write one player's score for one session: patch the row if the session was
 * scored before (a republish), insert it otherwise. Shared by the Top 5
 * (`scores`) and H2H (`h2hScores`) fan-outs, whose rows are keyed the same.
 */
export async function upsertSessionScore<T extends SessionScoreTable>(
  ctx: MutationCtx,
  table: T,
  key: SessionScoreKey,
  fields: SessionScoreFields<T>,
  now: number,
) {
  const existing = await ctx.db
    .query(table as SessionScoreTable)
    .withIndex('by_user_race_session', (q) =>
      q
        .eq('userId', key.userId)
        .eq('raceId', key.raceId)
        .eq('sessionType', key.sessionType),
    )
    .unique();

  // The public signature ties `fields` to `table`; TypeScript cannot follow
  // that through a generic table name, hence the casts below.
  if (existing) {
    await ctx.db.patch(
      existing._id as Id<T>,
      {
        ...fields,
        updatedAt: now,
      } as unknown as Partial<Doc<T>>,
    );
    return;
  }
  await ctx.db.insert(table, {
    ...key,
    ...fields,
    createdAt: now,
    updatedAt: now,
  } as unknown as WithoutSystemFields<Doc<T>>);
}
