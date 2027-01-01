import { isFamilyPlayer, loadFamilyPlayerIds } from './lib/familyPlayers';
import { didParticipate } from '@grandprixpicks/shared/driverStatus';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';
import { query } from './_generated/server';
import {
  refreshResultNotificationPoints,
  upsertResultsNotification,
} from './inAppNotifications';
import { internalMutation, mutation } from './lib/standingsMutations';
import {
  getOrCreateViewer,
  getViewer,
  requireAdmin,
  requireViewer,
} from './lib/auth';
import type { Stint } from './lib/lineups';
import { coversRound, loadStintsForSeason, teamForRound } from './lib/lineups';
import {
  publishResultsCore,
  requireAmendmentSourceUrl,
  rollbackResultsCore,
} from './lib/publishResults';
import {
  pushUniqueBatchItem,
  SCORING_BATCH_SIZE,
  summarizeH2HScore,
  type UniqueBatchState,
  upsertSessionScore,
} from './lib/resultScoring';
import { scoreTopFive } from './lib/scoring';
import {
  type StandingsKind,
  upsertSeasonStandingsForUsers,
} from './lib/standings';
import { toUserIdentity } from './lib/userIdentity';
import { rankWithinRace } from './lib/weekendRank';
import { sessionTypeValidator } from './lib/validators';

type ScoreBreakdownItem = NonNullable<Doc<'scores'>['breakdown']>[number];

export const getMyScoreForRace = query({
  args: {
    raceId: v.id('races'),
    sessionType: v.optional(sessionTypeValidator),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const sessionType = args.sessionType ?? 'race';

    const score = await ctx.db
      .query('scores')
      .withIndex('by_user_race_session', (q) =>
        q
          .eq('userId', viewer._id)
          .eq('raceId', args.raceId)
          .eq('sessionType', sessionType),
      )
      .unique();

    if (!score) {
      return null;
    }

    // Enrich breakdown with driver names
    const enrichedBreakdown = score.breakdown
      ? await Promise.all(
          score.breakdown.map(async (item: ScoreBreakdownItem) => {
            const driver = await ctx.db.get(item.driverId);
            return {
              ...item,
              code: driver?.code ?? '???',
              displayName: driver?.displayName ?? 'Unknown',
            };
          }),
        )
      : null;

    return {
      ...score,
      enrichedBreakdown,
    };
  },
});

export const getMyWeekendScore = query({
  args: {
    raceId: v.id('races'),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const scores = await ctx.db
      .query('scores')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', viewer._id).eq('raceId', args.raceId),
      )
      .take(8);

    if (scores.length === 0) {
      return null;
    }

    let totalPoints = 0;
    for (const s of scores) {
      totalPoints += s.points;
    }

    const race = await ctx.db.get(args.raceId);
    const totalSessions = race?.hasSprint ? 4 : 2;

    return {
      totalPoints,
      scoredSessions: scores.length,
      totalSessions,
    };
  },
});

/** Per-session scores with enriched breakdown for WeekendPredictions / race detail. */
export const getMyScoresForRace = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    const scores = await ctx.db
      .query('scores')
      .withIndex('by_user_race_session', (q) =>
        q.eq('userId', viewer._id).eq('raceId', args.raceId),
      )
      .take(8);

    if (scores.length === 0) {
      return null;
    }

    const bySession: Record<
      SessionType,
      {
        points: number;
        enrichedBreakdown: Array<
          ScoreBreakdownItem & { code: string; displayName: string }
        >;
      } | null
    > = {
      quali: null,
      sprint_quali: null,
      sprint: null,
      race: null,
    };

    for (const score of scores) {
      const enrichedBreakdown = score.breakdown
        ? await Promise.all(
            score.breakdown.map(async (item: ScoreBreakdownItem) => {
              const driver = await ctx.db.get(item.driverId);
              return {
                ...item,
                code: driver?.code ?? '???',
                displayName: driver?.displayName ?? 'Unknown',
              };
            }),
          )
        : [];
      bySession[score.sessionType] = {
        points: score.points,
        enrichedBreakdown,
      };
    }

    return bySession;
  },
});

export const getResultForRace = query({
  args: {
    raceId: v.id('races'),
    sessionType: v.optional(sessionTypeValidator),
  },
  handler: async (ctx, args) => {
    const sessionType = args.sessionType ?? 'race';

    const result = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', sessionType),
      )
      .unique();

    if (!result) {
      return null;
    }

    // Round-scoped team colour. `drivers.team` is the driver's team *now*, so
    // reading it here paints a past result in the colours of a seat the driver
    // has since moved to, which is the one thing CLAUDE.md says never to do
    // with that field. Harmless until the first mid-season swap of a season,
    // and silently wrong on every earlier weekend after it.
    const race = await ctx.db.get(args.raceId);
    const stints = race
      ? await loadStintsForSeason(ctx, race.season)
      : new Map<string, Stint[]>();

    // Enrich classification with driver details. `status` is set only for
    // drivers who are not ranked finishers, so the UI can show DNF/DNS/DSQ
    // instead of implying they finished at their tail position.
    const statusByDriver = new Map(
      (result.driverStatuses ?? []).map((entry) => [
        entry.driverId,
        entry.status,
      ]),
    );
    // Official gaps (race, sprint) and lap times (qualifying), when OpenF1
    // has sent them. Display only.
    const timingByDriver = new Map(
      (result.timing ?? []).map((entry) => [entry.driverId, entry]),
    );
    const enrichedClassification = await Promise.all(
      result.classification.map(
        async (driverId: Id<'drivers'>, index: number) => {
          const driver = await ctx.db.get(driverId);
          const timing = timingByDriver.get(driverId);
          return {
            position: index + 1,
            driverId,
            code: driver?.code ?? '???',
            displayName: driver?.displayName ?? 'Unknown',
            number: driver?.number ?? null,
            team:
              (race ? teamForRound(stints, driverId, race.round) : null) ??
              driver?.team ??
              null,
            nationality: driver?.nationality ?? null,
            status: statusByDriver.get(driverId) ?? null,
            gapToLeaderSeconds: timing?.gapToLeaderSeconds ?? null,
            lapsDown: timing?.lapsDown ?? null,
            durationSeconds: timing?.durationSeconds ?? null,
            qualifyingSeconds: timing?.qualifyingSeconds ?? null,
          };
        },
      ),
    );

    const video = await ctx.db
      .query('raceVideos')
      .withIndex('by_race_kind', (q) =>
        q.eq('raceId', args.raceId).eq('kind', sessionType),
      )
      .unique();
    return {
      ...result,
      ...(video ? { highlightsVideoId: video.videoId } : {}),
      enrichedClassification,
    };
  },
});

/**
 * Where each driver finished in every session of the weekend that has a
 * result, in weekend order. Positions and statuses only, no driver details:
 * the H2H form guide already has both team-mates and reads them by id, so
 * this is one light subscription for every duel on the picker.
 */
export const getWeekendSessionPositions = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const results = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))
      .take(8);
    // Chronological on both weekend shapes: a regular weekend just has no
    // sprint rows.
    const order: Array<SessionType> = [
      'sprint_quali',
      'sprint',
      'quali',
      'race',
    ];
    return results
      .map((result) => {
        const statusByDriver = new Map(
          (result.driverStatuses ?? []).map((entry) => [
            entry.driverId,
            entry.status,
          ]),
        );
        return {
          sessionType: result.sessionType,
          entries: result.classification.map((driverId, index) => ({
            driverId,
            position: index + 1,
            status: statusByDriver.get(driverId) ?? null,
          })),
        };
      })
      .sort(
        (a, b) => order.indexOf(a.sessionType) - order.indexOf(b.sessionType),
      );
  },
});

// Get all available results for a race (for tabs)
export const getAllResultsForRace = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    // Query using prefix of compound index
    const results = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))
      .take(8);

    const sessionTypes: Array<SessionType> = [];

    for (const result of results) {
      if (!sessionTypes.includes(result.sessionType)) {
        sessionTypes.push(result.sessionType);
      }
    }

    // Sort in logical order: quali, sprint_quali, sprint, race
    const order: Array<SessionType> = [
      'quali',
      'sprint_quali',
      'sprint',
      'race',
    ];
    sessionTypes.sort((a, b) => order.indexOf(a) - order.indexOf(b));

    return sessionTypes;
  },
});

/** Top-5 actual classification per session for showing "actual result" next to picks (e.g. WeekendPredictions). */
export const getEnrichedTop5BySession = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      return {};
    }
    return await enrichedTop5BySession(ctx, race);
  },
});

async function enrichedTop5BySession(ctx: QueryCtx, race: Doc<'races'>) {
  {
    const results = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) => q.eq('raceId', race._id))
      .take(8);

    // Round-scoped, like the consensus table this renders beside. `drivers.team`
    // is the driver's team *now*, so reading it here painted a past result in
    // the colours of a seat the driver had since moved to: the one thing
    // CLAUDE.md says never to do with it. Harmless until the first mid-season
    // swap, and then silently wrong on every archived weekend before it.
    const stints = await loadStintsForSeason(ctx, race.season);

    const bySession: Partial<
      Record<
        SessionType,
        Array<{
          position: number;
          driverId: Id<'drivers'>;
          code: string;
          displayName: string;
          number: number | null;
          team: string | null;
          nationality: string | null;
        }>
      >
    > = {};

    for (const result of results) {
      const top5 = result.classification.slice(0, 5);
      const enriched = await Promise.all(
        top5.map(async (driverId: Id<'drivers'>, index: number) => {
          const driver = await ctx.db.get(driverId);
          return {
            position: index + 1,
            driverId,
            code: driver?.code ?? '???',
            displayName: driver?.displayName ?? 'Unknown',
            number: driver?.number ?? null,
            team:
              teamForRound(stints, driverId, race.round) ??
              driver?.team ??
              null,
            nationality: driver?.nationality ?? null,
          };
        }),
      );
      bySession[result.sessionType] = enriched;
    }

    return bySession;
  }
}

/**
 * The same top fives, resolved from a slug instead of an id.
 *
 * Editorial write-up routes know their race by slug and nothing else. Asking
 * for the id first and the results second would put their archive behind a
 * second round trip, and the archive is the half of a finished write-up that a
 * crawler is there to read, so it has to arrive in the first wave.
 *
 * Empty for an unknown slug and for a weekend with nothing published, which is
 * the same answer the id-keyed query gives and lets a preview page call it
 * unconditionally.
 */
export const getEnrichedTop5BySessionForRaceSlug = query({
  args: { raceSlug: v.string() },
  handler: async (ctx, args) => {
    const race = await ctx.db
      .query('races')
      .withIndex('by_slug', (q) => q.eq('slug', args.raceSlug))
      .unique();
    if (!race) {
      return {};
    }
    return await enrichedTop5BySession(ctx, race);
  },
});

/** Rank the authenticated user among all players for a specific race weekend. */
export const getRaceRank = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    return await rankWithinRace(ctx, args.raceId, viewer._id);
  },
});

// ============ Admin publish (lightweight) ============

export const adminPublishResults = mutation({
  args: {
    raceId: v.id('races'),
    classification: v.array(v.id('drivers')),
    sessionType: v.optional(sessionTypeValidator),
    // Optional list of drivers who did not classify (DNF/DSQ, etc.)
    dnfDriverIds: v.optional(v.array(v.id('drivers'))),
    driverStatuses: v.optional(
      v.array(
        v.object({
          driverId: v.id('drivers'),
          status: v.union(
            v.literal('dnf'),
            v.literal('dns'),
            v.literal('dsq'),
            v.literal('nc'),
          ),
        }),
      ),
    ),
    suppressNotifications: v.optional(v.boolean()),
    // Marks a republish as an official amendment and notifies players.
    // Omit for silent corrections of data-entry mistakes.
    amendmentNote: v.optional(v.string()),
    // The FIA decision document, linked beside the note on the race page.
    amendmentSourceUrl: v.optional(v.string()),
    // Stop reconciling this session against the official feed. For the rare
    // case where the feed is wrong and the hand-entered order should stand.
    pauseRecheck: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    requireAdmin(viewer);
    const { pauseRecheck, ...rest } = args;
    return publishResultsCore(ctx, {
      ...rest,
      enforceSessionOrder: true,
      recheckSchedule: pauseRecheck ? 'pause' : 'restart',
    });
  },
});

/**
 * CLI/dashboard only — not callable from the public Convex API.
 * Run via: npx convex run results:emergencyPublishResults '{...}'
 */
export const emergencyPublishResults = internalMutation({
  args: {
    raceId: v.id('races'),
    classification: v.array(v.id('drivers')),
    sessionType: v.optional(sessionTypeValidator),
    dnfDriverIds: v.optional(v.array(v.id('drivers'))),
    suppressNotifications: v.optional(v.boolean()),
    amendmentNote: v.optional(v.string()),
    amendmentSourceUrl: v.optional(v.string()),
    suppressFeedAmendment: v.optional(v.boolean()),
    // Same escape hatch as the admin form's "Stop auto-reconciling", which the
    // CLI had no way to reach. An amendment that lands before the official
    // feed catches up needs it: without a pause the next reconciliation pass
    // reads the stale feed, reverts the amendment, and — because the change is
    // points-affecting — notifies everyone a second time.
    pauseRecheck: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { pauseRecheck, ...rest } = args;
    return publishResultsCore(ctx, {
      ...rest,
      ...(pauseRecheck ? { recheckSchedule: 'pause' as const } : {}),
    });
  },
});

/**
 * Remove a mistaken operational amendment from public result surfaces after
 * its correction notices have been sent. The already delivered in-app/push
 * records retain their explanation; scores and classification stay intact.
 */
export const emergencyClearOperationalAmendment = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    expectedAmendmentNote: v.string(),
  },
  returns: v.object({ cleared: v.boolean() }),
  handler: async (ctx, args) => {
    const result = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();
    if (!result) {
      throw new Error('Result not found');
    }
    if (result.amendmentNote !== args.expectedAmendmentNote) {
      throw new Error('Result amendment note changed; review before clearing');
    }
    if (result.amendmentNotificationPending) {
      throw new Error('Amendment notifications are still pending');
    }
    await ctx.db.patch(result._id, {
      amendedAt: undefined,
      amendmentNote: undefined,
      amendmentSourceUrl: undefined,
      amendmentNotificationPending: undefined,
    });
    return { cleared: true };
  },
});

/**
 * OpenF1 fallback only. Manual publication always wins: the existing-result
 * check and insert happen in this same transaction.
 */
export const autoPublishResults = internalMutation({
  args: {
    raceId: v.id('races'),
    classification: v.array(v.id('drivers')),
    sessionType: sessionTypeValidator,
    dnfDriverIds: v.array(v.id('drivers')),
    driverStatuses: v.optional(
      v.array(
        v.object({
          driverId: v.id('drivers'),
          status: v.union(
            v.literal('dnf'),
            v.literal('dns'),
            v.literal('dsq'),
            v.literal('nc'),
          ),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();

    if (existing) {
      return { status: 'already_published' as const };
    }

    await publishResultsCore(ctx, {
      ...args,
      enforceSessionOrder: true,
    });
    return { status: 'published' as const };
  },
});

export const adminRollbackResults = mutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    restoreRaceStatus: v.optional(
      v.union(
        v.literal('upcoming'),
        v.literal('locked'),
        v.literal('finished'),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    requireAdmin(viewer);
    return rollbackResultsCore(ctx, args);
  },
});

/**
 * CLI/dashboard only — not callable from the public Convex API.
 * Run via: npx convex run results:emergencyRollbackResults '{...}'
 */
export const emergencyRollbackResults = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    restoreRaceStatus: v.optional(
      v.union(
        v.literal('upcoming'),
        v.literal('locked'),
        v.literal('finished'),
      ),
    ),
  },
  handler: async (ctx, args) => rollbackResultsCore(ctx, args),
});

/**
 * CLI/dashboard only — not callable from the public Convex API.
 * Fixes a result that was published under the wrong session: rolls back the
 * `fromSession` result (and its scores/H2H/standings/feed) and republishes the
 * exact same classification under `toSession`. By default it reuses the
 * classification already entered; pass `classification` to override it.
 *
 * Run via:
 *   scripts/gpp.mjs run --prod results:emergencyMoveResultToSession \
 *     '{"raceId":"...","fromSession":"race","toSession":"quali","restoreRaceStatus":"locked"}'
 */
export const emergencyMoveResultToSession = internalMutation({
  args: {
    raceId: v.id('races'),
    fromSession: sessionTypeValidator,
    toSession: sessionTypeValidator,
    // Race status to restore when fromSession is 'race' (it was flipped to
    // 'finished' by the bad publish). Ignored for non-race fromSession.
    restoreRaceStatus: v.optional(
      v.union(
        v.literal('upcoming'),
        v.literal('locked'),
        v.literal('finished'),
      ),
    ),
    // Optional override; defaults to the classification already on fromSession.
    classification: v.optional(v.array(v.id('drivers'))),
    dnfDriverIds: v.optional(v.array(v.id('drivers'))),
    suppressNotifications: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (args.fromSession === args.toSession) {
      throw new Error('fromSession and toSession must differ');
    }

    const existing = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.fromSession),
      )
      .unique();

    if (!existing) {
      throw new Error(`No result found for session "${args.fromSession}"`);
    }

    // Capture the entered data before the rollback deletes the row.
    const classification = args.classification ?? existing.classification;
    const dnfDriverIds = args.dnfDriverIds ?? existing.dnfDriverIds;

    const rollback = await rollbackResultsCore(ctx, {
      raceId: args.raceId,
      sessionType: args.fromSession,
      restoreRaceStatus: args.restoreRaceStatus,
    });

    const publish = await publishResultsCore(ctx, {
      raceId: args.raceId,
      sessionType: args.toSession,
      classification,
      dnfDriverIds,
      suppressNotifications: args.suppressNotifications,
    });

    return {
      ok: true,
      movedFrom: args.fromSession,
      movedTo: args.toSession,
      classificationLength: classification.length,
      rollback,
      publish,
    };
  },
});

/**
 * CLI/dashboard only — not callable from the public Convex API.
 *
 * Rewords an amendment that has already been published, without republishing
 * the result.
 *
 * The note is denormalised into the feed and the bell at publish time, so the
 * same sentence exists in three places and a correction has to reach all of
 * them or the surfaces disagree about what happened.
 *
 * There was no way to do this before, and the obvious substitute is wrong:
 * republishing the identical classification with new prose re-arms
 * `amendmentNotificationPending`, so every player gets a second push and a
 * second bell for a ruling they were already told about. That is the spam this
 * codebase already learned about once.
 *
 * What it deliberately does not touch:
 *
 * - `amendedAt` — the amendment happened when it happened. Rewriting the
 *   sentence is not a new decision, and the race page dates the banner from it.
 * - `updatedAt` — the standings read `max(publishedAt, updatedAt)` for their
 *   "Last updated" line (see `resultChangedAt`). No points moved here, so the
 *   championship must not claim to have changed.
 * - `notificationsSent` / `amendmentNotificationPending` — nobody is notified.
 * - the classification, and therefore every score derived from it.
 *
 * Refuses a session with no amendment on it: this corrects the record of a
 * decision, it cannot invent one. Use `adminPublishResults` for that.
 *
 * Also sets the FIA decision link (`amendmentSourceUrl`), which is how an
 * amendment published before the decision was posted gets one. Omit it to
 * keep the current link; pass "" to remove it.
 *
 * Run via:
 *   scripts/gpp.mjs run --prod results:emergencyReviseAmendmentNote \
 *     '{"raceId":"...","sessionType":"race","amendmentNote":"...","amendmentSourceUrl":"https://www.fia.com/..."}'
 */
export const emergencyReviseAmendmentNote = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    amendmentNote: v.string(),
    amendmentSourceUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const amendmentNote = args.amendmentNote.trim();
    if (!amendmentNote) {
      throw new Error('amendmentNote must not be empty');
    }

    const result = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();

    if (!result) {
      throw new Error(`No result found for session "${args.sessionType}"`);
    }
    if (!result.amendedAt || !result.amendmentNote) {
      throw new Error(
        `Session "${args.sessionType}" has no published amendment to reword`,
      );
    }

    const previousNote = result.amendmentNote;
    const sourceUrlPatch =
      args.amendmentSourceUrl === undefined
        ? {}
        : {
            amendmentSourceUrl: requireAmendmentSourceUrl(
              args.amendmentSourceUrl,
            ),
          };
    await ctx.db.patch(result._id, { amendmentNote, ...sourceUrlPatch });

    // Only `results_amended` rows carry the note. A `score_published` event for
    // the same session belongs to a player whose points did not move, and it
    // never showed the sentence in the first place.
    //
    // Bounded: one page of each table here, the rest in scheduled
    // continuations, so a session with a large field cannot push this past
    // the transaction limits.
    const feed = await reviseAmendmentNotePage(ctx, {
      raceId: args.raceId,
      sessionType: args.sessionType,
      amendmentNote,
      table: 'feedEvents',
      afterCreationTime: null,
    });
    const notifications = await reviseAmendmentNotePage(ctx, {
      raceId: args.raceId,
      sessionType: args.sessionType,
      amendmentNote,
      table: 'inAppNotifications',
      afterCreationTime: null,
    });
    const feedEventsUpdated = feed.updated;
    const notificationsUpdated = notifications.updated;

    return {
      ok: true,
      previousNote,
      amendmentNote,
      amendmentSourceUrl:
        'amendmentSourceUrl' in sourceUrlPatch
          ? sourceUrlPatch.amendmentSourceUrl
          : result.amendmentSourceUrl,
      // Counts cover the first page of each table. When true, the rest are
      // being reworded by `reviseAmendmentNoteBatch` in the background.
      feedEventsUpdated,
      notificationsUpdated,
      continuesInBackground: feed.continued || notifications.continued,
    };
  },
});

/** Rows reworded per transaction by `emergencyReviseAmendmentNote`. */
const AMENDMENT_NOTE_PAGE_SIZE = 200;

/** Longer than every scoring and standings batch of a session takes. */
const ACCESSORY_SETTLE_DELAY_MS = 2 * 60 * 1000;

type AmendmentNotePage = {
  raceId: Id<'races'>;
  sessionType: SessionType;
  amendmentNote: string;
  table: 'feedEvents' | 'inAppNotifications';
  afterCreationTime: number | null;
};

/**
 * Reword one page of a session's denormalised amendment notes, walking the
 * session's rows in creation order, and schedule the next page if there is
 * one. Returns how many rows on this page carried the note.
 */
async function reviseAmendmentNotePage(
  ctx: MutationCtx,
  args: AmendmentNotePage,
): Promise<{ updated: number; continued: boolean }> {
  const after = args.afterCreationTime;
  const rows =
    args.table === 'feedEvents'
      ? await ctx.db
          .query('feedEvents')
          .withIndex('by_race_session', (q) => {
            const session = q
              .eq('raceId', args.raceId)
              .eq('sessionType', args.sessionType);
            return after === null
              ? session
              : session.gt('_creationTime', after);
          })
          .take(AMENDMENT_NOTE_PAGE_SIZE)
      : await ctx.db
          .query('inAppNotifications')
          .withIndex('by_raceId_and_sessionType', (q) => {
            const session = q
              .eq('raceId', args.raceId)
              .eq('sessionType', args.sessionType);
            return after === null
              ? session
              : session.gt('_creationTime', after);
          })
          .take(AMENDMENT_NOTE_PAGE_SIZE);

  let updated = 0;
  for (const row of rows) {
    if (row.amendmentNote === undefined) {
      continue;
    }
    await ctx.db.patch(row._id, { amendmentNote: args.amendmentNote });
    updated += 1;
  }

  const last = rows.at(-1);
  if (rows.length < AMENDMENT_NOTE_PAGE_SIZE || !last) {
    return { updated, continued: false };
  }
  await ctx.scheduler.runAfter(0, internal.results.reviseAmendmentNoteBatch, {
    ...args,
    afterCreationTime: last._creationTime,
  });
  return { updated, continued: true };
}

/**
 * Continuation of `emergencyReviseAmendmentNote` for sessions with more rows
 * than one page. Stops if the note has been reworded again since it was
 * scheduled, so a stale page can never overwrite a newer sentence.
 */
export const reviseAmendmentNoteBatch = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    amendmentNote: v.string(),
    table: v.union(v.literal('feedEvents'), v.literal('inAppNotifications')),
    afterCreationTime: v.union(v.number(), v.null()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const result = await ctx.db
      .query('results')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )
      .unique();
    if (result?.amendmentNote !== args.amendmentNote) {
      return null;
    }
    await reviseAmendmentNotePage(ctx, args);
    return null;
  },
});

// ============ Top-5 scoring fan-out ============

export const scoreTopFiveForSession = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    classification: v.array(v.id('drivers')),
    season: v.number(),
    resultId: v.id('results'),
    suppressNotifications: v.optional(v.boolean()),
    suppressFeedAmendment: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const suppressNotifications = args.suppressNotifications ?? false;
    function scheduleBatch(predictionIds: Array<Id<'predictions'>>) {
      return ctx.scheduler.runAfter(0, internal.results.scoreTopFiveBatch, {
        predictionIds,
        classification: args.classification,
        raceId: args.raceId,
        sessionType: args.sessionType,
        season: args.season,
        resultId: args.resultId,
        suppressNotifications,
        suppressFeedAmendment: args.suppressFeedAmendment,
      });
    }

    let hasPredictions = false;
    let batch: Id<'predictions'>[] = [];

    for await (const prediction of ctx.db
      .query('predictions')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      hasPredictions = true;
      batch.push(prediction._id);

      if (batch.length < SCORING_BATCH_SIZE) {
        continue;
      }

      await scheduleBatch(batch);
      batch = [];
    }

    if (!hasPredictions) {
      // No predictions to score — mark complete immediately
      await ctx.scheduler.runAfter(0, internal.results.checkScoringComplete, {
        resultId: args.resultId,
        raceId: args.raceId,
        sessionType: args.sessionType,
        suppressNotifications,
        suppressFeedAmendment: args.suppressFeedAmendment,
      });
      return;
    }

    if (batch.length > 0) {
      await scheduleBatch(batch);
    }
  },
});

export const scoreTopFiveBatch = internalMutation({
  args: {
    predictionIds: v.array(v.id('predictions')),
    classification: v.array(v.id('drivers')),
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    season: v.number(),
    resultId: v.id('results'),
    suppressNotifications: v.optional(v.boolean()),
    suppressFeedAmendment: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Reads first and in parallel: every prediction, then each distinct
    // player once for the names denormalised onto their score row.
    const predictions = (
      await Promise.all(args.predictionIds.map((id) => ctx.db.get(id)))
    ).filter((pred): pred is Doc<'predictions'> => pred !== null);
    const userIds = [...new Set(predictions.map((pred) => pred.userId))];
    const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));
    const userById = new Map(userIds.map((id, index) => [id, users[index]]));

    // Writes stay sequential and in batch order, so two rows for one player
    // could never race each other into a duplicate score.
    for (const pred of predictions) {
      const { total, breakdown } = scoreTopFive({
        picks: pred.picks,
        classification: args.classification,
      });
      await upsertSessionScore(
        ctx,
        'scores',
        {
          userId: pred.userId,
          raceId: args.raceId,
          sessionType: args.sessionType,
        },
        {
          points: total,
          breakdown,
          ...toUserIdentity(userById.get(pred.userId)),
          familyPlayer: isFamilyPlayer(userById.get(pred.userId))
            ? true
            : undefined,
        },
        now,
      );
    }

    // Schedule standings update for users in this batch
    if (userIds.length > 0) {
      await ctx.scheduler.runAfter(0, internal.results.updateStandingsBatch, {
        userIds,
        season: args.season,
      });
    }

    // Check if all scoring is complete
    await ctx.scheduler.runAfter(0, internal.results.checkScoringComplete, {
      resultId: args.resultId,
      raceId: args.raceId,
      sessionType: args.sessionType,
      suppressNotifications: args.suppressNotifications ?? false,
      suppressFeedAmendment: args.suppressFeedAmendment,
    });
  },
});

const standingsBatchArgs = {
  userIds: v.array(v.id('users')),
  season: v.number(),
};

/** Season standings for a batch of players, counting only `season`'s races. */
function updateStandingsBatchHandler(kind: StandingsKind) {
  return async (
    ctx: MutationCtx,
    args: { userIds: Array<Id<'users'>>; season: number },
  ) => {
    await upsertSeasonStandingsForUsers(ctx, [kind], args.userIds, args.season);
  };
}

export const updateStandingsBatch = internalMutation({
  args: standingsBatchArgs,
  handler: updateStandingsBatchHandler('top5'),
});

// ============ H2H scoring fan-out ============

export const scoreH2HForSession = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    classification: v.array(v.id('drivers')),
    season: v.number(),
    resultId: v.id('results'),
    suppressNotifications: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Build position map from classification
    const classificationPosition = new Map<Id<'drivers'>, number>();
    for (let i = 0; i < args.classification.length; i++) {
      classificationPosition.set(args.classification[i], i + 1);
    }

    // A driver who retired still classifies in a definite order, so a DNF
    // matchup is scored normally. A driver who never started has no result at
    // all, so a matchup where neither started is void.
    const resultDoc = await ctx.db.get(args.resultId);
    const statusByDriver = new Map(
      (resultDoc?.driverStatuses ?? []).map((entry) => [
        entry.driverId,
        entry.status,
      ]),
    );

    // Determine H2H winner for each matchup and upsert h2hResults
    // (bounded by team count ~10, fine in one transaction).
    //
    // Only the pairings that raced this round: a retired pairing has a driver
    // who was not in the car, so it would be "won" by whichever of the two
    // happened to appear in the classification and would credit players for a
    // duel that never took place.
    const raceDoc = await ctx.db.get(args.raceId);
    for await (const matchup of ctx.db
      .query('h2hMatchups')
      .withIndex('by_season', (q) => q.eq('season', args.season))) {
      if (raceDoc && !coversRound(matchup, raceDoc.round)) {
        continue;
      }
      const pos1 = classificationPosition.get(matchup.driver1Id);
      const pos2 = classificationPosition.get(matchup.driver2Id);
      const bothMissedTheStart =
        !didParticipate(statusByDriver.get(matchup.driver1Id)) &&
        !didParticipate(statusByDriver.get(matchup.driver2Id));

      let winnerId: Id<'drivers'> | null = null;
      if (bothMissedTheStart) {
        winnerId = null;
      } else if (pos1 !== undefined && pos2 !== undefined) {
        winnerId = pos1 < pos2 ? matchup.driver1Id : matchup.driver2Id;
      } else if (pos1 !== undefined) {
        winnerId = matchup.driver1Id;
      } else if (pos2 !== undefined) {
        winnerId = matchup.driver2Id;
      }

      const existingH2HResult = await ctx.db
        .query('h2hResults')
        .withIndex('by_race_session_matchup', (q) =>
          q
            .eq('raceId', args.raceId)
            .eq('sessionType', args.sessionType)
            .eq('matchupId', matchup._id),
        )
        .unique();

      if (!winnerId) {
        // A rescore can void a matchup that previously had a winner (e.g. an
        // amendment reclassifies a driver as a non-starter). Drop the stale
        // result so it stops counting towards anyone's total.
        if (existingH2HResult) {
          await ctx.db.delete(existingH2HResult._id);
        }
        continue;
      }

      if (existingH2HResult) {
        await ctx.db.patch(existingH2HResult._id, {
          winnerId,
          publishedAt: now,
        });
      } else {
        await ctx.db.insert('h2hResults', {
          raceId: args.raceId,
          sessionType: args.sessionType,
          matchupId: matchup._id,
          winnerId,
          publishedAt: now,
        });
      }
    }

    // Now batch H2H scoring by user. Each user's full session score is
    // recomputed in one batch, avoiding parallel writes to the same score row.
    const userBatchState: UniqueBatchState<Id<'users'>> = {
      seen: new Set(),
      batch: [],
    };
    for await (const prediction of ctx.db
      .query('h2hPredictions')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      const batch = pushUniqueBatchItem(
        userBatchState,
        prediction.userId,
        SCORING_BATCH_SIZE,
      );

      if (batch) {
        await ctx.scheduler.runAfter(0, internal.results.scoreH2HBatch, {
          userIds: batch,
          raceId: args.raceId,
          sessionType: args.sessionType,
          season: args.season,
          suppressNotifications: args.suppressNotifications,
        });
      }
    }

    if (userBatchState.seen.size === 0) {
      return;
    }

    if (userBatchState.batch.length > 0) {
      await ctx.scheduler.runAfter(0, internal.results.scoreH2HBatch, {
        userIds: userBatchState.batch,
        raceId: args.raceId,
        sessionType: args.sessionType,
        season: args.season,
        suppressNotifications: args.suppressNotifications,
      });
    }
  },
});

export const scoreH2HBatch = internalMutation({
  args: {
    userIds: v.array(v.id('users')),
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    season: v.number(),
    suppressNotifications: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Load H2H results for this session
    async function loadResultMap() {
      const map = new Map<string, Id<'drivers'>>();
      for await (const result of ctx.db
        .query('h2hResults')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
        )) {
        map.set(result.matchupId.toString(), result.winnerId);
      }
      return map;
    }

    // Each player's duel picks, and whether they made a Top 5 for the
    // session. Pure reads, so every player in the batch is read in parallel.
    async function loadPlayer(userId: Id<'users'>) {
      const predictions: Array<
        Pick<Doc<'h2hPredictions'>, 'matchupId' | 'predictedWinnerId'>
      > = [];
      for await (const prediction of ctx.db
        .query('h2hPredictions')
        .withIndex('by_user_race_session', (q) =>
          q
            .eq('userId', userId)
            .eq('raceId', args.raceId)
            .eq('sessionType', args.sessionType),
        )) {
        predictions.push(prediction);
      }
      const madeTopFive = await ctx.db
        .query('predictions')
        .withIndex('by_user_race_session', (q) =>
          q
            .eq('userId', userId)
            .eq('raceId', args.raceId)
            .eq('sessionType', args.sessionType),
        )
        .first();
      return { userId, predictions, madeTopFive: madeTopFive !== null };
    }

    const [race, h2hResultMap, players, familyPlayerIds] = await Promise.all([
      ctx.db.get(args.raceId),
      loadResultMap(),
      Promise.all(args.userIds.map(loadPlayer)),
      loadFamilyPlayerIds(ctx, args.userIds),
    ]);

    const userIds = new Set<Id<'users'>>();

    // Writes and notices stay sequential, in batch order: the notice reads
    // the score row written just before it.
    for (const { userId, predictions, madeTopFive } of players) {
      userIds.add(userId);

      const { correctPicks, totalPicks, points } = summarizeH2HScore(
        predictions,
        h2hResultMap,
      );
      await upsertSessionScore(
        ctx,
        'h2hScores',
        { userId, raceId: args.raceId, sessionType: args.sessionType },
        {
          points,
          correctPicks,
          totalPicks,
          familyPlayer: familyPlayerIds.has(userId) ? true : undefined,
        },
        now,
      );

      // A player with no Top 5 for this session gets no notice from the Top 5
      // path (it walks Top 5 scores), so the duel score raises it here. On a
      // republish this stays quiet like every other notice.
      if (!madeTopFive && !args.suppressNotifications && race) {
        await upsertResultsNotification(ctx, {
          userId,
          raceId: args.raceId,
          sessionType: args.sessionType,
          raceName: race.name,
          raceSlug: race.slug,
        });
      } else {
        // Duels are scored in their own mutation, so the Top 5's results
        // notification may already exist with only half the session in it.
        await refreshResultNotificationPoints(
          ctx,
          userId,
          args.raceId,
          args.sessionType,
        );
      }
    }

    // Schedule H2H standings update for users in this batch
    if (userIds.size > 0) {
      await ctx.scheduler.runAfter(
        0,
        internal.results.updateH2HStandingsBatch,
        {
          userIds: [...userIds],
          season: args.season,
        },
      );
    }
  },
});

export const updateH2HStandingsBatch = internalMutation({
  args: standingsBatchArgs,
  handler: updateStandingsBatchHandler('h2h'),
});

// ============ Scoring completion check ============

export const checkScoringComplete = internalMutation({
  args: {
    resultId: v.id('results'),
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    suppressNotifications: v.optional(v.boolean()),
    suppressFeedAmendment: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    // Check if all predictions for this session have been scored
    for await (const pred of ctx.db
      .query('predictions')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      const score = await ctx.db
        .query('scores')
        .withIndex('by_user_race_session', (q) =>
          q
            .eq('userId', pred.userId)
            .eq('raceId', args.raceId)
            .eq('sessionType', args.sessionType),
        )
        .unique();

      if (!score) {
        // Not all scored yet
        return;
      }
    }

    // All predictions scored — mark result as complete
    const result = await ctx.db.get(args.resultId);
    if (result && result.scoringStatus !== 'complete') {
      await ctx.db.patch(args.resultId, {
        scoringStatus: 'complete',
        updatedAt: Date.now(),
      });

      // Write activity feed events for this session's scores. On an official
      // amendment the note travels with it so players whose points moved get a
      // "results amended" event rather than a silent points change.
      const pendingAmendmentNote =
        result.amendmentNotificationPending && !args.suppressFeedAmendment
          ? result.amendmentNote
          : undefined;
      await ctx.scheduler.runAfter(0, internal.feed.writeFeedEventsForSession, {
        raceId: args.raceId,
        sessionType: args.sessionType,
        amendmentNote: pendingAmendmentNote,
        suppressNotifications: args.suppressNotifications,
      });

      // What players wear. Delayed so team-mate scores and standings, which are
      // written by their own mutations, are in before the weekend is judged.
      await ctx.scheduler.runAfter(
        ACCESSORY_SETTLE_DELAY_MS,
        internal.accessories.settleRace,
        { raceId: args.raceId, silent: args.suppressNotifications ?? false },
      );

      // The "picks are locked" notice is superseded by the result. Clearing is
      // delete-only, so it runs even on a silent rescore.
      await ctx.scheduler.runAfter(
        0,
        internal.inAppNotifications.clearSessionLockedNotifications,
        { raceId: args.raceId, sessionType: args.sessionType },
      );

      // Check for streak milestones (race sessions only)
      if (args.sessionType === 'race') {
        const raceDoc = await ctx.db.get(args.raceId);
        if (raceDoc) {
          await ctx.scheduler.runAfter(
            0,
            internal.feed.writeStreakEventsForRaceSession,
            { raceId: args.raceId, season: raceDoc.season },
          );
        }
      }

      if (!args.suppressNotifications && !result.notificationsSent) {
        await ctx.db.patch(args.resultId, { notificationsSent: true });

        // Schedule result notification emails (30s delay for standings to settle)
        await ctx.scheduler.runAfter(
          30_000,
          internal.notifications.sendResultEmailsForSession,
          { raceId: args.raceId, sessionType: args.sessionType },
        );

        // Schedule push notifications for results
        await ctx.scheduler.runAfter(
          30_000,
          internal.push.sendPushResultsForSession,
          { raceId: args.raceId, sessionType: args.sessionType },
        );
      }

      // Official amendment: now that rescoring is done (so points users see
      // are the corrected ones), tell everyone who predicted this session.
      if (result.amendmentNotificationPending && result.amendmentNote) {
        await ctx.db.patch(args.resultId, {
          amendmentNotificationPending: false,
        });
        await ctx.scheduler.runAfter(
          0,
          internal.inAppNotifications.notifyResultsAmended,
          {
            raceId: args.raceId,
            sessionType: args.sessionType,
            amendmentNote: result.amendmentNote,
          },
        );
        await ctx.scheduler.runAfter(
          0,
          internal.push.sendPushResultsForSession,
          {
            raceId: args.raceId,
            sessionType: args.sessionType,
            amendmentAt: result.amendedAt ?? Date.now(),
            amendmentNote: result.amendmentNote,
          },
        );
      }
    }
  },
});
