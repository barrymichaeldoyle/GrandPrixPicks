import { headlineName, newsSubject } from '@grandprixpicks/shared/newsSubject';
import { seatMovesForRound } from '@grandprixpicks/shared/teams';
import { teams } from '@grandprixpicks/shared/tokens';
import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc, Id, TableNames } from './_generated/dataModel';
import type {
  DatabaseReader,
  MutationCtx,
  QueryCtx,
} from './_generated/server';
import { internalMutation, query } from './_generated/server';
import { getViewer, requireViewer } from './lib/auth';
import { pickNearbyRows } from './follows';
import {
  getDefaultLeaderboardSeason,
  loadCombinedSeasonRows,
} from './leaderboards';
import { getHiddenUserIds } from './moderation';
import {
  feedSortFor,
  feedSortWeekend,
  formatFeedSort,
  insertFeedEvent,
  insertPlayerFeedEvent,
} from './lib/feedSort';
import { loadConstructorPoints } from './f1Standings';
import { sortByConstructorStanding } from './lib/teammateBattles';
import {
  toFeedIdentity,
  toPlayerColors,
  type PlayerColors,
} from './lib/userIdentity';
import { getCurrentSeason } from './lib/season';
import schema from './schema';
import { isOwnPick } from './lib/ownPicks';
import {
  paintIdValidator,
  sessionTypeValidator,
  wornAccessoryValidator,
} from './lib/validators';

const FEED_BACKFILL_RACES_PER_BATCH = 1;

/** Matches `results.sessionType` / index fields — use when narrowing from feed `string` fields. */
type SessionType = Doc<'results'>['sessionType'];

type DbCtx = { db: DatabaseReader };

/**
 * Each document read once per request. A feed page re-read the same ~22
 * drivers for every event and the same 11 matchups for every session, so a
 * profile with 50 scored sessions made about a thousand calls and Convex
 * stopped it ("too many system operations", `getUserFeed`, October 2026).
 * Keyed on the request's reader, so nothing outlives the query. Read-only
 * callers only: a mutation would see a document as it was before its own write.
 */
const docsByReader = new WeakMap<
  DatabaseReader,
  Map<string, Promise<unknown>>
>();

function getOnce<T extends TableNames>(
  ctx: DbCtx,
  id: Id<T>,
): Promise<Doc<T> | null> {
  let docs = docsByReader.get(ctx.db);
  if (!docs) {
    docs = new Map();
    docsByReader.set(ctx.db, docs);
  }
  let doc = docs.get(id);
  if (!doc) {
    doc = ctx.db.get(id);
    docs.set(id, doc);
  }
  return doc as Promise<Doc<T> | null>;
}

export function getSessionLockAt(
  race: Pick<
    Doc<'races'>,
    'qualiLockAt' | 'sprintQualiLockAt' | 'sprintLockAt' | 'predictionLockAt'
  >,
  sessionType: SessionType,
): number | undefined {
  switch (sessionType) {
    case 'quali':
      return race.qualiLockAt;
    case 'sprint_quali':
      return race.sprintQualiLockAt;
    case 'sprint':
      return race.sprintLockAt;
    case 'race':
      return race.predictionLockAt;
    default:
      return undefined;
  }
}

export function isSessionLockedAt(
  race: Pick<
    Doc<'races'>,
    'qualiLockAt' | 'sprintQualiLockAt' | 'sprintLockAt' | 'predictionLockAt'
  >,
  sessionType: SessionType,
  now: number,
): boolean {
  const lockAt = getSessionLockAt(race, sessionType);
  return lockAt != null && now >= lockAt;
}

/**
 * How many other players the stream shows before the viewer has followed that
 * many themselves.
 *
 * The session board is the part of the feed players come for: everyone's Top
 * 5 under the result. Scoped to follows alone it showed one row, the viewer's
 * own, to most of them: in December 2026 the season leader followed nobody,
 * as did 6 of the 8 players active on web. So the board is topped up with the
 * players around the viewer on the season board, the same people
 * `follows.getPlayersNearYou` offers, and each follow replaces one of them.
 */
const FEED_MIN_OTHER_PLAYERS = 10;

/**
 * How far back "playing now" looks, in feed events. A neighbour on the board
 * who stopped playing in March has nothing to put in the stream, and would
 * take the place of someone who has.
 */
const FEED_ACTIVE_PLAYER_SCAN = 200;

/**
 * Who fills the stream for a viewer short of {@link FEED_MIN_OTHER_PLAYERS}:
 * the nearest rows either side of them on the season board, among the players
 * with recent activity.
 *
 * Read from the top of the feed whatever page is being asked for, so every
 * page of one visit is about the same people.
 */
async function loadNearbyActivePlayerIds(
  ctx: QueryCtx,
  viewerId: Id<'users'>,
  alreadyShown: ReadonlySet<Id<'users'>>,
  limit: number,
): Promise<Array<Id<'users'>>> {
  const [hidden, season, recentEvents] = await Promise.all([
    getHiddenUserIds(ctx, viewerId),
    getDefaultLeaderboardSeason(ctx),
    ctx.db
      .query('feedEvents')
      .withIndex('by_feed_sort')
      .order('desc')
      .take(FEED_ACTIVE_PLAYER_SCAN),
  ]);
  const active = new Set<Id<'users'>>();
  for (const event of recentEvents) {
    if (event.userId !== undefined) {
      active.add(event.userId);
    }
  }
  if (active.size === 0) {
    return [];
  }

  const ranked = await loadCombinedSeasonRows(ctx, { season });
  const viewerIndex = ranked.findIndex((row) => row.userId === viewerId);
  return pickNearbyRows(
    ranked,
    viewerIndex,
    (row) =>
      active.has(row.userId) &&
      !alreadyShown.has(row.userId) &&
      !hidden.has(row.userId) &&
      row.username !== undefined,
    limit,
  ).map((row) => row.userId);
}

async function getPersonalizedFeedUserIds(
  ctx: QueryCtx,
  viewerId: Id<'users'>,
) {
  const userIds = new Set<Id<'users'>>();
  userIds.add(viewerId);

  for await (const follow of ctx.db
    .query('follows')
    .withIndex('by_follower', (q) => q.eq('followerId', viewerId))) {
    userIds.add(follow.followeeId);
  }

  const missing = FEED_MIN_OTHER_PLAYERS - (userIds.size - 1);
  if (missing > 0) {
    for (const userId of await loadNearbyActivePlayerIds(
      ctx,
      viewerId,
      userIds,
      missing,
    )) {
      userIds.add(userId);
    }
  }

  return userIds;
}

async function getLeagueFeedUserIds(ctx: DbCtx, leagueId: Id<'leagues'>) {
  const userIds = new Set<Id<'users'>>();

  for await (const member of ctx.db
    .query('leagueMembers')
    .withIndex('by_league', (q) => q.eq('leagueId', leagueId))) {
    userIds.add(member.userId);
  }

  return userIds;
}

async function backfillScorePublishedFeedEventsForRace(
  ctx: MutationCtx,
  race: Doc<'races'>,
) {
  let created = 0;
  let updated = 0;

  for await (const result of ctx.db
    .query('results')
    .withIndex('by_race_session', (q) => q.eq('raceId', race._id))) {
    for await (const score of ctx.db
      .query('scores')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', race._id).eq('sessionType', result.sessionType),
      )) {
      const user = await ctx.db.get(score.userId);
      if (!user) {
        continue;
      }

      const existing = await ctx.db
        .query('feedEvents')
        .withIndex('by_user_race_session', (q) =>
          q
            .eq('userId', score.userId)
            .eq('raceId', race._id)
            .eq('sessionType', result.sessionType),
        )
        .first();

      if (existing) {
        await ctx.db.patch(existing._id, {
          points: score.points,
          ...toFeedIdentity(user),
        });
        updated++;
      } else {
        await insertPlayerFeedEvent(ctx, {
          type: 'score_published',
          userId: score.userId,
          ...toFeedIdentity(user),
          raceId: race._id,
          sessionType: result.sessionType,
          points: score.points,
          raceName: race.name,
          raceSlug: race.slug,
          season: race.season,
          createdAt: result.publishedAt,
        });
        created++;
      }
    }
  }

  return { created, updated };
}

// ============ Internal event writers ============

/**
 * Write a session_locked feed event for every player who saved a Top 5 for a
 * session, skipping anyone who already has one for that race/session.
 * Returns how many it wrote.
 */
async function writeSessionLockFeedEvents(
  ctx: MutationCtx,
  race: Doc<'races'>,
  sessionType: SessionType,
  now: number,
): Promise<number> {
  let created = 0;
  for await (const prediction of ctx.db
    .query('predictions')
    .withIndex('by_race_session', (q) =>
      q.eq('raceId', race._id).eq('sessionType', sessionType),
    )) {
    // A pick written from default picks is not one the player locked in.
    if (!isOwnPick(prediction)) {
      continue;
    }
    const user = await ctx.db.get(prediction.userId);
    if (!user) {
      continue;
    }

    const existing = await ctx.db
      .query('feedEvents')
      .withIndex('by_user_race_session', (q) =>
        q
          .eq('userId', prediction.userId)
          .eq('raceId', race._id)
          .eq('sessionType', sessionType),
      )
      .first();
    if (existing) {
      continue;
    }

    await insertPlayerFeedEvent(ctx, {
      type: 'session_locked',
      userId: prediction.userId,
      ...toFeedIdentity(user),
      raceId: race._id,
      sessionType,
      raceName: race.name,
      raceSlug: race.slug,
      season: race.season,
      createdAt: now,
    });
    created++;
  }
  return created;
}

/**
 * Write session_locked feed events for every user who has a prediction for a session.
 * Called at session lock time so followees' picks are revealed in the feed immediately.
 * Idempotent — skips users who already have a feed event for this race/session.
 */
export const writeFeedEventsForSessionLock = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (ctx, args) => {
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      return;
    }

    await writeSessionLockFeedEvents(ctx, race, args.sessionType, Date.now());
  },
});

/** Write (or update) score_published feed events for every user who has a score for a session. */
export const writeFeedEventsForSession = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
    // Set when this rescore came from an official amendment. Users whose points
    // actually moved get their event converted to `results_amended` and lifted
    // back to the top of the feed; everyone else keeps their existing event so
    // an amendment doesn't replay the whole session's scores.
    amendmentNote: v.optional(v.string()),
    // A rescore must not raise a fresh "results are in" bell for a session
    // players were told about long ago. Feed points are still kept current.
    suppressNotifications: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      return;
    }

    const now = Date.now();

    for await (const score of ctx.db
      .query('scores')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      const user = await ctx.db.get(score.userId);
      if (!user) {
        continue;
      }

      // Upsert: one event per user/race/session
      const existing = await ctx.db
        .query('feedEvents')
        .withIndex('by_user_race_session', (q) =>
          q
            .eq('userId', score.userId)
            .eq('raceId', args.raceId)
            .eq('sessionType', args.sessionType),
        )
        .first();

      if (existing) {
        const pointsMoved =
          args.amendmentNote !== undefined && existing.points !== score.points;
        await ctx.db.patch(existing._id, {
          type: pointsMoved ? 'results_amended' : 'score_published',
          points: score.points,
          ...toFeedIdentity(user),
          ...(pointsMoved
            ? {
                previousPoints: existing.points,
                amendmentNote: args.amendmentNote,
                createdAt: now,
                feedSort: await feedSortFor(ctx, {
                  raceId: args.raceId,
                  createdAt: now,
                }),
              }
            : {}),
        });
      } else {
        await insertPlayerFeedEvent(ctx, {
          type: 'score_published',
          userId: score.userId,
          ...toFeedIdentity(user),
          raceId: args.raceId,
          sessionType: args.sessionType,
          points: score.points,
          raceName: race.name,
          raceSlug: race.slug,
          season: race.season,
          createdAt: now,
        });
      }

      if (args.suppressNotifications) {
        continue;
      }

      // In-app notification: results are ready
      await ctx.scheduler.runAfter(
        0,
        internal.inAppNotifications.createResultsNotification,
        {
          userId: score.userId,
          raceId: args.raceId,
          sessionType: args.sessionType,
          raceName: race.name,
          raceSlug: race.slug,
        },
      );
    }
  },
});

/**
 * Announce a lineup change to everyone.
 *
 * Written by `seed:applyLineup`, so the announcement is a consequence of
 * applying the change rather than a second thing to remember: the moves are
 * diffed out of `TEAMMATE_PAIRINGS_2026`, the same list the grid, the duels
 * and the team colours are built from. It cannot describe a swap that did not
 * happen, and it cannot miss one that did.
 *
 * Idempotent by season and round. `applyLineup` is run again for every
 * subsequent change and after every deploy that reseeds, and a driver swap
 * announced four times is worse than one announced late.
 */
export const writeLineupChangeFeedEvent = internalMutation({
  args: {
    season: v.number(),
    round: v.number(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const moves = seatMovesForRound(args.round, args.season);
    if (moves.length === 0) {
      return { status: 'no_change' as const };
    }

    const existing = await ctx.db
      .query('feedEvents')
      .withIndex('by_type_season_round', (q) =>
        q
          .eq('type', 'lineup_change')
          .eq('season', args.season)
          .eq('round', args.round),
      )
      .first();
    if (existing) {
      // The seats are derived and settled, but the note is editorial and can
      // be wrong in ways no diff can catch: this one first went out saying
      // Hadjar hurt his wrist in a training crash, when he did it boxing.
      // Reconciling the note on re-run makes a correction a code change plus
      // an applyLineup, the same path the announcement took, rather than a
      // hand-patched row on prod.
      if (args.note !== undefined && args.note !== existing.lineupNote) {
        await ctx.db.patch(existing._id, { lineupNote: args.note });
        return { status: 'note_corrected' as const };
      }
      return { status: 'already_announced' as const };
    }

    // Resolve the codes to names once, here, rather than at render time. The
    // event is a record of what was announced, and a driver who later leaves
    // the grid entirely should not turn a past announcement into blanks.
    const byCode = new Map<string, Doc<'drivers'>>();
    for await (const driver of ctx.db.query('drivers')) {
      byCode.set(driver.code, driver);
    }
    function nameFor(code: string | undefined) {
      return code === undefined
        ? undefined
        : (byCode.get(code)?.displayName ?? code);
    }

    const race = await ctx.db
      .query('races')
      .withIndex('by_season_round', (q) =>
        q.eq('season', args.season).eq('round', args.round),
      )
      .unique();

    await insertFeedEvent(ctx, {
      type: 'lineup_change',
      season: args.season,
      round: args.round,
      seatMoves: moves.map((move) => ({
        team: move.team,
        outDriverCode: move.outDriverCode,
        outDriverName: nameFor(move.outDriverCode),
        inDriverCode: move.inDriverCode,
        inDriverName: nameFor(move.inDriverCode) ?? move.inDriverCode,
      })),
      lineupNote: args.note,
      raceName: race?.name,
      raceSlug: race?.slug,
      createdAt: Date.now(),
    });

    return { status: 'announced' as const, moves: moves.length };
  },
});

const STREAK_MILESTONES = new Set([3, 5, 10, 15, 20, 25, 30]);

/**
 * After a race session is scored, check each user's consecutive-race streak.
 * Only runs for the `race` sessionType — streaks are measured race-by-race.
 */
export const writeStreakEventsForRaceSession = internalMutation({
  args: {
    raceId: v.id('races'),
    season: v.number(),
  },
  handler: async (ctx, args) => {
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      return;
    }

    // All races for this season, ordered ascending by round
    const seasonRaces = await ctx.db
      .query('races')
      .withIndex('by_season_round', (q) => q.eq('season', args.season))
      .order('asc')
      .take(30);

    // Everyone who scored in this race session
    const now = Date.now();

    for await (const score of ctx.db
      .query('scores')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', 'race'),
      )) {
      // Count consecutive races going backwards from this one
      let streak = 0;
      for (let i = seasonRaces.length - 1; i >= 0; i--) {
        const r = seasonRaces[i];
        if (r.round > race.round) {
          continue;
        }
        const s = await ctx.db
          .query('scores')
          .withIndex('by_user_race_session', (q) =>
            q
              .eq('userId', score.userId)
              .eq('raceId', r._id)
              .eq('sessionType', 'race'),
          )
          .first();
        if (s) {
          streak++;
        } else {
          break;
        }
      }

      if (!STREAK_MILESTONES.has(streak)) {
        continue;
      }

      // Only write if we haven't already celebrated this streak count for this user
      const existing = await ctx.db
        .query('feedEvents')
        .withIndex('by_user_streak', (q) =>
          q.eq('userId', score.userId).eq('streakCount', streak),
        )
        .first();
      if (existing) {
        continue;
      }

      const user = await ctx.db.get(score.userId);
      if (!user) {
        continue;
      }

      await insertPlayerFeedEvent(ctx, {
        type: 'streak_milestone',
        userId: score.userId,
        ...toFeedIdentity(user),
        streakCount: streak,
        season: args.season,
        createdAt: now,
      });
    }
  },
});

// ============ Feed queries ============

const MAX_FEED_SIZE = 40;
const FEED_SCAN_BATCH_SIZE = MAX_FEED_SIZE;
const MAX_FEED_SCAN_BATCHES = 5;

type RawEvent = {
  _id: Id<'feedEvents'>;
  type:
    | 'score_published'
    | 'results_amended'
    | 'session_locked'
    | 'joined_league'
    | 'streak_milestone'
    | 'lineup_change'
    | 'race_news'
    | 'practice_published';
  /**
   * Absent on site-authored lineup changes, news and practice results.
   */
  userId?: Id<'users'>;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  raceId?: Id<'races'>;
  practiceSessionType?: 'fp1' | 'fp2' | 'fp3';
  sessionType?: string;
  points?: number;
  previousPoints?: number;
  amendmentNote?: string;
  raceName?: string;
  raceSlug?: string;
  season?: number;
  leagueId?: Id<'leagues'>;
  leagueName?: string;
  leagueSlug?: string;
  streakCount?: number;
  round?: number;
  seatMoves?: Array<{
    team: string;
    outDriverCode?: string;
    outDriverName?: string;
    inDriverCode: string;
    inDriverName: string;
  }>;
  lineupNote?: string;
  newsKey?: string;
  newsHeadline?: string;
  newsBody?: string;
  newsAffectsSessions?: string[];
  newsCategory?: 'pick_related' | 'general';
  newsSourceName?: string;
  newsSourceUrl?: string;
  newsTeam?: string;
  newsDrivers?: Array<{
    code: string;
    displayName: string;
    team: string | null;
    number: number | null;
    nationality: string | null;
  }>;
  newsStartingGrid?: Array<{
    position: number;
    code: string;
    displayName: string;
    team: string | null;
    /** Absent on grids frozen into the feed before numbers were resolved. */
    number?: number | null;
    note?: string;
    newsKey?: string;
  }>;
  createdAt: number;
  feedSort?: string;
};

/**
 * Build one page of feed by scanning the global feed in feed order and
 * filtering to the relevant social graph in memory.
 *
 * Feed order is race weekend first, then arrival time: see `lib/feedSort.ts`.
 *
 * We intentionally do not query each followee/member separately and merge the
 * results. That older shape silently truncated at fixed graph sizes, and the
 * first attempted fix turned into one query per source, which can blow past
 * Convex limits for large leagues or power users.
 *
 * Using the global `feedEvents.by_feed_sort` index keeps the query budget
 * bounded, and the cursor carries the ids already seen at its key so events
 * sharing a key are never dropped or repeated across pages.
 */
export async function buildFilteredFeedPage(
  ctx: DbCtx,
  allowedUserIds: Set<Id<'users'>>,
  paginationCursor: string | null,
) {
  const parsedCursor = parseFeedCursor(paginationCursor);
  const events: RawEvent[] = [];
  const queryLimit =
    FEED_SCAN_BATCH_SIZE * MAX_FEED_SCAN_BATCHES +
    parsedCursor.seenEventIdsAtKey.size;

  const scanned = (
    parsedCursor.feedSort === null
      ? await ctx.db
          .query('feedEvents')
          .withIndex('by_feed_sort')
          .order('desc')
          .take(queryLimit)
      : await ctx.db
          .query('feedEvents')
          .withIndex('by_feed_sort', (q) =>
            q.lte('feedSort', parsedCursor.feedSort!),
          )
          .order('desc')
          .take(queryLimit)
  ) as RawEvent[];

  let lastScannedEvent: RawEvent | null = null;

  for (let index = 0; index < scanned.length; index += 1) {
    const event = scanned[index]!;
    if (
      parsedCursor.feedSort !== null &&
      event.feedSort === parsedCursor.feedSort &&
      parsedCursor.seenEventIdsAtKey.has(String(event._id))
    ) {
      continue;
    }

    lastScannedEvent = event;

    // These legacy events can remain stored, but are not feed content. Skip
    // them during the scan so they do not consume page capacity.
    if (event.type === 'streak_milestone' || event.type === 'joined_league') {
      continue;
    }

    // An authorless event is the site speaking, not a player, so it is not
    // anyone's to follow and reaches every scope: a driver swap changes the
    // duels in front of all of them at once.
    if (event.userId !== undefined && !allowedUserIds.has(event.userId)) {
      continue;
    }

    events.push(event);
    if (events.length === MAX_FEED_SIZE) {
      const nextCursor = makeFeedCursor(scanned, index, event.feedSort);
      return {
        page: events,
        hasMore: index < scanned.length - 1 || scanned.length === queryLimit,
        nextCursor,
      };
    }
  }

  const hasMore = scanned.length === queryLimit && lastScannedEvent !== null;
  return {
    page: events,
    hasMore,
    nextCursor:
      hasMore && lastScannedEvent
        ? makeFeedCursor(scanned, scanned.length - 1, lastScannedEvent.feedSort)
        : null,
  };
}

type FeedCursor = {
  feedSort: string | null;
  seenEventIdsAtKey: Set<string>;
};

/**
 * A cursor from before feed order was keyed by weekend carried `createdAt`
 * instead, and parses as the top of the feed. The client asks for page two
 * again and gets the right one.
 */
function parseFeedCursor(cursor: string | null): FeedCursor {
  if (!cursor) {
    return { feedSort: null, seenEventIdsAtKey: new Set() };
  }

  try {
    const parsed = JSON.parse(cursor) as {
      feedSort?: string;
      seenEventIdsAtKey?: string[];
    };
    if (
      typeof parsed.feedSort !== 'string' ||
      !Array.isArray(parsed.seenEventIdsAtKey)
    ) {
      return { feedSort: null, seenEventIdsAtKey: new Set() };
    }
    return {
      feedSort: parsed.feedSort,
      seenEventIdsAtKey: new Set(parsed.seenEventIdsAtKey),
    };
  } catch {
    return { feedSort: null, seenEventIdsAtKey: new Set() };
  }
}

/**
 * An event with no key yet (written before the backfill ran) pages as the
 * bottom of the feed, which is where the index puts it.
 */
function makeFeedCursor(
  scanned: RawEvent[],
  inclusiveIndex: number,
  feedSort: string | undefined,
) {
  const key = feedSort ?? '';
  const seenEventIdsAtKey = scanned
    .slice(0, inclusiveIndex + 1)
    .filter((event) => (event.feedSort ?? '') === key)
    .map((event) => String(event._id));

  return JSON.stringify({ feedSort: key, seenEventIdsAtKey });
}

type SessionHeaderDriver = {
  code: string;
  displayName: string;
  team?: string;
  number?: number;
  nationality?: string;
};

/** One teammate duel's outcome, for the header's H2H winners strip. */
type SessionHeaderH2H = {
  team: string;
  winner: SessionHeaderDriver;
  loser: SessionHeaderDriver;
};

type SessionHeader = {
  raceName: string;
  sessionType: string;
  raceSlug?: string;
  top5: Array<SessionHeaderDriver>;
  h2h: Array<SessionHeaderH2H>;
};

const UNKNOWN_DRIVER: SessionHeaderDriver = {
  nationality: undefined,
  code: '?',
  displayName: 'Unknown',
  team: 'Unknown',
};

/** Build a map of session headers (top-5 results) for all score_published events. */
async function buildSessionHeaders(
  ctx: DbCtx,
  events: Array<RawEvent>,
): Promise<Record<string, SessionHeader>> {
  // Collect unique race+session keys from score_published events
  const combos = new Map<
    string,
    {
      raceId: Id<'races'>;
      sessionType: SessionType;
      raceName?: string;
      raceSlug?: string;
    }
  >();
  for (const event of events) {
    if (
      (event.type === 'score_published' ||
        event.type === 'results_amended' ||
        event.type === 'session_locked') &&
      event.raceId &&
      event.sessionType
    ) {
      const key = `${event.raceId}_${event.sessionType}`;
      if (!combos.has(key)) {
        combos.set(key, {
          raceId: event.raceId,
          sessionType: event.sessionType as SessionType,
          raceName: event.raceName,
          raceSlug: event.raceSlug,
        });
      }
    }
  }

  if (combos.size === 0) {
    return {};
  }

  // Load results and collect all top-5 driver IDs
  const top5ByKey = new Map<string, Array<Id<'drivers'>>>();
  const driverIdsNeeded = new Set<Id<'drivers'>>();

  const comboResults = await Promise.all(
    [...combos].map(async ([key, { raceId, sessionType }]) => {
      const result = await ctx.db
        .query('results')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', raceId).eq('sessionType', sessionType),
        )
        .unique();
      return [key, result] as const;
    }),
  );
  for (const [key, result] of comboResults) {
    if (result) {
      const top5 = result.classification.slice(0, 5);
      top5ByKey.set(key, top5);
      for (const id of top5) {
        driverIdsNeeded.add(id);
      }
    }
  }

  // Teammate duel outcomes for the same sessions. The header only needs the
  // pair, so a matchup lookup per published result is enough (11 per session).
  const h2hByKey = new Map<
    string,
    Array<{ team: string; winnerId: Id<'drivers'>; loserId: Id<'drivers'> }>
  >();
  const comboH2H = await Promise.all(
    [...combos].map(async ([key, { raceId, sessionType }]) => {
      const h2hResults = await ctx.db
        .query('h2hResults')
        .withIndex('by_race_session', (q) =>
          q.eq('raceId', raceId).eq('sessionType', sessionType),
        )
        .collect();
      const duels = await Promise.all(
        h2hResults.map(async (h2hResult) => {
          const matchup = await getOnce(ctx, h2hResult.matchupId);
          if (!matchup) {
            return null;
          }
          const loserId =
            matchup.driver1Id === h2hResult.winnerId
              ? matchup.driver2Id
              : matchup.driver1Id;
          return {
            team: matchup.team,
            winnerId: h2hResult.winnerId,
            loserId,
          };
        }),
      );
      return [key, duels.filter((duel) => duel !== null)] as const;
    }),
  );
  // One championship read for the whole page, reused by every session header
  // below. The strip used to be alphabetical, which only ever meant
  // "deterministic": it put Alpine above McLaren and read as arbitrary next to
  // the duel grid these picks were made in.
  const constructorPoints = await loadConstructorPoints(
    ctx,
    await getCurrentSeason(ctx),
  );

  for (const [key, duels] of comboH2H) {
    const ordered = sortByConstructorStanding(duels, constructorPoints);
    h2hByKey.set(key, ordered);
    for (const duel of ordered) {
      driverIdsNeeded.add(duel.winnerId);
      driverIdsNeeded.add(duel.loserId);
    }
  }

  // Load all needed drivers in one pass
  const driverMap = new Map<string, SessionHeaderDriver>();
  const drivers = await Promise.all(
    [...driverIdsNeeded].map((driverId) => getOnce(ctx, driverId)),
  );
  for (const driver of drivers) {
    if (driver) {
      driverMap.set(String(driver._id), {
        code: driver.code,
        displayName: driver.displayName,
        team: driver.team,
        number: driver.number,
        nationality: driver.nationality,
      });
    }
  }

  // Assemble headers
  const sessions: Record<string, SessionHeader> = {};
  for (const [key, { raceName, raceSlug, sessionType }] of combos) {
    const top5Ids = top5ByKey.get(key) ?? [];
    sessions[key] = {
      raceName: raceName ?? '',
      sessionType,
      raceSlug,
      top5: top5Ids.map((id) => driverMap.get(String(id)) ?? UNKNOWN_DRIVER),
      h2h: (h2hByKey.get(key) ?? []).map((duel) => ({
        team: duel.team,
        winner: driverMap.get(String(duel.winnerId)) ?? UNKNOWN_DRIVER,
        loser: driverMap.get(String(duel.loserId)) ?? UNKNOWN_DRIVER,
      })),
    };
  }

  return sessions;
}

type PickEnrichment = {
  code: string;
  team?: string;
  displayName?: string;
  /** The car number, for the badge tooltip. */
  number?: number;
  nationality?: string;
  predictedPosition: number;
  actualPosition?: number;
  points: number;
};

/**
 * A lineup change's seat moves, with each driver's nationality for the flag
 * beside their name.
 *
 * Looked up when the feed is read rather than frozen into the event: a
 * nationality does not change, and reading it here gives the flags to the
 * announcements already written without a migration. The event stores codes,
 * and a code is unique on the grid.
 */
async function enrichLineupEvent(
  ctx: DbCtx,
  event: RawEvent,
): Promise<{
  seatMoves?: Array<
    NonNullable<RawEvent['seatMoves']>[number] & {
      outNationality?: string;
      inNationality?: string;
    }
  >;
}> {
  if (event.type !== 'lineup_change' || !event.seatMoves) {
    return {};
  }
  const codes = [
    ...new Set(
      event.seatMoves.flatMap((move) =>
        move.outDriverCode
          ? [move.outDriverCode, move.inDriverCode]
          : [move.inDriverCode],
      ),
    ),
  ];
  const drivers = await Promise.all(
    codes.map((code) =>
      ctx.db
        .query('drivers')
        .withIndex('by_code', (q) => q.eq('code', code))
        .first(),
    ),
  );
  const nationalityByCode = new Map(
    drivers.flatMap((driver) =>
      driver?.nationality ? [[driver.code, driver.nationality] as const] : [],
    ),
  );
  return {
    seatMoves: event.seatMoves.map((move) => ({
      ...move,
      outNationality: move.outDriverCode
        ? nationalityByCode.get(move.outDriverCode)
        : undefined,
      inNationality: nationalityByCode.get(move.inDriverCode),
    })),
  };
}

const rosterByReader = new WeakMap<
  DatabaseReader,
  Promise<Array<Doc<'drivers'>>>
>();

/** Every driver, read once per request however many stories are on the page. */
function loadRosterOnce(ctx: DbCtx) {
  let roster = rosterByReader.get(ctx.db);
  if (!roster) {
    roster = ctx.db.query('drivers').withIndex('by_displayName').take(60);
    rosterByReader.set(ctx.db, roster);
  }
  return roster;
}

/**
 * The drivers a news headline is about, for the picture beside it on web.
 *
 * Matched against every driver rather than the story's `newsDrivers`: season
 * news has no tags at all, so "Norris awarded MBE" drew a tyre. Resolved when
 * the feed is read, so stories already published get their driver too.
 */
async function enrichNewsEvent(
  ctx: DbCtx,
  event: RawEvent,
): Promise<{
  newsSubjectDrivers?: Array<{
    code: string;
    displayName: string;
    team: string | null;
  }>;
}> {
  if (event.type !== 'race_news' || !event.newsHeadline) {
    return {};
  }
  const roster = await loadRosterOnce(ctx);
  const subject = newsSubject(
    event.newsHeadline,
    roster.map((driver) => ({
      code: driver.code,
      lastName: headlineName(driver),
    })),
    Object.keys(teams),
  );
  if (subject.kind !== 'drivers') {
    return { newsSubjectDrivers: [] };
  }
  return {
    newsSubjectDrivers: subject.codes.flatMap((code) => {
      // A tagged driver keeps the seat they held when the story was published.
      const driver =
        event.newsDrivers?.find((tagged) => tagged.code === code) ??
        roster.find((row) => row.code === code);
      return driver
        ? [{ code, displayName: driver.displayName, team: driver.team ?? null }]
        : [];
    }),
  };
}

/**
 * The author's helmet and car colours, read live rather than frozen onto the
 * event, so changing them repaints old cards. One read per distinct author on
 * the page (`getOnce`).
 */
async function enrichAuthor(
  ctx: DbCtx,
  event: RawEvent,
): Promise<PlayerColors> {
  return event.userId === undefined
    ? {}
    : toPlayerColors(await getOnce(ctx, event.userId));
}

/** Load picks breakdown + H2H summary for a scored, amended, or locked session event. */
async function enrichScoreEvent(
  ctx: DbCtx,
  event: RawEvent,
): Promise<{
  picks: Array<PickEnrichment> | undefined;
  h2hScore: { correctPicks: number; totalPicks: number; points: number } | null;
}> {
  if (
    (event.type !== 'score_published' &&
      event.type !== 'results_amended' &&
      event.type !== 'session_locked') ||
    !event.raceId ||
    !event.sessionType ||
    // These three always have an author, and every lookup below is scoped to
    // them. Stating it keeps the authorless `lineup_change` out by type rather
    // than by the reader trusting that the checks above already excluded it.
    !event.userId
  ) {
    return { picks: undefined, h2hScore: null };
  }

  const sessionType = event.sessionType as SessionType;
  const raceId = event.raceId;
  // Hoisted for the same reason as `raceId`: the guard above narrows the
  // property expression, and the index callbacks below are closures, where TS
  // widens it back to `| undefined`.
  const userId = event.userId;

  if (event.type === 'session_locked') {
    const race = await getOnce(ctx, raceId);
    if (!race || !isSessionLockedAt(race, sessionType, Date.now())) {
      return { picks: undefined, h2hScore: null };
    }

    // Results not yet published — load picks from predictions table (unscored)
    const prediction = await ctx.db
      .query('predictions')
      .withIndex('by_user_race_session', (q) =>
        q
          .eq('userId', userId)
          .eq('raceId', raceId)
          .eq('sessionType', sessionType),
      )
      .unique();

    if (!prediction?.picks || prediction.picks.length === 0) {
      return { picks: undefined, h2hScore: null };
    }

    const driverIds = prediction.picks;
    const driverMap = new Map<
      string,
      {
        code: string;
        team?: string;
        displayName?: string;
        number?: number;
        nationality?: string;
      }
    >();
    const drivers = await Promise.all(
      driverIds.map((driverId) => getOnce(ctx, driverId)),
    );
    for (const driver of drivers) {
      if (driver) {
        driverMap.set(String(driver._id), {
          code: driver.code,
          team: driver.team,
          displayName: driver.displayName,
          number: driver.number,
          nationality: driver.nationality,
        });
      }
    }

    const picks: Array<PickEnrichment> = driverIds.map((driverId, index) => {
      const d = driverMap.get(String(driverId));
      return {
        code: d?.code ?? '???',
        team: d?.team,
        displayName: d?.displayName,
        number: d?.number,
        nationality: d?.nationality,
        predictedPosition: index + 1,
        points: 0,
      };
    });

    return { picks, h2hScore: null };
  }

  const [score, h2hRecord] = await Promise.all([
    ctx.db
      .query('scores')
      .withIndex('by_user_race_session', (q) =>
        q
          .eq('userId', userId)
          .eq('raceId', raceId)
          .eq('sessionType', sessionType),
      )
      .unique(),
    ctx.db
      .query('h2hScores')
      .withIndex('by_user_race_session', (q) =>
        q
          .eq('userId', userId)
          .eq('raceId', raceId)
          .eq('sessionType', sessionType),
      )
      .unique(),
  ]);

  let picks: Array<PickEnrichment> | undefined;

  if (score?.breakdown && score.breakdown.length > 0) {
    const driverMap = new Map<
      string,
      {
        code: string;
        team?: string;
        displayName?: string;
        number?: number;
        nationality?: string;
      }
    >();
    const breakdownDriverIds = [
      ...new Set(score.breakdown.map((pick) => pick.driverId)),
    ];
    const breakdownDrivers = await Promise.all(
      breakdownDriverIds.map((driverId) => getOnce(ctx, driverId)),
    );
    for (const driver of breakdownDrivers) {
      if (driver) {
        driverMap.set(String(driver._id), {
          code: driver.code,
          team: driver.team,
          displayName: driver.displayName,
          number: driver.number,
          nationality: driver.nationality,
        });
      }
    }
    picks = score.breakdown.map((pick) => {
      const d = driverMap.get(String(pick.driverId));
      return {
        code: d?.code ?? '???',
        team: d?.team,
        displayName: d?.displayName,
        number: d?.number,
        nationality: d?.nationality,
        predictedPosition: pick.predictedPosition,
        actualPosition: pick.actualPosition,
        points: pick.points,
      };
    });
  }

  return {
    picks,
    h2hScore: h2hRecord
      ? {
          correctPicks: h2hRecord.correctPicks,
          totalPicks: h2hRecord.totalPicks,
          points: h2hRecord.points,
        }
      : null,
  };
}

/**
 * Profile feed: score_published events for a specific user, most recent first.
 * Used on the profile page to show a user's result history in feed style.
 */
export const getUserFeed = query({
  args: { userId: v.id('users') },
  handler: async (ctx, args) => {
    const rawEvents = await ctx.db
      .query('feedEvents')
      .withIndex('by_user_created', (q) => q.eq('userId', args.userId))
      .order('desc')
      .take(100);

    const events = rawEvents
      .filter(
        (e) => e.type === 'score_published' || e.type === 'results_amended',
      )
      .slice(0, 50);

    const [enrichedEvents, sessions] = await Promise.all([
      Promise.all(
        events.map(async (event) => {
          const [scoreEnrichment, lineupEnrichment, authorColors] =
            await Promise.all([
              enrichScoreEvent(ctx, event),
              enrichLineupEvent(ctx, event),
              enrichAuthor(ctx, event),
            ]);
          return {
            ...event,
            ...scoreEnrichment,
            ...lineupEnrichment,
            ...authorColors,
          };
        }),
      ),
      buildSessionHeaders(ctx, events),
    ]);

    return { events: enrichedEvents, sessions };
  },
});

export async function getPersonalizedFeedPageData(
  ctx: QueryCtx,
  viewer: Doc<'users'>,
  paginationCursor: string | null,
) {
  const userIds = await getPersonalizedFeedUserIds(ctx, viewer._id);
  const { page, hasMore, nextCursor } = await buildFilteredFeedPage(
    ctx,
    userIds,
    paginationCursor,
  );

  const [enrichedEvents, sessions] = await Promise.all([
    Promise.all(
      page.map(async (event) => {
        const [
          scoreEnrichment,
          lineupEnrichment,
          newsEnrichment,
          authorColors,
        ] = await Promise.all([
          enrichScoreEvent(ctx, event),
          enrichLineupEvent(ctx, event),
          enrichNewsEvent(ctx, event),
          enrichAuthor(ctx, event),
        ]);
        return {
          ...event,
          ...scoreEnrichment,
          ...lineupEnrichment,
          ...newsEnrichment,
          ...authorColors,
        };
      }),
    ),
    buildSessionHeaders(ctx, page),
  ]);

  return { events: enrichedEvents, sessions, hasMore, nextCursor };
}

/**
 * Personalized home feed: events from the viewer + people they follow, topped
 * up with the players near them on the season board until they follow
 * {@link FEED_MIN_OTHER_PLAYERS} people.
 * Sorted by most recent first. Includes session headers for score_published events.
 * Pass `paginationCursor` from the previous page to load more results.
 */
export const getPersonalizedFeed = query({
  args: { paginationCursor: v.optional(v.string()) },
  handler: async (ctx, { paginationCursor }) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return null;
    }

    return await getPersonalizedFeedPageData(
      ctx,
      viewer,
      paginationCursor ?? null,
    );
  },
});

/**
 * Feed scoped to a league: events from all members of the league.
 * Used on the league detail page.
 * Pass `paginationCursor` from the previous page to load more results.
 */
export const getLeagueFeed = query({
  args: { leagueId: v.id('leagues'), paginationCursor: v.optional(v.string()) },
  handler: async (ctx, { leagueId, paginationCursor }) => {
    const viewer = requireViewer(await getViewer(ctx));

    const membership = await ctx.db
      .query('leagueMembers')
      .withIndex('by_league_user', (q) =>
        q.eq('leagueId', leagueId).eq('userId', viewer._id),
      )
      .unique();
    if (!membership) {
      throw new Error('Not a member of this league');
    }

    const memberUserIds = await getLeagueFeedUserIds(ctx, leagueId);
    for (const hiddenId of await getHiddenUserIds(ctx, viewer._id)) {
      memberUserIds.delete(hiddenId);
    }
    const { page, hasMore, nextCursor } = await buildFilteredFeedPage(
      ctx,
      memberUserIds,
      paginationCursor ?? null,
    );

    const [enrichedEvents, sessions] = await Promise.all([
      Promise.all(
        page.map(async (event) => {
          const [
            scoreEnrichment,
            lineupEnrichment,
            newsEnrichment,
            authorColors,
          ] = await Promise.all([
            enrichScoreEvent(ctx, event),
            enrichLineupEvent(ctx, event),
            enrichNewsEvent(ctx, event),
            enrichAuthor(ctx, event),
          ]);
          return {
            ...event,
            ...scoreEnrichment,
            ...lineupEnrichment,
            ...newsEnrichment,
            ...authorColors,
          };
        }),
      ),
      buildSessionHeaders(ctx, page),
    ]);

    return { events: enrichedEvents, sessions, hasMore, nextCursor };
  },
});

const sessionHeaderDriverValidator = v.object({
  code: v.string(),
  displayName: v.string(),
  team: v.optional(v.string()),
  number: v.optional(v.number()),
  nationality: v.optional(v.string()),
});

const feedEventDetailValidator = v.union(
  v.null(),
  v.object({
    event: schema.doc('feedEvents').extend({
      helmetColor: v.optional(paintIdValidator),
      carColor: v.optional(paintIdValidator),
      accessory: wornAccessoryValidator,
      seatMoves: v.optional(
        v.array(
          schema.tables.feedEvents.validator.fields.seatMoves.element.extend({
            outNationality: v.optional(v.string()),
            inNationality: v.optional(v.string()),
          }),
        ),
      ),
      newsSubjectDrivers: v.optional(
        v.array(
          v.object({
            code: v.string(),
            displayName: v.string(),
            team: v.union(v.string(), v.null()),
          }),
        ),
      ),
      picks: v.optional(
        v.array(
          v.object({
            code: v.string(),
            team: v.optional(v.string()),
            displayName: v.optional(v.string()),
            number: v.optional(v.number()),
            nationality: v.optional(v.string()),
            predictedPosition: v.number(),
            actualPosition: v.optional(v.number()),
            points: v.number(),
          }),
        ),
      ),
      h2hScore: v.union(
        v.null(),
        v.object({
          correctPicks: v.number(),
          totalPicks: v.number(),
          points: v.number(),
        }),
      ),
    }),
    session: v.union(
      v.null(),
      v.object({
        raceName: v.string(),
        sessionType: v.string(),
        raceSlug: v.optional(v.string()),
        top5: v.array(sessionHeaderDriverValidator),
        h2h: v.array(
          v.object({
            team: v.string(),
            winner: sessionHeaderDriverValidator,
            loser: sessionHeaderDriverValidator,
          }),
        ),
      }),
    ),
  }),
);

async function loadFeedEvent(ctx: QueryCtx, feedEventId: Id<'feedEvents'>) {
  const event = await ctx.db.get(feedEventId);
  if (!event || event.type === 'streak_milestone') {
    return null;
  }

  // News is the one event a signed-out reader may open: the Discord #news
  // post links here. It is public already, since an embargoed item has no
  // feed event until its release and a retracted one loses it. Everything
  // else is a player's own activity.
  if (event.type !== 'race_news' && !(await getViewer(ctx))) {
    return null;
  }

  const [
    scoreEnrichment,
    lineupEnrichment,
    newsEnrichment,
    authorColors,
    sessions,
  ] = await Promise.all([
    enrichScoreEvent(ctx, event),
    enrichLineupEvent(ctx, event),
    enrichNewsEvent(ctx, event),
    enrichAuthor(ctx, event),
    buildSessionHeaders(ctx, [event]),
  ]);

  const sessionKey =
    event.raceId && event.sessionType
      ? `${event.raceId}_${event.sessionType}`
      : null;

  return {
    event: {
      ...event,
      ...scoreEnrichment,
      ...lineupEnrichment,
      ...newsEnrichment,
      ...authorColors,
    },
    session: sessionKey ? (sessions[sessionKey] ?? null) : null,
  };
}

export const getFeedEvent = query({
  args: { feedEventId: v.id('feedEvents') },
  returns: feedEventDetailValidator,
  handler: async (ctx, args) => loadFeedEvent(ctx, args.feedEventId),
});

/** URL and push-link references are untrusted strings, not typed document IDs. */
export const getFeedEventByRef = query({
  args: { ref: v.string() },
  returns: feedEventDetailValidator,
  handler: async (ctx, { ref }) => {
    const feedEventId = ctx.db.normalizeId('feedEvents', ref);
    return feedEventId ? loadFeedEvent(ctx, feedEventId) : null;
  },
});

// ============ Backfill ============

/**
 * Backfill session_locked feed events for a specific race+session.
 * Use this when the scheduler failed to fire (e.g. race wasn't scheduled via adminUpsertRace).
 * Safe to run on production — idempotent, skips users who already have an event.
 *
 * Run via:
 *   npx convex run feed:backfillSessionLockFeedEvents '{"raceId": "<id>", "sessionType": "quali"}'
 * (internal only — not exposed on the public Convex API)
 */
export const backfillSessionLockFeedEvents = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (ctx, args) => {
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }

    const now = Date.now();
    if (!isSessionLockedAt(race, args.sessionType, now)) {
      throw new Error(
        `Cannot backfill session_locked feed events before ${args.sessionType} lock`,
      );
    }

    const created = await writeSessionLockFeedEvents(
      ctx,
      race,
      args.sessionType,
      now,
    );

    return { created };
  },
});

/**
 * Backfill score_published feed events for all published results in a season.
 * Safe to run on production — fully idempotent (upserts, never duplicates).
 * Uses real publishedAt timestamps so events appear at the correct time in the feed.
 *
 * Run via:
 *   npx convex run feed:backfillFeedEventsForSeason
 *   npx convex run feed:backfillFeedEventsForSeason '{"season": 2026}'
 * (internal only — not exposed on the public Convex API)
 */
export const backfillFeedEventsForSeason = internalMutation({
  args: {
    season: v.optional(v.number()),
    startAfterRound: v.optional(v.number()),
    created: v.optional(v.number()),
    updated: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const season = args.season ?? (await getCurrentSeason(ctx));
    const startAfterRound = args.startAfterRound ?? 0;
    let created = args.created ?? 0;
    let updated = args.updated ?? 0;

    const races = await ctx.db
      .query('races')
      .withIndex('by_season_round', (q) =>
        q.eq('season', season).gt('round', startAfterRound),
      )
      .order('asc')
      .take(FEED_BACKFILL_RACES_PER_BATCH);

    if (races.length === 0) {
      return { season, created, updated, done: true };
    }

    for (const race of races) {
      const delta = await backfillScorePublishedFeedEventsForRace(ctx, race);
      created += delta.created;
      updated += delta.updated;
    }

    const lastRace = races[races.length - 1];
    await ctx.scheduler.runAfter(0, internal.feed.backfillFeedEventsForSeason, {
      season,
      startAfterRound: lastRace.round,
      created,
      updated,
    });

    return {
      season,
      created,
      updated,
      done: false,
      lastProcessedRound: lastRace.round,
    };
  },
});

// ============ Cleanup (for rollbacks) ============

/** Delete all feed events for a session (called when results are rolled back). */
export const deleteFeedEventsForSession = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  handler: async (ctx, args) => {
    for await (const event of ctx.db
      .query('feedEvents')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      await ctx.db.delete(event._id);
    }
  },
});

/**
 * Undo feed resurfacing from a correction while retaining its current scores.
 * The original score cards return to their publication date; in-app and push
 * amendment notices are separate records and are not touched.
 */
export const restoreScoreFeedEventsForSession = internalMutation({
  args: {
    raceId: v.id('races'),
    sessionType: sessionTypeValidator,
  },
  returns: v.object({ restored: v.number() }),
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

    let restored = 0;
    for await (const event of ctx.db
      .query('feedEvents')
      .withIndex('by_race_session', (q) =>
        q.eq('raceId', args.raceId).eq('sessionType', args.sessionType),
      )) {
      if (event.type !== 'results_amended') {
        continue;
      }
      await ctx.db.patch(event._id, {
        type: 'score_published',
        previousPoints: undefined,
        amendmentNote: undefined,
        createdAt: result.publishedAt,
        feedSort: await feedSortFor(ctx, {
          raceId: args.raceId,
          createdAt: result.publishedAt,
        }),
      });
      restored += 1;
    }
    return { restored };
  },
});

/**
 * Give every stored event the key the feed is now ordered by. Idempotent: an
 * event whose key is already right is left alone, so this runs on every deploy.
 *
 * Walks the table in arrival order, because an event about no race takes the
 * weekend that was at the top of the feed when it arrived, which is the latest
 * weekend of anything that arrived before it.
 */
export const backfillFeedSort = internalMutation({
  args: {},
  returns: v.object({ scanned: v.number(), patched: v.number() }),
  handler: async (ctx) => {
    const races = new Map<Id<'races'>, Doc<'races'> | null>();
    let topWeekend = '0000-00';
    let scanned = 0;
    let patched = 0;
    for await (const event of ctx.db
      .query('feedEvents')
      .withIndex('by_created')
      .order('asc')) {
      scanned += 1;
      let race: Doc<'races'> | null = null;
      if (event.raceId !== undefined) {
        if (!races.has(event.raceId)) {
          races.set(event.raceId, await ctx.db.get(event.raceId));
        }
        race = races.get(event.raceId) ?? null;
      }
      const feedSort = race
        ? formatFeedSort(race, event.createdAt)
        : event.season !== undefined && event.round !== undefined
          ? formatFeedSort(
              { season: event.season, round: event.round },
              event.createdAt,
            )
          : `${topWeekend}:${String(event.createdAt).padStart(13, '0')}`;
      const weekend = feedSortWeekend(feedSort);
      if (weekend > topWeekend) {
        topWeekend = weekend;
      }
      if (event.feedSort !== feedSort) {
        await ctx.db.patch(event._id, { feedSort });
        patched += 1;
      }
    }
    return { scanned, patched };
  },
});
