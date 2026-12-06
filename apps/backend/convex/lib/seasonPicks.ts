import { pairingsForSeason } from '@grandprixpicks/shared/teams';
import { ConvexError } from 'convex/values';

import type { Doc, Id } from '../_generated/dataModel';
import type { DatabaseReader } from '../_generated/server';
import { scoreTopFive } from './scoring';
import { successorPick } from './lineups';

/**
 * Shared by season picks (`seasonPicks.ts`) and default picks
 * (`defaultPicks.ts`): resolving a season's declared grid to driver ids,
 * validating a player's Top 5 and duel picks against it, scoring season picks,
 * and following a duel pick across a seat change.
 */

export type TeammatePick = Doc<'seasonPicks'>['teammatePicks'][number];

/** A declared pairing (`@grandprixpicks/shared/teams`) with its drivers resolved. */
export type ResolvedPairing = {
  team: string;
  fromRound: number;
  toRound?: number;
  driver1Id: Id<'drivers'>;
  driver2Id: Id<'drivers'>;
};

/**
 * A season's declared pairings, every round, with driver codes resolved
 * against the roster. Read from the declaration rather than `h2hMatchups`
 * because season picks open months before a season is seeded: the 2027 grid is
 * declared but has no matchup rows until picks open. A pairing naming a code
 * the roster does not have is dropped, so a gap shows up as a team that cannot
 * be picked rather than as a crash.
 */
export async function loadDeclaredPairings(
  ctx: { db: DatabaseReader },
  season: number,
): Promise<ResolvedPairing[]> {
  const declared = pairingsForSeason(season);
  const codes = [
    ...new Set(declared.flatMap((p) => [p.driver1Code, p.driver2Code])),
  ];
  const idByCode = new Map<string, Id<'drivers'>>();
  for (const code of codes) {
    const driver = await ctx.db
      .query('drivers')
      .withIndex('by_code', (q) => q.eq('code', code))
      .first();
    if (driver) {
      idByCode.set(code, driver._id);
    }
  }
  const resolved: ResolvedPairing[] = [];
  for (const pairing of declared) {
    const driver1Id = idByCode.get(pairing.driver1Code);
    const driver2Id = idByCode.get(pairing.driver2Code);
    if (driver1Id && driver2Id) {
      resolved.push({
        team: pairing.team,
        fromRound: pairing.fromRound,
        toRound: pairing.toRound,
        driver1Id,
        driver2Id,
      });
    }
  }
  return resolved;
}

/** Five distinct drivers, every one of them in `allowed`. */
export function assertTopFive(
  topFive: ReadonlyArray<Id<'drivers'>>,
  allowed: ReadonlySet<Id<'drivers'>>,
): void {
  if (topFive.length !== 5) {
    throw new ConvexError('Pick exactly 5 drivers');
  }
  if (new Set(topFive).size !== 5) {
    throw new ConvexError('Picks must be unique (no duplicates)');
  }
  if (topFive.some((driverId) => !allowed.has(driverId))) {
    throw new ConvexError('Every pick must be a driver on this season’s grid');
  }
}

/**
 * Turn `{ team, driverId }` choices into stored picks, adding each driver's
 * team-mate from the declared pairings. At most one pick per team; a team may
 * be left out.
 *
 * When a team has more than one pairing in the season (a mid-season swap), the
 * latest one containing the driver supplies the team-mate, because that is
 * the seat the player is looking at when they choose.
 */
export function resolveTeammatePicks(
  choices: ReadonlyArray<{ team: string; driverId: Id<'drivers'> }>,
  pairings: ReadonlyArray<ResolvedPairing>,
): TeammatePick[] {
  const seen = new Set<string>();
  const resolved: TeammatePick[] = [];
  for (const choice of choices) {
    if (seen.has(choice.team)) {
      throw new ConvexError(`Pick one driver per team (${choice.team})`);
    }
    seen.add(choice.team);
    const pairing = pairings
      .filter(
        (p) =>
          p.team === choice.team &&
          (p.driver1Id === choice.driverId || p.driver2Id === choice.driverId),
      )
      .sort((a, b) => b.fromRound - a.fromRound)[0];
    if (!pairing) {
      throw new ConvexError(`That driver is not on ${choice.team}’s grid`);
    }
    resolved.push({
      team: choice.team,
      driverId: choice.driverId,
      teammateId:
        pairing.driver1Id === choice.driverId
          ? pairing.driver2Id
          : pairing.driver1Id,
    });
  }
  return resolved;
}

/**
 * Check a Top 5 and duel choices against a season's grid, and resolve the
 * choices into stored duel picks. `pairings` is the grid the caller allows:
 * round 1 for season picks, every declared seat for default picks.
 */
export function validatePicksAgainstGrid(
  pairings: ReadonlyArray<ResolvedPairing>,
  season: number,
  topFive: ReadonlyArray<Id<'drivers'>>,
  choices: ReadonlyArray<{ team: string; driverId: Id<'drivers'> }>,
): TeammatePick[] {
  if (pairings.length === 0) {
    throw new ConvexError(`No grid is declared for ${season}`);
  }
  const allowed = new Set(
    pairings.flatMap((pairing) => [pairing.driver1Id, pairing.driver2Id]),
  );
  assertTopFive(topFive, allowed);
  return resolveTeammatePicks(choices, pairings);
}

/**
 * Which driver a default duel pick backs in a round's matchup, or null to leave
 * the duel unpicked.
 *
 * A duel pick backs a seat (`seed:migrateOrphanedH2HPicks`, `successorPick`):
 * - the picked driver is in this matchup: back them;
 * - they are gone but their team-mate is still there: exactly one seat changed
 *   hands, so back whoever took the picked driver's seat;
 * - both are gone: there is no seat to follow, so the duel is left unpicked
 *   rather than guessed.
 */
export function resolveDuelDefault(
  duel: Pick<TeammatePick, 'driverId' | 'teammateId'>,
  matchup: { driver1Id: Id<'drivers'>; driver2Id: Id<'drivers'> },
): Id<'drivers'> | null {
  function inMatchup(id: Id<'drivers'>) {
    return id === matchup.driver1Id || id === matchup.driver2Id;
  }
  if (inMatchup(duel.driverId)) {
    return duel.driverId;
  }
  if (!inMatchup(duel.teammateId)) {
    return null;
  }
  return successorPick(
    { driver1Id: duel.driverId, driver2Id: duel.teammateId },
    matchup,
    duel.driverId,
  );
}

/**
 * The drivers' championship as an order of driver ids, P1 first, or null while
 * the season has no scored session. Ties are resolved exactly as the table
 * resolves them (points, countback, then name), so "ahead" here is "higher in
 * the table the standings page shows".
 */
export function championshipOrder(table: {
  lastUpdated: number | null;
  drivers: ReadonlyArray<{ driverId: Id<'drivers'> }>;
}): Id<'drivers'>[] | null {
  if (table.lastUpdated === null) {
    return null;
  }
  return table.drivers.map((entry) => entry.driverId);
}

export type SeasonPickScore = {
  points: number;
  topFivePoints: number;
  topFiveBreakdown: Array<{
    driverId: Id<'drivers'>;
    predictedPosition: number;
    actualPosition: number | null;
    points: number;
  }>;
  teammatePoints: number;
  teammateResults: Array<TeammatePick & { correct: boolean }>;
};

/**
 * Score one season pick against a championship order.
 *
 * The Top 5 uses the weekly game's `scoreTopFive` against the whole table, so
 * a pick one place out still earns 3 even when the driver is sixth. A
 * team-mate pick is 1 point when the picked driver is above the team-mate the
 * player picked them against; a driver missing from the table scores 0.
 */
export function scoreSeasonPick(
  pick: { topFive: Id<'drivers'>[]; teammatePicks: TeammatePick[] },
  order: ReadonlyArray<Id<'drivers'>>,
): SeasonPickScore {
  const topFive = scoreTopFive({
    picks: pick.topFive,
    classification: [...order],
  });
  const position = new Map(order.map((driverId, index) => [driverId, index]));
  const teammateResults = pick.teammatePicks.map((teammatePick) => {
    const picked = position.get(teammatePick.driverId);
    const teammate = position.get(teammatePick.teammateId);
    return {
      ...teammatePick,
      correct:
        picked !== undefined && teammate !== undefined && picked < teammate,
    };
  });
  const teammatePoints = teammateResults.filter((r) => r.correct).length;
  return {
    points: topFive.total + teammatePoints,
    topFivePoints: topFive.total,
    topFiveBreakdown: topFive.breakdown.map((row) => ({
      ...row,
      actualPosition: row.actualPosition ?? null,
    })),
    teammatePoints,
    teammateResults,
  };
}
