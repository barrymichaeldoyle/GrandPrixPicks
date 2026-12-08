import { parseAmendmentSourceUrl } from '@grandprixpicks/shared/amendmentSource';
import type { DriverStatus } from '@grandprixpicks/shared/driverStatus';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import {
  getMissingEarlierSessions,
  getSessionsForWeekend,
  SESSION_LABELS_FULL,
} from '@grandprixpicks/shared/sessions';

import { internal } from '../_generated/api';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import { nextRecheckAt } from './recheckSchedule';
import { shouldSuppressResultNotifications } from './resultScoring';
import { upsertSeasonStandingsForUsers } from './standings';

/**
 * Publish and roll back session results. The registered entry points live in
 * `results.ts`; these cores are shared between the admin form, the emergency
 * CLI mutations, the OpenF1 auto-publish and the reconciliation re-check.
 *
 * Callers must pass a ctx from `lib/standingsMutations` so the constructor
 * points cache is invalidated by the `results`/`races` writes made here.
 */

export async function rollbackResultsCore(
  ctx: MutationCtx,
  args: {
    raceId: Id<'races'>;
    sessionType: SessionType;
    restoreRaceStatus?: 'upcoming' | 'locked' | 'finished';
  },
) {
  const race = await ctx.db.get(args.raceId);
  if (!race) {
    throw new Error('Race not found');
  }

  const season = race.season;
  const affectedUserIds = new Set<Id<'users'>>();
  let deletedTop5Scores = 0;
  let deletedH2HScores = 0;
  let deletedH2HResults = 0;

  for await (const score of ctx.db
    .query('scores')
    .withIndex('by_race_session', (q) =>
      q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
    )) {
    affectedUserIds.add(score.userId);
    await ctx.db.delete(score._id);
    deletedTop5Scores += 1;
  }

  for await (const score of ctx.db
    .query('h2hScores')
    .withIndex('by_race_session', (q) =>
      q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
    )) {
    affectedUserIds.add(score.userId);
    await ctx.db.delete(score._id);
    deletedH2HScores += 1;
  }

  for await (const result of ctx.db
    .query('h2hResults')
    .withIndex('by_race_session', (q) =>
      q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
    )) {
    await ctx.db.delete(result._id);
    deletedH2HResults += 1;
  }

  const result = await ctx.db
    .query('results')
    .withIndex('by_race_session', (q) =>
      q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
    )
    .unique();
  if (result) {
    await ctx.db.delete(result._id);
  }

  if (args.sessionType === 'race' && args.restoreRaceStatus) {
    await ctx.db.patch(args.raceId, {
      status: args.restoreRaceStatus,
      updatedAt: Date.now(),
    });
  }

  // Clean up feed events for this session
  await ctx.scheduler.runAfter(0, internal.feed.deleteFeedEventsForSession, {
    raceId: args.raceId,
    sessionType: args.sessionType,
  });

  await upsertSeasonStandingsForUsers(
    ctx,
    ['top5', 'h2h'],
    affectedUserIds,
    season,
  );

  return {
    ok: true,
    deleted: {
      result: result ? 1 : 0,
      top5Scores: deletedTop5Scores,
      h2hResults: deletedH2HResults,
      h2hScores: deletedH2HScores,
    },
    raceStatus:
      args.sessionType === 'race'
        ? (args.restoreRaceStatus ?? race.status)
        : race.status,
  };
}

/** Blank means no link; anything else must be an https fia.com URL. */
export function requireAmendmentSourceUrl(value: string | undefined) {
  if (value === undefined || value.trim() === '') {
    return undefined;
  }
  const url = parseAmendmentSourceUrl(value);
  if (!url) {
    throw new Error('The FIA decision link must be an https fia.com URL');
  }
  return url;
}

/** Keep a driver's known status (DNS/DSQ) when an admin re-ticks them as DNF. */
function existingStatusFor(
  existing: Doc<'results'> | null,
  driverId: Id<'drivers'>,
): DriverStatus | undefined {
  return existing?.driverStatuses?.find((entry) => entry.driverId === driverId)
    ?.status;
}

export async function publishResultsCore(
  ctx: MutationCtx,
  args: {
    raceId: Id<'races'>;
    classification: Array<Id<'drivers'>>;
    sessionType?: SessionType;
    dnfDriverIds?: Array<Id<'drivers'>>;
    driverStatuses?: Array<{ driverId: Id<'drivers'>; status: DriverStatus }>;
    suppressNotifications?: boolean;
    // Controls the automatic reconciliation passes against the official
    // classification (see lib/recheckSchedule):
    //   restart — begin the pass schedule from now (default)
    //   keep    — leave the stored schedule alone; used by the re-check itself
    //   pause   — stop reconciling, for an admin who has entered results by
    //             hand and does not want the feed overwriting them
    recheckSchedule?: 'restart' | 'keep' | 'pause';
    // When set, this republish is an official amendment (stewards' decision
    // etc.): the result is stamped with the note and, once rescoring
    // completes, everyone who predicted the session gets a results_amended
    // notification. Republishing without a note is a silent correction.
    amendmentNote?: string;
    // The FIA decision behind the amendment. Only read with a note; a new
    // amendment without one clears the previous decision's link.
    amendmentSourceUrl?: string;
    /** Notify about a correction without resurfacing score cards in the feed. */
    suppressFeedAmendment?: boolean;
    // Admin publishes must follow the weekend session order (quali before
    // race, etc.) — entering them out of order is a pain to undo. Emergency
    // internal mutations skip this so they can fix exactly that mistake.
    enforceSessionOrder?: boolean;
  },
) {
  if (args.classification.length < 5) {
    throw new Error('Classification must include at least top 5');
  }
  // A driver classified twice scores both positions for every player who
  // picked them. Every path in (admin form, OpenF1, emergency fixes) lands
  // here, so this is where it is refused.
  if (new Set(args.classification).size !== args.classification.length) {
    throw new Error('Classification lists the same driver more than once');
  }

  const sessionType = args.sessionType ?? 'race';
  const now = Date.now();
  const amendmentNote = args.amendmentNote?.trim();
  const amendmentSourceUrl = amendmentNote
    ? requireAmendmentSourceUrl(args.amendmentSourceUrl)
    : undefined;

  const race = await ctx.db.get(args.raceId);

  const existing = await ctx.db
    .query('results')
    .withIndex('by_race_session', (q) =>
      q.eq('raceId', args.raceId).eq('sessionType', sessionType),
    )
    .unique();

  if (amendmentNote && !existing) {
    throw new Error(
      'Cannot amend a result that has not been published yet. Publish it normally first',
    );
  }

  // Republishing an existing result (correction/amendment) is always allowed;
  // the order check only applies when publishing a session for the first time.
  if (args.enforceSessionOrder && !existing && race) {
    const hasSprint = race.hasSprint ?? false;
    const weekendSessions = getSessionsForWeekend(hasSprint);
    if (!weekendSessions.includes(sessionType)) {
      throw new Error(
        `${SESSION_LABELS_FULL[sessionType]} is not part of this race weekend`,
      );
    }

    const publishedSessions: SessionType[] = [];
    for await (const result of ctx.db
      .query('results')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))) {
      publishedSessions.push(result.sessionType);
    }

    const missing = getMissingEarlierSessions(
      hasSprint,
      sessionType,
      publishedSessions,
    );
    if (missing.length > 0) {
      const missingLabels = missing
        .map((session) => SESSION_LABELS_FULL[session])
        .join(' and ');
      throw new Error(
        `Results must be published in session order. Publish ${missingLabels} results before ${SESSION_LABELS_FULL[sessionType]}.`,
      );
    }
  }

  // Manual admin entry only knows "did not classify" (one checkbox), so derive
  // plain DNFs from it rather than dropping the richer statuses the official
  // feed gave us. Never write undefined here: that would wipe them.
  const driverStatuses =
    args.driverStatuses ??
    (args.dnfDriverIds
      ? args.dnfDriverIds.map((driverId) => ({
          driverId,
          status: existingStatusFor(existing, driverId) ?? ('dnf' as const),
        }))
      : undefined);

  // "Your results are in" emails and pushes announce a session for the first
  // time. A republish is a correction, a reconciliation or an amendment, and
  // must never re-send them: an amendment has its own separate notification.
  // Relying on the stored notificationsSent flag was not enough, because a
  // result published before that flag existed re-armed the whole send.
  const suppressNotifications = shouldSuppressResultNotifications({
    requested: args.suppressNotifications,
    isRepublish: existing !== null,
  });

  const recheckMode = args.recheckSchedule ?? 'restart';
  const recheckFields =
    recheckMode === 'keep'
      ? {}
      : recheckMode === 'pause'
        ? { nextRecheckAt: undefined, recheckStage: undefined }
        : { nextRecheckAt: nextRecheckAt(0, now), recheckStage: 0 };

  let resultId: Id<'results'>;
  if (existing) {
    await ctx.db.patch(existing._id, {
      classification: args.classification,
      dnfDriverIds: args.dnfDriverIds,
      ...(driverStatuses ? { driverStatuses } : {}),
      scoringStatus: 'scoring',
      ...(amendmentNote
        ? {
            amendedAt: now,
            amendmentNote,
            amendmentSourceUrl,
            amendmentNotificationPending: true,
          }
        : {}),
      ...recheckFields,
      updatedAt: now,
    });
    resultId = existing._id;
  } else {
    resultId = await ctx.db.insert('results', {
      raceId: args.raceId,
      sessionType,
      classification: args.classification,
      dnfDriverIds: args.dnfDriverIds,
      ...(driverStatuses ? { driverStatuses } : {}),
      scoringStatus: 'scoring',
      ...recheckFields,
      publishedAt: now,
      updatedAt: now,
    });
  }

  const season = race?.season ?? 2026;

  if (sessionType === 'race') {
    if (race && race.status !== 'finished') {
      await ctx.db.patch(args.raceId, { status: 'finished', updatedAt: now });
    }
  }

  await ctx.scheduler.runAfter(0, internal.results.scoreTopFiveForSession, {
    raceId: args.raceId,
    sessionType,
    classification: args.classification,
    season,
    resultId,
    suppressNotifications,
    suppressFeedAmendment: args.suppressFeedAmendment,
  });

  await ctx.scheduler.runAfter(0, internal.results.scoreH2HForSession, {
    raceId: args.raceId,
    sessionType,
    classification: args.classification,
    season,
    resultId,
    suppressNotifications,
  });

  // Tell the search engines the race page and both championship tables just
  // changed, rather than waiting to be crawled. Unlike the player-facing
  // notifications above this deliberately also fires on a silent republish:
  // the pages really did change, and a search engine is not someone we can
  // spam. No-ops unless INDEXNOW_HOST is set, so only prod submits.
  if (race) {
    await ctx.scheduler.runAfter(0, internal.indexNow.submitPublishedResult, {
      raceSlug: race.slug,
    });
  }

  return {
    ok: true,
    message: 'Results published. Scoring in progress.',
  };
}
