import { isPublicRow } from './lib/familyPlayers';
import { v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { query } from './_generated/server';
import { getViewer } from './lib/auth';
import { getReportingSeason } from './lib/season';
import {
  assignCompetitionRanks,
  clampLeaderboardPagination,
  mapRaceScoresToLeaderboardEntries,
  mapRowsToLeaderboardEntries,
  streamRankedLeaderboardRows,
} from './lib/leaderboard';
import { ANONYMOUS_NAME } from '@grandprixpicks/shared/displayName';
import {
  getSessionsForWeekend,
  type SessionType,
} from '@grandprixpicks/shared/sessions';
import {
  toBoardEntry,
  toPlayerColors,
  toPublicEntry,
  toUserIdentity,
  type UserIdentity,
} from './lib/userIdentity';
import { sessionTypeValidator } from './lib/validators';

type CombinedRow = UserIdentity & {
  userId: Id<'users'>;
  top5Points: number;
  h2hPoints: number;
  raceCount: number;
};

function sortCombinedRows(rows: ReadonlyArray<CombinedRow>) {
  return [...rows].sort((a, b) => {
    const aTotal = a.top5Points + a.h2hPoints;
    const bTotal = b.top5Points + b.h2hPoints;
    if (aTotal !== bTotal) {
      return bTotal - aTotal;
    }
    return String(a.userId).localeCompare(String(b.userId));
  });
}

function buildCombinedViewerEntry(
  rankedRows: ReadonlyArray<CombinedRow & { rank: number }>,
  viewer: Awaited<ReturnType<typeof getViewer>>,
) {
  if (!viewer) {
    return null;
  }

  const row = rankedRows.find((r) => r.userId === viewer._id);
  if (!row) {
    return null;
  }

  return {
    rank: row.rank,
    userId: viewer._id,
    username: viewer.username ?? ANONYMOUS_NAME,
    displayName: viewer.displayName,
    avatarUrl: viewer.avatarUrl,
    ...toPlayerColors(viewer),
    points: row.top5Points + row.h2hPoints,
    top5Points: row.top5Points,
    h2hPoints: row.h2hPoints,
    raceCount: row.raceCount,
    isViewer: true,
  };
}

async function getLeagueMemberIds(
  ctx: QueryCtx,
  leagueId: Id<'leagues'>,
): Promise<Set<string>> {
  const memberIds = new Set<string>();
  for await (const member of ctx.db
    .query('leagueMembers')
    .withIndex('by_league', (q) => q.eq('leagueId', leagueId))) {
    memberIds.add(member.userId);
  }
  return memberIds;
}

export async function getFollowedUserIds(
  ctx: QueryCtx,
  followerId: Id<'users'>,
): Promise<Set<string>> {
  const followedUserIds = new Set<string>([followerId]);
  for await (const follow of ctx.db
    .query('follows')
    .withIndex('by_follower', (q) => q.eq('followerId', followerId))) {
    followedUserIds.add(follow.followeeId);
  }
  return followedUserIds;
}

export async function getDefaultLeaderboardSeason(ctx: QueryCtx) {
  return await getReportingSeason(ctx);
}

export async function loadCombinedSeasonRows(
  ctx: QueryCtx,
  params: {
    season: number;
    includeRow?: (userId: Id<'users'>) => boolean;
    /** League boards only: see `streamRankedLeaderboardRows`. */
    includeFamilyPlayers?: boolean;
  },
) {
  const extraFilter = params.includeRow ?? (() => true);
  function includeRow(userId: Id<'users'>, row: { familyPlayer?: boolean }) {
    return (
      (params.includeFamilyPlayers || isPublicRow(row)) && extraFilter(userId)
    );
  }
  const userMap = new Map<string, CombinedRow>();

  for await (const row of ctx.db
    .query('seasonStandings')
    .withIndex('by_season_points', (q) => q.eq('season', params.season))
    .order('desc')) {
    if (!includeRow(row.userId, row)) {
      continue;
    }
    userMap.set(row.userId, {
      userId: row.userId,
      ...toUserIdentity(row),
      top5Points: row.totalPoints,
      h2hPoints: 0,
      raceCount: row.raceCount,
    });
  }

  for await (const row of ctx.db
    .query('h2hSeasonStandings')
    .withIndex('by_season_points', (q) => q.eq('season', params.season))
    .order('desc')) {
    if (!includeRow(row.userId, row)) {
      continue;
    }
    const existing = userMap.get(row.userId);
    if (existing) {
      existing.h2hPoints = row.totalPoints;
      existing.raceCount = Math.max(existing.raceCount, row.raceCount);
      continue;
    }
    userMap.set(row.userId, {
      userId: row.userId,
      ...toUserIdentity(row),
      top5Points: 0,
      h2hPoints: row.totalPoints,
      raceCount: row.raceCount,
    });
  }

  const sorted = sortCombinedRows([...userMap.values()]);
  return assignCompetitionRanks(
    sorted,
    (row) => row.top5Points + row.h2hPoints,
  );
}

export const getSeasonLeaderboard = query({
  args: {
    season: v.optional(v.number()),
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const season = args.season ?? (await getDefaultLeaderboardSeason(ctx));
    const { limit, offset } = clampLeaderboardPagination(
      args.limit,
      args.offset,
    );

    const ranked = await streamRankedLeaderboardRows(
      ctx.db
        .query('seasonStandings')
        .withIndex('by_season_points', (q) => q.eq('season', season))
        .order('desc'),
      { offset, limit, viewerId: viewer?._id },
    );

    const enrichedRows = mapRowsToLeaderboardEntries(
      ranked.pageRows,
      viewer?._id,
    ).map((entry) => toBoardEntry(entry, viewer));

    const viewerEntry =
      viewer && ranked.viewerRank !== null && ranked.viewerRow
        ? toBoardEntry(
            {
              rank: ranked.viewerRank,
              userId: viewer._id,
              username: viewer.username ?? ANONYMOUS_NAME,
              displayName: viewer.displayName,
              avatarUrl: viewer.avatarUrl,
              ...toPlayerColors(viewer),
              points: ranked.viewerRow.totalPoints,
              raceCount: ranked.viewerRow.raceCount,
              isViewer: true,
            },
            viewer,
          )
        : null;

    return {
      entries: enrichedRows,
      totalCount: ranked.totalCount,
      hasMore: ranked.hasMore,
      viewerEntry,
    };
  },
});

export const getFriendsLeaderboard = query({
  args: {
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return { entries: [], totalCount: 0, hasMore: false, viewerEntry: null };
    }

    const { limit, offset } = clampLeaderboardPagination(
      args.limit,
      args.offset,
    );

    const friendIds = await getFollowedUserIds(ctx, viewer._id);
    const season = await getDefaultLeaderboardSeason(ctx);

    const ranked = await streamRankedLeaderboardRows(
      ctx.db
        .query('seasonStandings')
        .withIndex('by_season_points', (q) => q.eq('season', season))
        .order('desc'),
      {
        offset,
        limit,
        viewerId: viewer._id,
        includeRow: (row) => friendIds.has(row.userId),
      },
    );

    const enrichedRows = mapRowsToLeaderboardEntries(
      ranked.pageRows,
      viewer._id,
    );

    const viewerEntry =
      ranked.viewerRank !== null && ranked.viewerRow
        ? {
            rank: ranked.viewerRank,
            userId: viewer._id,
            username: viewer.username ?? ANONYMOUS_NAME,
            displayName: viewer.displayName,
            avatarUrl: viewer.avatarUrl,
            ...toPlayerColors(viewer),
            points: ranked.viewerRow.totalPoints,
            raceCount: ranked.viewerRow.raceCount,
            isViewer: true,
          }
        : null;

    return {
      entries: enrichedRows,
      totalCount: ranked.totalCount,
      hasMore: ranked.hasMore,
      viewerEntry,
    };
  },
});

export const getFriendsH2HLeaderboard = query({
  args: {
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return { entries: [], totalCount: 0, hasMore: false, viewerEntry: null };
    }

    const { limit, offset } = clampLeaderboardPagination(
      args.limit,
      args.offset,
    );

    const friendIds = await getFollowedUserIds(ctx, viewer._id);
    const season = await getDefaultLeaderboardSeason(ctx);

    const ranked = await streamRankedLeaderboardRows(
      ctx.db
        .query('h2hSeasonStandings')
        .withIndex('by_season_points', (q) => q.eq('season', season))
        .order('desc'),
      {
        offset,
        limit,
        viewerId: viewer._id,
        includeRow: (row) => friendIds.has(row.userId),
      },
    );

    const viewerEntry =
      ranked.viewerRank !== null && ranked.viewerRow
        ? {
            rank: ranked.viewerRank,
            userId: viewer._id,
            username: viewer.username ?? ANONYMOUS_NAME,
            displayName: viewer.displayName,
            avatarUrl: viewer.avatarUrl,
            ...toPlayerColors(viewer),
            points: ranked.viewerRow.totalPoints,
            raceCount: ranked.viewerRow.raceCount,
            correctPicks: ranked.viewerRow.correctPicks,
            totalPicks: ranked.viewerRow.totalPicks,
            isViewer: true,
          }
        : null;

    const enrichedRows = ranked.pageRows.map((row) => {
      const isViewer = row.userId === viewer._id;
      return {
        rank: row.rank,
        userId: row.userId,
        username: row.username ?? ANONYMOUS_NAME,
        displayName: row.displayName,
        avatarUrl: row.avatarUrl,
        ...toPlayerColors(row),
        points: row.totalPoints,
        raceCount: row.raceCount,
        correctPicks: row.correctPicks,
        totalPicks: row.totalPicks,
        isViewer,
      };
    });

    return {
      entries: enrichedRows,
      totalCount: ranked.totalCount,
      hasMore: ranked.hasMore,
      viewerEntry,
    };
  },
});

export const getLeagueLeaderboard = query({
  args: {
    leagueId: v.id('leagues'),
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const league = await ctx.db.get(args.leagueId);
    const memberIds = await getLeagueMemberIds(ctx, args.leagueId);

    if (!viewer || !league || !memberIds.has(viewer._id)) {
      return { entries: [], totalCount: 0, hasMore: false, viewerEntry: null };
    }

    const { limit, offset } = clampLeaderboardPagination(
      args.limit,
      args.offset,
    );

    const ranked = await streamRankedLeaderboardRows(
      ctx.db
        .query('seasonStandings')
        .withIndex('by_season_points', (q) => q.eq('season', league.season))
        .order('desc'),
      {
        offset,
        limit,
        viewerId: viewer._id,
        includeRow: (row) => memberIds.has(row.userId),
        includeFamilyPlayers: true,
      },
    );

    const enrichedRows = mapRowsToLeaderboardEntries(
      ranked.pageRows,
      viewer._id,
    );

    const viewerEntry =
      ranked.viewerRank !== null && ranked.viewerRow
        ? {
            rank: ranked.viewerRank,
            userId: viewer._id,
            username: viewer.username ?? ANONYMOUS_NAME,
            displayName: viewer.displayName,
            avatarUrl: viewer.avatarUrl,
            ...toPlayerColors(viewer),
            points: ranked.viewerRow.totalPoints,
            raceCount: ranked.viewerRow.raceCount,
            isViewer: true,
          }
        : null;

    return {
      entries: enrichedRows,
      totalCount: ranked.totalCount,
      hasMore: ranked.hasMore,
      viewerEntry,
    };
  },
});

/**
 * The body of {@link getCombinedSeasonLeaderboard}, callable from another
 * query. Shared with `home.getDashboardPageData`.
 */
export async function loadCombinedSeasonLeaderboard(
  ctx: QueryCtx,
  args: { season?: number; limit?: number; offset?: number },
) {
  {
    const viewer = await getViewer(ctx);
    const season = args.season ?? (await getDefaultLeaderboardSeason(ctx));
    const { limit, offset } = clampLeaderboardPagination(
      args.limit,
      args.offset,
    );

    const allRows = await loadCombinedSeasonRows(ctx, { season });
    const viewerEntry = buildCombinedViewerEntry(allRows, viewer);

    const paginatedRows = allRows.slice(offset, offset + limit);
    const hasMore = offset + limit < allRows.length;

    const entries = paginatedRows.map((row) =>
      toBoardEntry(
        {
          rank: row.rank,
          userId: row.userId,
          username: row.username ?? ANONYMOUS_NAME,
          displayName: row.displayName,
          avatarUrl: row.avatarUrl,
          ...toPlayerColors(row),
          points: row.top5Points + row.h2hPoints,
          top5Points: row.top5Points,
          h2hPoints: row.h2hPoints,
          raceCount: row.raceCount,
          isViewer: viewer ? row.userId === viewer._id : false,
        },
        viewer,
      ),
    );

    // The season ranked, so a caller can label the board with it: between
    // seasons the calendar's season is already the next one.
    return {
      season,
      entries,
      totalCount: allRows.length,
      hasMore,
      viewerEntry,
    };
  }
}

export const getCombinedSeasonLeaderboard = query({
  args: {
    season: v.optional(v.number()),
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
  },
  handler: async (ctx, args) => await loadCombinedSeasonLeaderboard(ctx, args),
});

export const getFriendsCombinedLeaderboard = query({
  args: {
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const season = await getDefaultLeaderboardSeason(ctx);
    const viewer = await getViewer(ctx);
    if (!viewer) {
      return {
        season,
        entries: [],
        totalCount: 0,
        hasMore: false,
        viewerEntry: null,
      };
    }

    const { limit, offset } = clampLeaderboardPagination(
      args.limit,
      args.offset,
    );

    const friendIds = await getFollowedUserIds(ctx, viewer._id);

    const allRows = await loadCombinedSeasonRows(ctx, {
      season,
      includeRow: (userId) => friendIds.has(userId),
    });
    const viewerEntry = buildCombinedViewerEntry(allRows, viewer);

    const paginatedRows = allRows.slice(offset, offset + limit);
    const hasMore = offset + limit < allRows.length;

    const entries = paginatedRows.map((row) => ({
      rank: row.rank,
      userId: row.userId,
      username: row.username ?? ANONYMOUS_NAME,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      ...toPlayerColors(row),
      points: row.top5Points + row.h2hPoints,
      top5Points: row.top5Points,
      h2hPoints: row.h2hPoints,
      raceCount: row.raceCount,
      isViewer: row.userId === viewer._id,
    }));

    return {
      season,
      entries,
      totalCount: allRows.length,
      hasMore,
      viewerEntry,
    };
  },
});

/**
 * One race weekend's board, optionally narrowed to a single session.
 *
 * Without `sessionType` this sums every session of the weekend, which is the
 * right answer for someone who played all of them and the wrong one for
 * someone who found the game on Sunday morning: they are ranked on one
 * session's points against people who banked four, and finish near the bottom
 * of a board they were never in. Narrowing to a session ranks them against the
 * picks they actually made.
 *
 * `by_race_session` is keyed `(raceId, sessionType)`, so the narrow read is a
 * smaller scan than the whole-weekend one rather than a filter over it.
 */
export const getCombinedRaceLeaderboard = query({
  args: {
    raceId: v.id('races'),
    friendsOnly: v.optional(v.boolean()),
    sessionType: v.optional(sessionTypeValidator),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);

    if (args.friendsOnly && !viewer) {
      return {
        status: 'locked' as const,
        reason: 'sign_in' as const,
        entries: [],
      };
    }

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }

    let friendIds: Set<string> | null = null;
    if (args.friendsOnly && viewer) {
      friendIds = await getFollowedUserIds(ctx, viewer._id);
    }

    type RaceEntry = UserIdentity & {
      userId: Id<'users'>;
      top5Points: number;
      h2hPoints: number;
    };

    const userMap = new Map<string, RaceEntry>();

    const sessionType = args.sessionType;

    for await (const score of ctx.db
      .query('scores')
      .withIndex('by_race_session', (q) =>
        sessionType
          ? q.eq('raceId', args.raceId).eq('sessionType', sessionType)
          : q.eq('raceId', args.raceId),
      )) {
      if (!isPublicRow(score)) {
        continue;
      }
      const existing = userMap.get(score.userId);
      if (existing) {
        existing.top5Points += score.points;
      } else {
        userMap.set(score.userId, {
          userId: score.userId,
          ...toUserIdentity(score),
          top5Points: score.points,
          h2hPoints: 0,
        });
      }
    }

    for await (const score of ctx.db
      .query('h2hScores')
      .withIndex('by_race_session', (q) =>
        sessionType
          ? q.eq('raceId', args.raceId).eq('sessionType', sessionType)
          : q.eq('raceId', args.raceId),
      )) {
      if (!isPublicRow(score)) {
        continue;
      }
      const existing = userMap.get(score.userId);
      if (existing) {
        existing.h2hPoints += score.points;
      } else {
        userMap.set(score.userId, {
          userId: score.userId,
          top5Points: 0,
          h2hPoints: score.points,
        });
      }
    }

    // Fetch user info for any entries missing username (h2h-only participants)
    const missingUserIds = [...userMap.values()]
      .filter((e) => !e.username)
      .map((e) => e.userId);

    if (missingUserIds.length > 0) {
      const users = await Promise.all(
        missingUserIds.map((id) => ctx.db.get(id)),
      );
      for (const user of users) {
        if (user) {
          const entry = userMap.get(user._id);
          if (entry) {
            Object.assign(entry, toUserIdentity(user));
          }
        }
      }
    }

    const allEntries = [...userMap.values()].filter(
      (e) => !friendIds || friendIds.has(e.userId),
    );

    const sorted = allEntries.sort((a, b) => {
      const aTotal = a.top5Points + a.h2hPoints;
      const bTotal = b.top5Points + b.h2hPoints;
      if (aTotal !== bTotal) {
        return bTotal - aTotal;
      }
      return String(a.userId).localeCompare(String(b.userId));
    });
    const ranked = assignCompetitionRanks(
      sorted,
      (row) => row.top5Points + row.h2hPoints,
    );

    const entries = ranked.map((row) =>
      toBoardEntry(
        {
          rank: row.rank,
          userId: row.userId,
          username: row.username ?? ANONYMOUS_NAME,
          displayName: row.displayName,
          avatarUrl: row.avatarUrl,
          ...toPlayerColors(row),
          points: row.top5Points + row.h2hPoints,
          top5Points: row.top5Points,
          h2hPoints: row.h2hPoints,
          isViewer: viewer ? row.userId === viewer._id : false,
        },
        viewer,
      ),
    );

    return { status: 'visible' as const, reason: null, entries };
  },
});

export const getH2HRaceLeaderboard = query({
  args: { raceId: v.id('races'), friendsOnly: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);

    if (args.friendsOnly && !viewer) {
      return {
        status: 'locked' as const,
        reason: 'sign_in' as const,
        entries: [],
      };
    }

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }

    let friendIds: Set<string> | null = null;
    if (args.friendsOnly && viewer) {
      friendIds = await getFollowedUserIds(ctx, viewer._id);
    }

    type H2HEntry = {
      userId: Id<'users'>;
      points: number;
      correctPicks: number;
      totalPicks: number;
    };

    const userMap = new Map<string, H2HEntry>();
    for await (const score of ctx.db
      .query('h2hScores')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))) {
      if (!isPublicRow(score)) {
        continue;
      }
      const existing = userMap.get(score.userId);
      if (existing) {
        existing.points += score.points;
        existing.correctPicks += score.correctPicks;
        existing.totalPicks += score.totalPicks;
      } else {
        userMap.set(score.userId, {
          userId: score.userId,
          points: score.points,
          correctPicks: score.correctPicks,
          totalPicks: score.totalPicks,
        });
      }
    }

    const filteredEntries = [...userMap.values()].filter(
      (e) => !friendIds || friendIds.has(e.userId),
    );

    const userIds = filteredEntries.map((e) => e.userId);
    const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));
    const userInfoMap = new Map(users.filter(Boolean).map((u) => [u!._id, u!]));

    const sorted = filteredEntries.sort((a, b) => {
      if (a.points !== b.points) {
        return b.points - a.points;
      }
      return String(a.userId).localeCompare(String(b.userId));
    });
    const ranked = assignCompetitionRanks(sorted, (row) => row.points);

    const entries = ranked.map((row) => {
      const user = userInfoMap.get(row.userId);
      return {
        rank: row.rank,
        userId: row.userId,
        username: user?.username ?? ANONYMOUS_NAME,
        avatarUrl: user?.avatarUrl,
        ...toPlayerColors(user),
        points: row.points,
        correctPicks: row.correctPicks,
        totalPicks: row.totalPicks,
        isViewer: viewer ? row.userId === viewer._id : false,
      };
    });

    return { status: 'visible' as const, reason: null, entries };
  },
});

export const getRaceLeaderboard = query({
  args: { raceId: v.id('races'), friendsOnly: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);

    if (args.friendsOnly && !viewer) {
      return {
        status: 'locked' as const,
        reason: 'sign_in' as const,
        entries: [],
      };
    }

    const result = await getRaceLeaderboardForViewer(ctx, args);
    if (result.status !== 'visible' || !args.friendsOnly || !viewer) {
      return result;
    }

    const friendIds = await getFollowedUserIds(ctx, viewer._id);
    const friendsOnlyEntries = result.entries.filter((e) =>
      friendIds.has(e.userId),
    );
    const filteredEntries = assignCompetitionRanks(
      friendsOnlyEntries,
      (row) => row.points,
    );

    return {
      status: 'visible' as const,
      reason: null,
      entries: filteredEntries,
    };
  },
});

export const getLeagueCombinedSeasonLeaderboard = query({
  args: {
    leagueId: v.id('leagues'),
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const league = await ctx.db.get(args.leagueId);
    const memberIds = await getLeagueMemberIds(ctx, args.leagueId);

    if (!viewer || !league || !memberIds.has(viewer._id)) {
      return { entries: [], totalCount: 0, hasMore: false, viewerEntry: null };
    }

    const { limit, offset } = clampLeaderboardPagination(
      args.limit,
      args.offset,
    );

    const allRows = await loadCombinedSeasonRows(ctx, {
      season: league.season,
      includeRow: (userId) => memberIds.has(userId),
      includeFamilyPlayers: true,
    });
    const viewerEntry = buildCombinedViewerEntry(allRows, viewer);

    const paginatedRows = allRows.slice(offset, offset + limit);
    const hasMore = offset + limit < allRows.length;

    const entries = paginatedRows.map((row) => ({
      rank: row.rank,
      userId: row.userId,
      username: row.username ?? ANONYMOUS_NAME,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      ...toPlayerColors(row),
      points: row.top5Points + row.h2hPoints,
      top5Points: row.top5Points,
      h2hPoints: row.h2hPoints,
      raceCount: row.raceCount,
      isViewer: row.userId === viewer._id,
    }));

    return { entries, totalCount: allRows.length, hasMore, viewerEntry };
  },
});

export const getLeagueH2HSeasonLeaderboard = query({
  args: {
    leagueId: v.id('leagues'),
    limit: v.optional(v.number()),
    offset: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const league = await ctx.db.get(args.leagueId);
    const memberIds = await getLeagueMemberIds(ctx, args.leagueId);

    if (!viewer || !league || !memberIds.has(viewer._id)) {
      return { entries: [], totalCount: 0, hasMore: false, viewerEntry: null };
    }

    const { limit, offset } = clampLeaderboardPagination(
      args.limit,
      args.offset,
    );

    const ranked = await streamRankedLeaderboardRows(
      ctx.db
        .query('h2hSeasonStandings')
        .withIndex('by_season_points', (q) => q.eq('season', league.season))
        .order('desc'),
      {
        offset,
        limit,
        viewerId: viewer._id,
        includeRow: (row) => memberIds.has(row.userId),
        includeFamilyPlayers: true,
      },
    );

    const viewerEntry =
      ranked.viewerRank !== null && ranked.viewerRow
        ? {
            rank: ranked.viewerRank,
            userId: viewer._id,
            username: viewer.username ?? ANONYMOUS_NAME,
            displayName: viewer.displayName,
            avatarUrl: viewer.avatarUrl,
            ...toPlayerColors(viewer),
            points: ranked.viewerRow.totalPoints,
            raceCount: ranked.viewerRow.raceCount,
            correctPicks: ranked.viewerRow.correctPicks,
            totalPicks: ranked.viewerRow.totalPicks,
            isViewer: true,
          }
        : null;

    const enrichedRows = ranked.pageRows.map((row) => ({
      rank: row.rank,
      userId: row.userId,
      username: row.username ?? ANONYMOUS_NAME,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      ...toPlayerColors(row),
      points: row.totalPoints,
      raceCount: row.raceCount,
      correctPicks: row.correctPicks,
      totalPicks: row.totalPicks,
      isViewer: row.userId === viewer._id,
    }));

    return {
      entries: enrichedRows,
      totalCount: ranked.totalCount,
      hasMore: ranked.hasMore,
      viewerEntry,
    };
  },
});

export const getLeagueRaceLeaderboard = query({
  args: {
    leagueId: v.id('leagues'),
    raceId: v.id('races'),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const memberIds = await getLeagueMemberIds(ctx, args.leagueId);

    if (!viewer || !memberIds.has(viewer._id)) {
      return {
        status: 'locked' as const,
        reason: 'sign_in' as const,
        entries: [],
      };
    }

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }

    const userMap = new Map<
      string,
      UserIdentity & {
        userId: Id<'users'>;
        points: number;
      }
    >();

    for await (const score of ctx.db
      .query('scores')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))) {
      if (!memberIds.has(score.userId)) {
        continue;
      }
      const existing = userMap.get(score.userId);
      if (existing) {
        existing.points += score.points;
        existing.username ??= score.username;
        existing.displayName ??= score.displayName;
        existing.avatarUrl ??= score.avatarUrl;
        existing.helmetColor ??= score.helmetColor;
        existing.carColor ??= score.carColor;
        existing.accessory ??= score.accessory;
      } else {
        userMap.set(score.userId, {
          userId: score.userId,
          ...toUserIdentity(score),
          points: score.points,
        });
      }
    }

    const entries = mapRaceScoresToLeaderboardEntries([
      ...userMap.values(),
    ]).map((e) => ({ ...e, isViewer: e.userId === viewer._id }));

    return { status: 'visible' as const, reason: null, entries };
  },
});

export const getLeagueCombinedRaceLeaderboard = query({
  args: {
    leagueId: v.id('leagues'),
    raceId: v.id('races'),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const memberIds = await getLeagueMemberIds(ctx, args.leagueId);

    if (!viewer || !memberIds.has(viewer._id)) {
      return {
        status: 'locked' as const,
        reason: 'sign_in' as const,
        entries: [],
      };
    }

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }

    type RaceEntry = UserIdentity & {
      userId: Id<'users'>;
      top5Points: number;
      h2hPoints: number;
    };

    const userMap = new Map<string, RaceEntry>();

    for await (const score of ctx.db
      .query('scores')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))) {
      if (!memberIds.has(score.userId)) {
        continue;
      }
      const existing = userMap.get(score.userId);
      if (existing) {
        existing.top5Points += score.points;
      } else {
        userMap.set(score.userId, {
          userId: score.userId,
          ...toUserIdentity(score),
          top5Points: score.points,
          h2hPoints: 0,
        });
      }
    }

    for await (const score of ctx.db
      .query('h2hScores')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))) {
      if (!memberIds.has(score.userId)) {
        continue;
      }
      const existing = userMap.get(score.userId);
      if (existing) {
        existing.h2hPoints += score.points;
      } else {
        userMap.set(score.userId, {
          userId: score.userId,
          top5Points: 0,
          h2hPoints: score.points,
        });
      }
    }

    const missingUserIds = [...userMap.values()]
      .filter((e) => !e.username)
      .map((e) => e.userId);

    if (missingUserIds.length > 0) {
      const users = await Promise.all(
        missingUserIds.map((id) => ctx.db.get(id)),
      );
      for (const user of users) {
        if (user) {
          const entry = userMap.get(user._id);
          if (entry) {
            Object.assign(entry, toUserIdentity(user));
          }
        }
      }
    }

    const sorted = [...userMap.values()].sort((a, b) => {
      const aTotal = a.top5Points + a.h2hPoints;
      const bTotal = b.top5Points + b.h2hPoints;
      if (aTotal !== bTotal) {
        return bTotal - aTotal;
      }
      return String(a.userId).localeCompare(String(b.userId));
    });
    const ranked = assignCompetitionRanks(
      sorted,
      (row) => row.top5Points + row.h2hPoints,
    );

    const entries = ranked.map((row) => ({
      rank: row.rank,
      userId: row.userId,
      username: row.username ?? ANONYMOUS_NAME,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      ...toPlayerColors(row),
      points: row.top5Points + row.h2hPoints,
      top5Points: row.top5Points,
      h2hPoints: row.h2hPoints,
      isViewer: row.userId === viewer._id,
    }));

    return { status: 'visible' as const, reason: null, entries };
  },
});

export const getLeagueH2HRaceLeaderboard = query({
  args: {
    leagueId: v.id('leagues'),
    raceId: v.id('races'),
  },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);
    const memberIds = await getLeagueMemberIds(ctx, args.leagueId);

    if (!viewer || !memberIds.has(viewer._id)) {
      return {
        status: 'locked' as const,
        reason: 'sign_in' as const,
        entries: [],
      };
    }

    const race = await ctx.db.get(args.raceId);
    if (!race) {
      throw new Error('Race not found');
    }

    type H2HEntry = {
      userId: Id<'users'>;
      points: number;
      correctPicks: number;
      totalPicks: number;
    };

    const userMap = new Map<string, H2HEntry>();

    for await (const score of ctx.db
      .query('h2hScores')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))) {
      if (!memberIds.has(score.userId)) {
        continue;
      }
      const existing = userMap.get(score.userId);
      if (existing) {
        existing.points += score.points;
        existing.correctPicks += score.correctPicks;
        existing.totalPicks += score.totalPicks;
      } else {
        userMap.set(score.userId, {
          userId: score.userId,
          points: score.points,
          correctPicks: score.correctPicks,
          totalPicks: score.totalPicks,
        });
      }
    }

    const userIds = [...userMap.values()].map((e) => e.userId);
    const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));
    const userInfoMap = new Map(users.filter(Boolean).map((u) => [u!._id, u!]));

    const sorted = [...userMap.values()].sort((a, b) => {
      if (a.points !== b.points) {
        return b.points - a.points;
      }
      return String(a.userId).localeCompare(String(b.userId));
    });
    const ranked = assignCompetitionRanks(sorted, (row) => row.points);

    const entries = ranked.map((row) => {
      const user = userInfoMap.get(row.userId);
      return {
        rank: row.rank,
        userId: row.userId,
        username: user?.username ?? ANONYMOUS_NAME,
        displayName: user?.displayName,
        avatarUrl: user?.avatarUrl,
        ...toPlayerColors(user),
        points: row.points,
        correctPicks: row.correctPicks,
        totalPicks: row.totalPicks,
        isViewer: row.userId === viewer._id,
      };
    });

    return { status: 'visible' as const, reason: null, entries };
  },
});

export async function getRaceLeaderboardForViewer(
  ctx: QueryCtx,
  args: { raceId: Id<'races'> },
  loadedRace?: Doc<'races'>,
) {
  const race = loadedRace ?? (await ctx.db.get(args.raceId));
  if (!race) {
    throw new Error('Race not found');
  }

  const userMap = new Map<
    string,
    UserIdentity & {
      userId: Id<'users'>;
      points: number;
      breakdown?: unknown;
    }
  >();

  for await (const score of ctx.db
    .query('scores')
    .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))) {
    if (!isPublicRow(score)) {
      continue;
    }
    const existing = userMap.get(score.userId);
    if (existing) {
      existing.points += score.points;
      existing.username ??= score.username;
      existing.displayName ??= score.displayName;
      existing.avatarUrl ??= score.avatarUrl;
      existing.helmetColor ??= score.helmetColor;
      existing.carColor ??= score.carColor;
      existing.accessory ??= score.accessory;
      existing.breakdown ??= score.breakdown;
      continue;
    }

    userMap.set(score.userId, {
      userId: score.userId,
      ...toUserIdentity(score),
      points: score.points,
      breakdown: score.breakdown,
    });
  }

  const entries = mapRaceScoresToLeaderboardEntries([...userMap.values()]).map(
    toPublicEntry,
  );

  return { status: 'visible' as const, reason: null, entries };
}

/**
 * Which sessions of a weekend have been scored, and which of them the viewer
 * actually played.
 *
 * Drives the weekend board's session filter. The filter needs to offer only
 * sessions that have scores — an empty "Sprint" tab on a non-sprint weekend is
 * worse than no tab — and the page needs to know where to open: someone who
 * picked one session of four should land on that session's board rather than
 * on a combined one they are structurally last in.
 *
 * Counts are of distinct players per session, so the tab can say how many
 * people a rank is out of.
 */
export const getRaceSessionBreakdown = query({
  args: { raceId: v.id('races') },
  handler: async (ctx, args) => {
    const viewer = await getViewer(ctx);

    type SessionRow = {
      players: Set<string>;
      viewerScored: boolean;
    };
    const bySession = new Map<SessionType, SessionRow>();

    function record(sessionType: SessionType, userId: Id<'users'>) {
      let row = bySession.get(sessionType);
      if (!row) {
        row = { players: new Set(), viewerScored: false };
        bySession.set(sessionType, row);
      }
      row.players.add(userId);
      if (viewer && userId === viewer._id) {
        row.viewerScored = true;
      }
    }

    for await (const score of ctx.db
      .query('scores')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))) {
      if (!isPublicRow(score)) {
        continue;
      }
      record(score.sessionType, score.userId);
    }
    // A player can have team-mate points in a session without a Top 5 there,
    // so both tables feed the same roll-up. Otherwise a duels-only entry would
    // be missing from the count of the very board it appears on.
    for await (const score of ctx.db
      .query('h2hScores')
      .withIndex('by_race_session', (q) => q.eq('raceId', args.raceId))) {
      if (!isPublicRow(score)) {
        continue;
      }
      record(score.sessionType, score.userId);
    }

    const race = await ctx.db.get('races', args.raceId);
    const order = getSessionsForWeekend(race?.hasSprint ?? false);

    const sessions = order
      .filter((sessionType) => bySession.has(sessionType))
      .map((sessionType) => {
        const row = bySession.get(sessionType)!;
        return {
          sessionType,
          playerCount: row.players.size,
          viewerScored: row.viewerScored,
        };
      });

    return {
      sessions,
      viewerSessionCount: sessions.filter((s) => s.viewerScored).length,
    };
  },
});
