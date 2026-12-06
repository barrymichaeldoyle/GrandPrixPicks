import {
  getSessionsForWeekend,
  type SessionType,
} from '@grandprixpicks/shared/sessions';
import { v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { query } from './_generated/server';
import { internalMutation, mutation } from './lib/standingsMutations';
import {
  getOrCreateViewer,
  getViewer,
  requireAdmin,
  requireViewer,
} from './lib/auth';
import { scheduleSessionLockNotifications } from './inAppNotifications';
import { getRaceTimeZoneFromSlug } from './lib/raceTimezones';
import type { SessionCapability } from './lib/weekendCapabilities';
import { deriveSessionCapability } from './lib/weekendCapabilities';
import {
  calendarRaces,
  loadCurrentLockedRace,
  loadLastStartedRace,
  loadNextUpcomingRace,
} from './lib/calendarRaces';
import { getCurrentSeason } from './lib/season';
import { isOwnPick } from './lib/ownPicks';

const raceStatusValidator = v.union(
  v.literal('upcoming'),
  v.literal('locked'),
  v.literal('finished'),
);

/**
 * How long a `locked` race stays the current weekend, measured from its race
 * start (`predictionLockAt`).
 *
 * `locked` only clears when the race session's result is published, in
 * results.ts. A weekend whose result never lands therefore stays `locked`
 * forever, and without a bound here it pins the picks surface to that race for
 * good: the home countdown moves on to the next round while the picks screen
 * sits on a months-old locked weekend. That is not hypothetical, it is what the
 * dev deployment does today with round 3 still locked from March.
 *
 * 72 hours is the full automatic reconciliation window from
 * lib/recheckSchedule (3h + 9h + 60h). While reconciliation is still running
 * the weekend is genuinely live and should stay in front of the player. Past
 * it, a race still marked `locked` is stuck rather than current, so fall
 * through to the next upcoming race.
 */
const LOCKED_WEEKEND_GRACE_MS = 72 * 60 * 60 * 1000;

type PredictionRace = {
  _id: string;
  season: number;
  round: number;
  status: string;
  predictionLockAt: number;
};

export function findQuickPickRace<T extends PredictionRace>(
  races: Array<T>,
  now: number,
): T | null {
  const lockedRace =
    races
      .filter(
        (race) =>
          race.status === 'locked' &&
          race.predictionLockAt > now - LOCKED_WEEKEND_GRACE_MS,
      )
      .sort((a, b) => b.predictionLockAt - a.predictionLockAt)[0] ?? null;

  return lockedRace ?? findNextPredictionRace(races, now);
}

export function findNextPredictionRace<T extends PredictionRace>(
  races: Array<T>,
  now: number,
): T | null {
  return (
    races
      .filter(
        (race) =>
          race.status !== 'cancelled' &&
          race.status !== 'finished' &&
          race.predictionLockAt > now,
      )
      .sort((a, b) => {
        if (a.season !== b.season) {
          return a.season - b.season;
        }
        return a.round - b.round;
      })[0] ?? null
  );
}

export function getPredictionOpenAtFromRaces<T extends PredictionRace>(
  races: Array<T>,
  race: T,
): number | null {
  const previousRace =
    races
      .filter(
        (candidate) =>
          candidate.season === race.season &&
          candidate.round < race.round &&
          candidate.status !== 'cancelled',
      )
      .sort((a, b) => b.round - a.round)
      .at(0) ?? null;

  return previousRace?.predictionLockAt ?? null;
}

export const listRaces = query({
  args: { season: v.optional(v.number()) },
  handler: async (ctx, args) => {
    if (args.season !== undefined) {
      return calendarRaces(
        await ctx.db
          .query('races')
          .withIndex('by_season_round', (q) => q.eq('season', args.season!))
          .take(40),
      );
    }

    const races = await ctx.db
      .query('races')
      .withIndex('by_season_round')
      .take(100);

    return calendarRaces(races).sort((a, b) => {
      if (a.season !== b.season) {
        return a.season - b.season;
      }
      return a.round - b.round;
    });
  },
});

/**
 * The season the app is currently in, for callers that need the number itself
 * (page titles, structured data, a league being created for "this season").
 */
export const getCurrentSeasonNumber = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => await getCurrentSeason(ctx),
});

/**
 * The current season's races, with the season they belong to.
 *
 * One query rather than "ask which season, then ask for its races", because
 * the second call would have to wait for the first and this pair sits in the
 * SSR path of both the calendar and the leaderboard.
 */
export const listCurrentSeason = query({
  args: {},
  handler: async (ctx) => {
    const season = await getCurrentSeason(ctx);
    const races = calendarRaces(
      await ctx.db
        .query('races')
        .withIndex('by_season_round', (q) => q.eq('season', season))
        .take(40),
    );
    return { season, races };
  },
});

export const getNextRace = query({
  args: {},
  handler: async (ctx): Promise<Doc<'races'> | null> => {
    return await loadNextUpcomingRace(ctx, Date.now());
  },
});

export const getQuickPickRace = query({
  args: {},
  handler: async (ctx): Promise<Doc<'races'> | null> => {
    const now = Date.now();
    return (
      (await loadCurrentLockedRace(ctx, now, LOCKED_WEEKEND_GRACE_MS)) ??
      (await loadNextUpcomingRace(ctx, now))
    );
  },
});

/**
 * The mobile-oriented current-weekend query (MVP plan, backend item 1+2).
 * Returns the same race `getQuickPickRace` would show — the in-progress
 * locked race if one exists, otherwise the next submittable race — plus a
 * server-derived capability for every session in the weekend, so clients
 * don't re-implement lock/eligibility rules. Mutations remain the final
 * authority on writes.
 */
export type CurrentWeekendPayload = {
  race: Doc<'races'>;
  serverNow: number;
  isSubmittable: boolean;
  sessions: SessionCapability[];
};

/**
 * The body of {@link getCurrentWeekend}, callable from another query.
 *
 * Extracted so `home.getDashboardPageData` can return this exact value rather
 * than a parallel re-derivation of it. The dashboard seeds its query cache from
 * that aggregate under this query's own cache key, so the two must not be
 * merely similar: a drift between them would put a shape in the cache that the
 * live subscription then contradicts on its first update.
 */
export async function loadCurrentWeekend(
  ctx: QueryCtx,
): Promise<CurrentWeekendPayload | null> {
  {
    const now = Date.now();
    const viewer = await getViewer(ctx);

    const race =
      (await loadCurrentLockedRace(ctx, now, LOCKED_WEEKEND_GRACE_MS)) ??
      (await loadNextUpcomingRace(ctx, now));

    if (!race) {
      return null;
    }

    // Mirrors the submission mutations' race check: only the next `upcoming`
    // race with its final lock in the future accepts writes.
    const isSubmittable =
      race.status === 'upcoming' && race.predictionLockAt > now;

    const lockAtBySession: Record<SessionType, number | undefined> = {
      quali: race.qualiLockAt,
      sprint_quali: race.sprintQualiLockAt,
      sprint: race.sprintLockAt,
      race: race.predictionLockAt,
    };

    const sessions = await Promise.all(
      getSessionsForWeekend(Boolean(race.hasSprint)).map(
        async (sessionType) => {
          const [result, top5, h2h] = await Promise.all([
            ctx.db
              .query('results')
              .withIndex('by_race_session', (q) =>
                q.eq('raceId', race._id).eq('sessionType', sessionType),
              )
              .first(),
            viewer
              ? ctx.db
                  .query('predictions')
                  .withIndex('by_user_race_session', (q) =>
                    q
                      .eq('userId', viewer._id)
                      .eq('raceId', race._id)
                      .eq('sessionType', sessionType),
                  )
                  .first()
              : Promise.resolve(null),
            viewer
              ? ctx.db
                  .query('h2hPredictions')
                  .withIndex('by_user_race_session', (q) =>
                    q
                      .eq('userId', viewer._id)
                      .eq('raceId', race._id)
                      .eq('sessionType', sessionType),
                  )
                  .first()
              : Promise.resolve(null),
          ]);

          return deriveSessionCapability({
            sessionType,
            lockAt: lockAtBySession[sessionType],
            now,
            isSignedIn: viewer !== null,
            raceIsSubmittable: isSubmittable,
            hasResult: result !== null,
            // A pick written at the lock from the player's default picks
            // (`defaultPicks.ts`) is not the player having picked. A session's
            // rows are either all theirs or all the default's: the default is
            // only applied to a session with none of their own.
            hasTop5: top5 !== null && isOwnPick(top5),
            hasH2H: h2h !== null && isOwnPick(h2h),
          });
        },
      ),
    );

    return { race, serverNow: now, isSubmittable, sessions };
  }
}

export const getCurrentWeekend = query({
  args: {},
  handler: async (ctx): Promise<CurrentWeekendPayload | null> =>
    await loadCurrentWeekend(ctx),
});

export const getRace = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.raceId);
  },
});

export const getRaceBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('races')
      .withIndex('by_slug', (q) => q.eq('slug', args.slug))
      .unique();
  },
});

/**
 * When predictions open for this race (previous non-cancelled race's final prediction lock).
 * Null for round 1 (no previous race).
 */
export const getPredictionOpenAt = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const race = await ctx.db.get(args.raceId);
    if (!race || race.round <= 1) {
      return null;
    }

    const seasonRaces = await ctx.db
      .query('races')
      .withIndex('by_season_round', (q) => q.eq('season', race.season))
      .take(race.round - 1);
    return getPredictionOpenAtFromRaces(seasonRaces, race);
  },
});

/**
 * Returns the most relevant race for the weekend leaderboard:
 * - If the current/next race's first session has already started (lock time passed), return it.
 * - Otherwise, return the most recently finished race.
 */
export const getWeekendLeaderboardRace = query({
  args: { season: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const now = Date.now();
    const season = args.season ?? (await getCurrentSeason(ctx));
    // With no season asked for, a season that has not raced yet (next year's
    // calendar, seeded over the winter) has no weekend to show: the board is
    // still the last weekend anyone raced.
    const lastRaced =
      args.season === undefined ? await loadLastStartedRace(ctx, now) : null;

    const races = await ctx.db
      .query('races')
      .withIndex('by_season_round', (q) => q.eq('season', season))
      .take(40);
    const seasonRaces = races
      .filter((r) => r.season === season && r.status !== 'cancelled')
      .sort((a, b) => a.round - b.round);

    if (seasonRaces.length === 0) {
      return lastRaced;
    }

    // Find the next/current non-finished race
    const currentRace = seasonRaces.find((r) => r.status !== 'finished');

    if (currentRace) {
      // First session lock time: sprint weekends start with sprint quali
      const firstSessionLockAt = currentRace.hasSprint
        ? (currentRace.sprintQualiLockAt ?? currentRace.qualiLockAt)
        : currentRace.qualiLockAt;

      if (firstSessionLockAt !== undefined && now >= firstSessionLockAt) {
        return currentRace;
      }
    }

    // Fall back to the last finished race
    const finishedRaces = seasonRaces.filter((r) => r.status === 'finished');
    if (finishedRaces.length > 0) {
      return finishedRaces[finishedRaces.length - 1];
    }

    return lastRaced ?? currentRace ?? null;
  },
});

export const adminUpsertRace = mutation({
  args: {
    raceId: v.optional(v.id('races')),
    season: v.number(),
    round: v.number(),
    name: v.string(),
    slug: v.string(),
    timeZone: v.optional(v.string()),
    raceStartAt: v.number(),
    predictionLockAt: v.number(),
    status: raceStatusValidator,
  },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    requireAdmin(viewer);

    const now = Date.now();
    const timeZone = args.timeZone ?? getRaceTimeZoneFromSlug(args.slug);

    if (args.raceId) {
      await ctx.db.patch(args.raceId, {
        season: args.season,
        round: args.round,
        name: args.name,
        slug: args.slug,
        timeZone,
        raceStartAt: args.raceStartAt,
        predictionLockAt: args.predictionLockAt,
        status: args.status,
        updatedAt: now,
      });
      const updatedRace = await ctx.db.get(args.raceId);
      if (updatedRace) {
        await scheduleSessionLockNotifications(ctx, updatedRace);
      }
      return args.raceId;
    }

    const newRaceId = await ctx.db.insert('races', {
      season: args.season,
      round: args.round,
      name: args.name,
      slug: args.slug,
      timeZone,
      raceStartAt: args.raceStartAt,
      predictionLockAt: args.predictionLockAt,
      status: args.status,
      createdAt: now,
      updatedAt: now,
    });
    const newRace = await ctx.db.get(newRaceId);
    if (newRace) {
      await scheduleSessionLockNotifications(ctx, newRace);
    }
    return newRaceId;
  },
});

export const adminCancelRace = mutation({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    requireAdmin(viewer);

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }

    // Cancel the scheduled email reminder if one is queued
    if (race.reminderScheduledId) {
      try {
        await ctx.scheduler.cancel(
          race.reminderScheduledId as Id<'_scheduled_functions'>,
        );
      } catch {
        // Already ran or was cancelled — safe to ignore
      }
    }

    await ctx.db.patch(args.raceId, {
      status: 'cancelled',
      reminderScheduledId: undefined,
      updatedAt: Date.now(),
    });
  },
});

export const adminRestoreRace = mutation({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const viewer = requireViewer(await getOrCreateViewer(ctx));
    requireAdmin(viewer);

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }

    await ctx.db.patch(args.raceId, {
      status: 'upcoming',
      updatedAt: Date.now(),
    });
  },
});

/**
 * CLI/dashboard only — not callable from the public Convex API.
 * Run via: scripts/gpp.mjs run --prod races:emergencySetRaceStatus \
 *   '{"raceId":"...","status":"upcoming"}'
 */
export const emergencySetRaceStatus = internalMutation({
  args: {
    raceId: v.id('races'),
    status: v.union(
      v.literal('upcoming'),
      v.literal('locked'),
      v.literal('finished'),
      v.literal('cancelled'),
    ),
  },
  handler: async (ctx, args) => {
    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }
    const previous = race.status;
    await ctx.db.patch(args.raceId, {
      status: args.status,
      updatedAt: Date.now(),
    });
    return { ok: true, previous, status: args.status };
  },
});
