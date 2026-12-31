import { isPublicRow } from './lib/familyPlayers';
import type { SessionType } from '@grandprixpicks/shared/sessions';
import { pendingEntryNoteForSlug } from '@grandprixpicks/shared/pendingEntry';
import { v } from 'convex/values';

import type { Doc, Id } from './_generated/dataModel';
import type { QueryCtx } from './_generated/server';
import { query } from './_generated/server';
import { getPersonalizedFeedPageData } from './feed';
import { loadMatchupsForSeason, loadMyH2HPredictionsForRace } from './h2h';
import {
  getViewer,
  secretsMatch,
  withServerVerifiedIdentity,
} from './lib/auth';
import {
  calendarRaces,
  isSyntheticRaceSlug,
  loadNextUpcomingRace,
} from './lib/calendarRaces';
import { loadMyLeagues } from './leagues';
import {
  loadMyWeekendPredictions,
  loadLatestScoredWeekend,
} from './predictions';
import { loadActiveSnapshot } from './liveScoring';
import { loadPracticeResultsForRace } from './practiceResults';
import { loadCurrentWeekend } from './races';
import { toPlayerColors, toUserIdentity } from './lib/userIdentity';
import { loadMe } from './users';
import { loadRosterWithConstructorPoints } from './drivers';
import { loadNewsHeadlines } from './raceNews';
import { loadSessionWeather } from './weather';
import {
  getDefaultLeaderboardSeason,
  getFollowedUserIds,
  loadCombinedSeasonLeaderboard,
  loadCombinedSeasonRows,
} from './leaderboards';
import { assignCompetitionRanks } from './lib/leaderboard';
import { roundsScored } from './lib/weekendRank';
import { loadOffSeasonRecap } from './seasonRecap';
import { loadSeasonPicksCard } from './seasonPicks';
import { seasonPicksAnnounced } from '@grandprixpicks/shared/seasonPicks';
import { ANONYMOUS_NAME } from '@grandprixpicks/shared/displayName';

const SESSION_ORDER: Array<SessionType> = [
  'quali',
  'sprint_quali',
  'sprint',
  'race',
];

/** Session types with a published result for a race, in weekend order. */
async function getPublishedSessionTypes(
  ctx: QueryCtx,
  raceId: Id<'races'>,
): Promise<Array<SessionType>> {
  const results = await ctx.db
    .query('results')
    .withIndex('by_race_session', (q) => q.eq('raceId', raceId))
    .take(8);

  const sessionTypes: Array<SessionType> = [];
  for (const result of results) {
    if (!sessionTypes.includes(result.sessionType)) {
      sessionTypes.push(result.sessionType);
    }
  }
  return sessionTypes.sort(
    (a, b) => SESSION_ORDER.indexOf(a) - SESSION_ORDER.indexOf(b),
  );
}

/**
 * Combined Top 5 + H2H points each user scored at a single race.
 *
 * The map's size doubles as the distinct-player count, so the social-proof
 * number and the leaderboard's rank movement come out of one pass over the
 * race's scores rather than two.
 */
async function loadRacePointsByUser(
  ctx: QueryCtx,
  raceId: Id<'races'>,
): Promise<Map<string, number>> {
  const pointsByUser = new Map<string, number>();
  for await (const score of ctx.db
    .query('scores')
    .withIndex('by_race_session', (q) => q.eq('raceId', raceId))) {
    if (!isPublicRow(score)) {
      continue;
    }
    pointsByUser.set(
      score.userId,
      (pointsByUser.get(score.userId) ?? 0) + score.points,
    );
  }
  for await (const score of ctx.db
    .query('h2hScores')
    .withIndex('by_race_session', (q) => q.eq('raceId', raceId))) {
    if (!isPublicRow(score)) {
      continue;
    }
    pointsByUser.set(
      score.userId,
      (pointsByUser.get(score.userId) ?? 0) + score.points,
    );
  }
  return pointsByUser;
}

/**
 * Where each player stood before the most recent scored race, so the landing
 * page's timing tower can show a real position delta.
 *
 * There is no stored rank history, so the previous standing is reconstructed by
 * subtracting that race's points from every season total and re-ranking. Ties
 * break on userId exactly as `loadCombinedSeasonRows` does, otherwise two
 * players level on points would swap places and each report a phantom ±1.
 *
 * Players whose previous total was zero are omitted: they entered the table at
 * this race, and "climbed 400 places" is a lie dressed as a stat.
 */
export function rankBeforeLastScoredRace(
  rows: ReadonlyArray<{
    userId: Id<'users'>;
    top5Points: number;
    h2hPoints: number;
  }>,
  lastRacePoints: ReadonlyMap<string, number>,
): Map<Id<'users'>, number> {
  const previousTotals = rows.map((row) => ({
    userId: row.userId,
    points:
      row.top5Points + row.h2hPoints - (lastRacePoints.get(row.userId) ?? 0),
  }));

  previousTotals.sort((a, b) =>
    a.points !== b.points
      ? b.points - a.points
      : String(a.userId).localeCompare(String(b.userId)),
  );

  const ranks = new Map<Id<'users'>, number>();
  let lastPoints: number | null = null;
  let lastRank = 0;

  for (let i = 0; i < previousTotals.length; i++) {
    const entry = previousTotals[i];
    const rank =
      lastPoints !== null && entry.points === lastPoints ? lastRank : i + 1;
    lastPoints = entry.points;
    lastRank = rank;
    if (entry.points > 0) {
      ranks.set(entry.userId, rank);
    }
  }

  return ranks;
}

/**
 * Everything the home page loader needs in a single round trip. The web SSR
 * loader previously issued two sequential waves of up to nine queries from the
 * Cloudflare worker to Convex, which dominated the page's time to first byte.
 */
export const getHomePageData = query({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const [nextRace, races] = await Promise.all([
      loadNextUpcomingRace(ctx, now),
      ctx.db
        .query('races')
        .withIndex('by_season_round')
        .take(100)
        .then((all) =>
          calendarRaces(all).sort((a, b) =>
            a.season !== b.season ? a.season - b.season : a.round - b.round,
          ),
        ),
    ]);

    // Drivers are stable, bounded landing-page data. Returning them with the
    // SSR payload means the try-before-signup picker is actionable on first
    // paint and never depends on a second websocket round trip to escape its
    // loading skeleton.
    //
    // Resolved by `loadRosterWithConstructorPoints` rather than by a roster
    // assembled here, and with the arguments the picker's own subscription
    // passes, so the two answers are the same array. This block used to read the drivers table in
    // alphabetical index order and stop there; `listDrivers` sorts by
    // constructor standings. The picker therefore server-rendered one order and
    // re-ordered itself the moment the subscription landed, which is a full
    // grid of drivers moving under the cursor of someone mid-pick.
    //
    // `includeNotRacing` matches the client for the same reason the race page
    // gives: a saved pick naming a driver who has since lost their seat has to
    // resolve to five slots on the server too.
    const startedRaces = races
      .filter((race) => race.raceStartAt <= now && race.status !== 'cancelled')
      .sort((a, b) => b.raceStartAt - a.raceStartAt);
    const mostRecentStartedRace: Doc<'races'> | null = startedRaces[0] ?? null;

    // Everything below depends only on the two races above, so the sections
    // run side by side rather than one after another. This query once hit
    // Convex's system timeout (time spent waiting on database calls, which the
    // 1s user-code limit does not count): its reads are small and bounded, but
    // eight serial waves of them turned a slow moment on the database into a
    // failed landing page.
    const [
      { drivers, h2hMatchups },
      { lastScoredRace, lastScoredRacePoints },
      [nextRaceResults, recentRaceResults],
      nextRaceNews,
      nextRaceWeather,
    ] = await Promise.all([
      (async () => {
        const roster = await loadRosterWithConstructorPoints(ctx, {
          round: nextRace?.round,
          season: nextRace?.season,
          includeNotRacing: true,
        });
        // Same reasoning as drivers: a returning visitor resumes the picker on
        // the team-mate step, and without this the card's first paint is
        // eleven skeleton boxes waiting on a websocket round trip for data the
        // SSR render already had in hand.
        const matchups = nextRace
          ? await loadMatchupsForSeason(
              ctx,
              nextRace.season,
              nextRace.round,
              roster.teamPoints,
            )
          : [];
        return { drivers: roster.drivers, h2hMatchups: matchups };
      })(),
      // Rank movement is measured against the most recent race that actually
      // has scored players — not just the most recent started race, which may
      // not be scored yet (mid-weekend) or may be a dev-only scenario race
      // with no entries. Searching back six rounds covers a summer break.
      // The race is captured alongside the points because the landing board
      // is that race's board and has to name it.
      (async () => {
        for (const race of startedRaces.slice(0, 6)) {
          const racePoints = await loadRacePointsByUser(ctx, race._id);
          if (racePoints.size > 0) {
            return { lastScoredRace: race, lastScoredRacePoints: racePoints };
          }
        }
        return {
          lastScoredRace: null as Doc<'races'> | null,
          lastScoredRacePoints: new Map<string, number>(),
        };
      })(),
      Promise.all([
        nextRace
          ? getPublishedSessionTypes(ctx, nextRace._id)
          : ([] as Array<SessionType>),
        mostRecentStartedRace
          ? getPublishedSessionTypes(ctx, mostRecentStartedRace._id)
          : ([] as Array<SessionType>),
      ]),
      // Five headlines, not the stories: the landing page links each one into
      // the race write-up, which is where the sourced text is published.
      nextRace ? loadNewsHeadlines(ctx, nextRace, 5) : null,
      // The landing hero's schedule carries a forecast per session.
      nextRace ? loadSessionWeather(ctx, nextRace, now) : null,
    ]);

    /*
     * The landing page's board is ONE race weekend, not the season.
     *
     * A visitor arriving at round 13 met a table whose leader had 678 points
     * over 12 races, which states the size of the gap rather than the terms of
     * entry: the season is a thing they have already lost. A weekend board is
     * the same competition scoped to something they can still enter, the
     * numbers are small enough to read as a score, and the order genuinely
     * differs from the season order — players outside the season top five turn
     * up in the weekend top five, which is the claim the page is making.
     *
     * It is the most recently SCORED race, not the upcoming one. The current
     * weekend has no scores until qualifying is published, so an upcoming-race
     * board would be empty from Monday to Friday, which is worse than the
     * season table it replaced. `lastScoredRace` is already resolved above.
     *
     * Only the five displayed players need identities. Read their standings
     * by user instead of loading both entire season tables just for names.
     * The user row remains the fallback for missing standings. The standings
     * are the scored race's season, which at a rollover is not the season of
     * the race coming up.
     */
    const rankedWeekend = assignCompetitionRanks(
      [...lastScoredRacePoints.entries()]
        .map(([userId, points]) => ({ userId, points }))
        .sort((a, b) =>
          a.points !== b.points
            ? b.points - a.points
            : a.userId.localeCompare(b.userId),
        ),
      (row) => row.points,
    );
    // Rows exist only when a race was scored, so the fallback is never read.
    const season = lastScoredRace?.season ?? 0;
    const weekendPlayers = await Promise.all(
      rankedWeekend.slice(0, 5).map(async (row) => {
        const userId = row.userId as Id<'users'>;
        const standing =
          (await ctx.db
            .query('seasonStandings')
            .withIndex('by_user_season', (q) =>
              q.eq('userId', userId).eq('season', season),
            )
            .unique()) ??
          (await ctx.db
            .query('h2hSeasonStandings')
            .withIndex('by_user_season', (q) =>
              q.eq('userId', userId).eq('season', season),
            )
            .unique());
        const identity = toUserIdentity(
          standing ?? (await ctx.db.get('users', userId)),
        );
        return {
          rank: row.rank,
          userId: row.userId,
          username: identity.username ?? ANONYMOUS_NAME,
          avatarUrl: identity.avatarUrl,
          ...toPlayerColors(identity),
          points: row.points,
        };
      }),
    );
    const weekendBoard =
      lastScoredRace && weekendPlayers.length > 0
        ? {
            raceName: lastScoredRace.name,
            raceSlug: lastScoredRace.slug,
            round: lastScoredRace.round,
            playerCount: lastScoredRacePoints.size,
            players: weekendPlayers,
          }
        : null;

    /*
     * Between seasons the landing hero has no race to lead with, so it leads
     * with how the last one ended: the season's top three, ranked as the
     * public season board ranks them (Top 5 plus team-mate points). Only read
     * when there is no next race, which is the only time the hero shows it.
     */
    const seasonPodium =
      nextRace === null && mostRecentStartedRace
        ? {
            season: mostRecentStartedRace.season,
            players: (
              await loadCombinedSeasonRows(ctx, {
                season: mostRecentStartedRace.season,
              })
            )
              .slice(0, 3)
              .map((row) => ({
                rank: row.rank,
                userId: row.userId,
                username: row.username ?? ANONYMOUS_NAME,
                avatarUrl: row.avatarUrl,
                ...toPlayerColors(row),
                points: row.top5Points + row.h2hPoints,
              })),
          }
        : null;

    return {
      nextRace,
      mostRecentStartedRace,
      nextRaceResults,
      recentRaceResults,
      weekendBoard,
      drivers,
      h2hMatchups,
      entryListNote: nextRace ? pendingEntryNoteForSlug(nextRace.slug) : null,
      nextRaceNews,
      nextRaceWeather,
      seasonPodium,
    };
  },
});

/**
 * How many feed events the server render carries.
 *
 * The feed's own first page is 40 events, and all 40 would roughly double the
 * HTML of every signed-in document to fill a section that starts below the
 * fold. Five is what the reader can actually see before scrolling, which is all
 * the server render has to cover: the live query answers moments later with the
 * full page, and the rest arrive under what is already on screen.
 */
const SSR_FEED_EVENTS = 5;

/**
 * The top of the activity feed, small enough to travel.
 *
 * `FeedContent` renders four skeletons while its first page is undefined, and
 * that was the last thing on the dashboard still arriving blank. Seeding it
 * removes them without seeding the whole page.
 *
 * `hasMore` is false and `nextCursor` null on purpose. They would be a lie
 * about a truncated slice, and "Load more" paging from a cursor that belongs to
 * a page the client never had is worse than the control appearing a moment
 * later, once the real first page replaces this.
 */
async function loadFeedPreview(ctx: QueryCtx, viewer: Doc<'users'>) {
  const page = await getPersonalizedFeedPageData(ctx, viewer, null);
  const events = page.events.slice(0, SSR_FEED_EVENTS);

  // Session headers are keyed `${raceId}_${sessionType}`, so the ones the kept
  // events refer to can be picked out of the page's own map rather than built
  // again with a second pass over the database.
  const keptKeys = new Set(
    events
      .filter((event) => event.raceId && event.sessionType)
      .map((event) => `${event.raceId}_${event.sessionType}`),
  );
  const sessions = Object.fromEntries(
    Object.entries(page.sessions).filter(([key]) => keptKeys.has(key)),
  );

  return { events, sessions, hasMore: false, nextCursor: null };
}

/**
 * The rail cards beside the weekend card: season standing, leagues, last
 * result.
 *
 * Bounded on purpose, because every field here is serialised into the HTML of
 * each signed-in document. The season leaderboard is capped at the three rows
 * the card shows, and leagues are however many a player has joined.
 *
 * `latestScoredWeekend` is the odd one out: it does not server-render its card,
 * and is not meant to. `LatestResultCard` waits for
 * `getCombinedRaceLeaderboard` before showing anything, because the rank it
 * reads from the weekend is the Top 5 rank while the leaderboard's is the
 * combined one — rendering early would print a position that then visibly
 * changes. That gate stays.
 *
 * What this removes is a serial hop. The leaderboard query is keyed on the
 * weekend, so the client used to walk the player's whole season, find the last
 * scored weekend, and only then start asking for its leaderboard: two round
 * trips, one after the other. Seeding the weekend lets that request go out on
 * the first render instead.
 *
 * The server and client share a focused latest-result query. Historical
 * leaderboards and picks are never loaded for this card. The combined
 * leaderboard stays a client fetch on purpose — it returns
 * *every* entry for a race with no limit, which is a few kilobytes at 35
 * players and a tax that grows with the game.
 */
async function loadDashboardRails(ctx: QueryCtx, viewer: Doc<'users'>) {
  const userId = viewer._id;
  const [seasonLeaderboard, leagues, latestScoredWeekend, feedPreview] =
    await Promise.all([
      // The same limit `DashboardPage` passes. A different one here would seed a
      // cache entry under a key nothing reads.
      loadCombinedSeasonLeaderboard(ctx, { limit: 3 }),
      loadMyLeagues(ctx),
      loadLatestScoredWeekend(ctx, userId),
      loadFeedPreview(ctx, viewer),
    ]);

  return {
    seasonLeaderboard,
    leagues,
    latestScoredWeekend,
    feedPreview,
  };
}

/**
 * How long a finished Grand Prix stays the dashboard's lead card.
 *
 * Measured from the race start, not from the moment results are published: the
 * point is to give the weekend a player just played the top of their page for
 * the rest of that day, and the publish time is an operational detail they
 * never see. A race that is scored later than this still reaches them through
 * the `LatestResultCard` rail, which has no window.
 */
export const RESULTS_FIRST_WINDOW_MS = 8 * 60 * 60 * 1000;

/**
 * How far back the recap looks for the race it describes.
 *
 * Wider than the window above on purpose. Convex queries re-run when their data
 * changes, never because time passed, so a query that filtered on the window
 * itself would keep answering `null` after the window opened and keep answering
 * with a race after it closed. The backend returns the race and the instant the
 * window ends; the client, which does have a clock, decides whether to promote
 * it. See `promotedRaceRecap` in the shared package, and the mobile
 * `RaceRecapCard`, which is the one surface that still draws this.
 */
const RECAP_LOOKBACK_MS = 24 * 60 * 60 * 1000;

/** Rows in the recap's followed-players table, viewer included. */
const RECAP_FRIEND_ROWS = 5;

type RaceScoreRow = {
  userId: Id<'users'>;
  top5Points: number;
  h2hPoints: number;
};

/**
 * Top 5 and H2H points each player scored at one race, kept apart.
 *
 * `loadRacePointsByUser` above sums them, which is all the landing page's rank
 * movement needs. The recap prints the two numbers separately, and it needs the
 * whole field to rank the viewer inside it, so it makes its own pass.
 *
 * No identities here. `h2hScores` carries none, so filling them in means a
 * lookup per player, and the recap names at most six of them.
 */
async function loadRaceScoreRows(
  ctx: QueryCtx,
  raceId: Id<'races'>,
): Promise<Map<string, RaceScoreRow>> {
  const rows = new Map<string, RaceScoreRow>();

  function add(
    userId: Id<'users'>,
    field: 'top5Points' | 'h2hPoints',
    points: number,
  ) {
    let row = rows.get(userId);
    if (!row) {
      row = { userId, top5Points: 0, h2hPoints: 0 };
      rows.set(userId, row);
    }
    row[field] += points;
  }

  for await (const score of ctx.db
    .query('scores')
    .withIndex('by_race_session', (q) => q.eq('raceId', raceId))) {
    if (!isPublicRow(score)) {
      continue;
    }
    add(score.userId, 'top5Points', score.points);
  }
  for await (const score of ctx.db
    .query('h2hScores')
    .withIndex('by_race_session', (q) => q.eq('raceId', raceId))) {
    if (!isPublicRow(score)) {
      continue;
    }
    add(score.userId, 'h2hPoints', score.points);
  }

  return rows;
}

/** One player's place in a race field, however that field was measured. */
type RecapStandingRow = {
  userId: Id<'users'>;
  rank: number;
  points: number;
  top5Points: number;
  h2hPoints: number;
};

/**
 * The viewer's own row, and the followed players beside them.
 *
 * Shared by the live and the scored paths, which differ only in where the
 * ranked field comes from. Everything social about the card is decided here so
 * the two cannot drift into showing different people.
 */
async function buildRecapAudience(
  ctx: QueryCtx,
  viewer: Doc<'users'> | null,
  ranked: ReadonlyArray<RecapStandingRow>,
) {
  if (!viewer) {
    return { viewer: null, friends: [], friendCount: 0 };
  }

  const viewerRow = ranked.find((row) => row.userId === viewer._id) ?? null;

  const followedIds = await getFollowedUserIds(ctx, viewer._id);
  // `getFollowedUserIds` includes the follower, so the viewer is already in
  // this list and is not added twice.
  const friendRows = ranked.filter((row) => followedIds.has(row.userId));

  // The viewer's own row always makes the table, even when the people they
  // follow all beat them. A comparison card that can leave you out of it is the
  // one shape this must not have.
  const shown = friendRows.slice(0, RECAP_FRIEND_ROWS);
  if (viewerRow && !shown.some((row) => row.userId === viewer._id)) {
    shown.splice(RECAP_FRIEND_ROWS - 1, 1, viewerRow);
  }

  const identities = await Promise.all(
    shown.map((row) => ctx.db.get(row.userId)),
  );

  return {
    viewer: viewerRow
      ? {
          points: viewerRow.points,
          top5Points: viewerRow.top5Points,
          h2hPoints: viewerRow.h2hPoints,
          rank: viewerRow.rank,
          fieldSize: ranked.length,
          seasonRank: null as number | null,
          seasonRankDelta: null as number | null,
        }
      : null,
    // Raw identity, no `ANONYMOUS_NAME` fallback: the card links each row to a
    // profile, and a synthesised name would be a link to a route that does not
    // resolve. Absent means "render the name, skip the link".
    friends: shown.map((row, index) => ({
      userId: row.userId,
      ...toUserIdentity(identities[index]),
      rank: row.rank,
      points: row.points,
      isViewer: row.userId === viewer._id,
    })),
    friendCount: friendRows.filter((row) => row.userId !== viewer._id).length,
  };
}

/**
 * The race that just ran, and how the viewer did in it.
 *
 * Exists because the dashboard used to move on the moment a Grand Prix was
 * scored: the weekend query switches to the next round, and a player who had
 * just watched a race met a picker for the following one. The result they had
 * been playing for was a small card in a side rail. This returns the same
 * weekend as the lead card for the rest of the day, with the people they follow
 * beside them, and the picker keeps its place directly underneath.
 *
 * Three states, and the one that decides between them is whether the *race
 * session* has a published result. Not "are there any scores for this race":
 * qualifying is scored on Saturday, so by the time the cars line up on Sunday
 * this race already has `scores` rows, and reading those would report a
 * finished weekend to someone watching the race.
 *
 * - `scored`  the race result is published. Final.
 * - `live`    OpenF1 is still reporting a running order for it. Provisional,
 *             and every number here moves; see `liveScoring.loadActiveSnapshot`
 *             for what counts as still running.
 * - `pending` neither. The race has been run and nothing is reporting on it,
 *             which OpenF1 makes rare: it means a race that left the picker
 *             without ever being scored.
 *
 * Null when no race has started recently, which is most of the calendar.
 */
export async function loadRaceRecap(ctx: QueryCtx) {
  const now = Date.now();
  const viewer = await getViewer(ctx);

  // A cancelled round, or a leftover e2e fixture whose start time hovers
  // around "now", can win the index scan and must still be passed over.
  // Eight is well past how many races fit in a 24-hour lookback.
  const recent = await ctx.db
    .query('races')
    .withIndex('by_raceStartAt', (q) =>
      q.gt('raceStartAt', now - RECAP_LOOKBACK_MS).lte('raceStartAt', now),
    )
    .order('desc')
    .take(8);
  const race = recent.find(
    (candidate) =>
      candidate.status !== 'cancelled' && !isSyntheticRaceSlug(candidate.slug),
  );

  if (!race) {
    return null;
  }

  const raceSummary = {
    id: race._id,
    slug: race.slug,
    name: race.name,
    round: race.round,
    raceStartAt: race.raceStartAt,
  };
  const windowEndsAt = race.raceStartAt + RESULTS_FIRST_WINDOW_MS;

  /*
   * The race session's own result, which is the only thing that makes this
   * weekend final. `races.status` says the same thing, but it says it as a
   * consequence of this row being written, so this is the fact and that is the
   * echo of it.
   */
  const raceResult = await ctx.db
    .query('results')
    .withIndex('by_race_session', (q) =>
      q.eq('raceId', race._id).eq('sessionType', 'race'),
    )
    .first();

  const base = { race: raceSummary, windowEndsAt, serverNow: now };
  const empty = {
    playerCount: 0,
    viewer: null,
    friends: [],
    friendCount: 0,
  };

  if (!raceResult) {
    const snapshot = await loadActiveSnapshot(ctx, race);
    if (!snapshot) {
      return { ...base, ...empty, status: 'pending' as const, live: null };
    }

    /*
     * The snapshot already carries the whole field, ranked, with each player's
     * live Top 5 and H2H and their weekend total including the sessions already
     * published. So the live card is the same shape as the scored one with a
     * different source, and nothing is re-derived here.
     */
    const ranked = snapshot.standings.map((row) => ({
      userId: row.userId,
      rank: row.rank,
      points: row.weekend,
      top5Points: row.topFive,
      h2hPoints: row.h2h,
    }));
    const audience = await buildRecapAudience(ctx, viewer, ranked);

    return {
      ...base,
      status: 'live' as const,
      live: {
        sessionType: snapshot.sessionType,
        updatedAt: snapshot.updatedAt,
      },
      playerCount: ranked.length,
      ...audience,
      viewer: audience.viewer
        ? {
            ...audience.viewer,
            /*
             * No season position while a session is running. It would be the
             * most tempting number on the card and the least honest one: a
             * provisional standing recomputed every fifteen seconds, presented
             * beside a settled one. The weekend numbers are what is genuinely
             * in play.
             */
            seasonRank: null,
            seasonRankDelta: null,
          }
        : null,
    };
  }

  const scoreRows = await loadRaceScoreRows(ctx, race._id);
  if (scoreRows.size === 0) {
    return { ...base, ...empty, status: 'scored' as const, live: null };
  }

  const ranked = assignCompetitionRanks(
    [...scoreRows.values()].sort((a, b) => {
      const aTotal = a.top5Points + a.h2hPoints;
      const bTotal = b.top5Points + b.h2hPoints;
      return aTotal !== bTotal
        ? bTotal - aTotal
        : String(a.userId).localeCompare(String(b.userId));
    }),
    (row) => row.top5Points + row.h2hPoints,
  ).map((row) => ({
    userId: row.userId,
    rank: row.rank,
    points: row.top5Points + row.h2hPoints,
    top5Points: row.top5Points,
    h2hPoints: row.h2hPoints,
  }));

  const audience = await buildRecapAudience(ctx, viewer, ranked);
  if (!viewer || !audience.viewer) {
    return {
      ...base,
      status: 'scored' as const,
      live: null,
      playerCount: ranked.length,
      ...audience,
    };
  }

  // Season position, and what it was before this race. There is no stored rank
  // history, so "before" is reconstructed the same way the landing page's
  // timing tower does it — see `rankBeforeLastScoredRace`.
  const season = await getDefaultLeaderboardSeason(ctx);
  const [seasonRows, rounds] = await Promise.all([
    loadCombinedSeasonRows(ctx, { season }),
    roundsScored(ctx, viewer._id),
  ]);
  // A season position is only a comparison once there is a season behind it.
  // Someone who joined at round 14 is last on that table by arithmetic, not
  // by form, and on prod seven of the ten players who signed up since July
  // played exactly one weekend. Until they have a few rounds, the weekend
  // numbers above are the ones that mean something.
  const seasonRow =
    rounds >= SEASON_RANK_MIN_ROUNDS
      ? (seasonRows.find((row) => row.userId === viewer._id) ?? null)
      : null;
  const previousSeasonRank = seasonRow
    ? rankBeforeLastScoredRace(
        seasonRows,
        new Map(ranked.map((row) => [row.userId, row.points])),
      ).get(viewer._id)
    : undefined;

  return {
    ...base,
    status: 'scored' as const,
    live: null,
    playerCount: ranked.length,
    ...audience,
    viewer: {
      ...audience.viewer,
      seasonRank: seasonRow?.rank ?? null,
      // Positive is a climb. Null means there is nothing to compare against: no
      // points before this race, so the player entered the table here rather
      // than moving up the length of it.
      seasonRankDelta:
        seasonRow && previousSeasonRank !== undefined
          ? previousSeasonRank - seasonRow.rank
          : null,
    },
  };
}

/** Scored weekends before the recap shows a season position. */
export const SEASON_RANK_MIN_ROUNDS = 3;

export const getRaceRecap = query({
  args: {},
  handler: async (ctx) => await loadRaceRecap(ctx),
});

/**
 * Everything the signed-in dashboard needs above the fold, in one query.
 *
 * This exists for SSR. The dashboard's own components each read their own
 * query (`races.getCurrentWeekend`, `users.me`, and the two pick queries), and
 * on the client that is right — four independent subscriptions, each updating
 * on its own. On the server it was the reason the page could not be rendered:
 * the picks query needs a raceId that only the weekend query can supply, so
 * fetching them over HTTP would have cost two serial round trips, and SSR time
 * on this route is almost entirely one round trip to Convex. Two would have
 * bought a rendered dashboard by making every signed-in page slower to start.
 *
 * Inside a single query that dependency is free: it is one transaction on one
 * consistent snapshot, so the raceId is just a local variable. One round trip,
 * everything filled in.
 *
 * Every field is the *same value* the individual query returns, because each
 * comes from that query's own extracted body rather than a re-derivation. The
 * web app seeds its query cache from this payload under the individual queries'
 * cache keys, so a drift here would seed a shape the live subscription then
 * contradicts on its first update.
 *
 * Returns null for a signed-out caller, which is also what an expired token
 * produces — the caller treats both as "nothing to seed" and falls back to
 * client fetching.
 */
async function loadDashboardPageData(ctx: QueryCtx) {
  const viewer = await getViewer(ctx);
  if (!viewer) {
    return null;
  }

  const [me, weekend, recap, offSeason, seasonPicks, rails] = await Promise.all(
    [
      loadMe(ctx),
      loadCurrentWeekend(ctx),
      loadRaceRecap(ctx),
      // Null for the whole season; see `seasonRecap.getMyOffSeasonRecap`.
      loadOffSeasonRecap(ctx, viewer, Date.now()),
      // Not read at all until season picks are announced, so the gate costs
      // this read nothing before then. See `docs/season-picks.md`. A cached
      // result from before the moment is no harm: the dashboard's own
      // queries take over from the SSR payload once the client says announced.
      seasonPicksAnnounced(Date.now())
        ? loadSeasonPicksCard(ctx, viewer._id, Date.now())
        : Promise.resolve(null),
      loadDashboardRails(ctx, viewer),
    ],
  );

  // Between-seasons, or any moment with no open weekend: there is no raceId
  // to ask the pick queries about, and no card for them to fill in.
  if (!weekend) {
    return {
      me,
      weekend: null,
      recap,
      offSeason,
      seasonPicks,
      predictions: null,
      h2h: null,
      practice: null,
      ...rails,
    };
  }

  const [predictions, h2h, practice] = await Promise.all([
    loadMyWeekendPredictions(ctx, { raceId: weekend.race._id }),
    loadMyH2HPredictionsForRace(ctx, { raceId: weekend.race._id }),
    loadPracticeResultsForRace(ctx, weekend.race._id),
  ]);

  return {
    me,
    weekend,
    recap,
    offSeason,
    seasonPicks,
    predictions,
    h2h,
    practice,
    ...rails,
  };
}

export const getDashboardPageData = query({
  args: {},
  handler: async (ctx) => await loadDashboardPageData(ctx),
});

/**
 * The same payload, for our own web server on behalf of a player whose
 * `__session` cookie has expired.
 *
 * Convex rejects an expired token, so a cold page load (nearly every one on a
 * phone) used to wait for the web server to mint a new token at Clerk before
 * it could ask for anything: 0.9 s at the median, half the server's time on
 * that render (`dashboard_ssr_timed`, read 2026-12-01). The cookie's signature
 * still proves who the player is, so the web server verifies it and asks here
 * with a key only it and this deployment hold.
 *
 * This takes an identity as an argument, which nothing else public may do. It
 * is safe only because of the key: without `DASHBOARD_SSR_KEY` set, or with
 * the wrong one, it throws before reading anything. What it gives up against a
 * token is revocation: a session ended at Clerk can still have this one page
 * rendered for it until the web server's grace runs out
 * (`TRUSTED_STALE_SESSION_MS` in `apps/web/server/lib/auth.ts`). It is a read
 * of the player's own dashboard and nothing here writes.
 */
export const getDashboardPageDataForServer = query({
  args: {
    serverKey: v.string(),
    issuer: v.string(),
    subject: v.string(),
  },
  handler: async (ctx, args) => {
    const expected = process.env.DASHBOARD_SSR_KEY;
    if (!expected || !secretsMatch(args.serverKey, expected)) {
      throw new Error('Unauthorized server caller');
    }
    return await loadDashboardPageData(
      withServerVerifiedIdentity(ctx, {
        issuer: args.issuer,
        subject: args.subject,
      }),
    );
  },
});
