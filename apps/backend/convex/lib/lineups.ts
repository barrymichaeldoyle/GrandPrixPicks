import { carNumberForSeason, coversRound } from '@grandprixpicks/shared/teams';

import type { Doc, Id } from '../_generated/dataModel';
import type { DatabaseReader } from '../_generated/server';

export { coversRound };

/** Enough for a full grid across a season of mid-season swaps. */
const MAX_STINTS_PER_SEASON = 64;

export type Stint = Doc<'driverTeamStints'>;

/**
 * Every team stint in a season, indexed by driver.
 *
 * One read for the whole grid rather than a per-driver lookup: callers
 * resolving a championship walk thousands of classification entries and would
 * otherwise re-query for each one.
 */
export async function loadStintsForSeason(
  ctx: { db: DatabaseReader },
  season: number,
): Promise<Map<string, Stint[]>> {
  const rows = await ctx.db
    .query('driverTeamStints')
    .withIndex('by_season', (q) => q.eq('season', season))
    .take(MAX_STINTS_PER_SEASON);

  const byDriver = new Map<string, Stint[]>();
  for (const stint of rows) {
    const key = stint.driverId as string;
    const existing = byDriver.get(key);
    if (existing) {
      existing.push(stint);
      continue;
    }
    byDriver.set(key, [stint]);
  }
  return byDriver;
}

/**
 * The team a driver drove for in `round`, or null if they were not racing.
 *
 * Stints never overlap, so the first match is the only match.
 */
export function teamForRound(
  stints: ReadonlyMap<string, Stint[]>,
  driverId: Id<'drivers'> | string,
  round: number,
): string | null {
  const forDriver = stints.get(driverId as string);
  if (!forDriver) {
    return null;
  }
  return forDriver.find((stint) => coversRound(stint, round))?.team ?? null;
}

/**
 * Resolve a whole roster as it stood in `round`, marking who was racing.
 *
 * This is what keeps a past race page honest. Lawson's round-9 result belongs
 * to Racing Bulls and should render in Racing Bulls colours even after he has
 * moved to Red Bull, and Hadjar must stay visible on the rounds he actually
 * raced while dropping out of the pool for the rounds he is injured for.
 *
 * Everyone is returned, each carrying `racing` for this round, because the two
 * questions callers ask are different: "who can be picked" wants the racing
 * subset, but "who is this saved pick" has to resolve a driver who may since
 * have lost their seat. Dropping the latter is what turns a complete set of
 * five picks into four rendered slots.
 *
 * A season with no stints at all treats every driver as racing, so a
 * deployment whose backfill has not run yet degrades to the old behaviour
 * instead of serving an empty grid. Once a season has stints, a driver without
 * one is not on that season's grid: the 2027 line-up is seeded months before
 * round 1, and Tsunoda, Ocon and Hirakawa (2026 stints, no 2027 seat) were
 * otherwise in its pick pool.
 */
export function annotateRosterForRound<T extends { _id: Id<'drivers'> }>(
  drivers: ReadonlyArray<T>,
  stints: ReadonlyMap<string, Stint[]>,
  round: number,
): Array<T & { team: string | null; racing: boolean }> {
  const seasonHasStints = stints.size > 0;
  return drivers.map((driver) => {
    const current = (driver as { team?: string | null }).team ?? null;
    const hasStints = (stints.get(driver._id as string)?.length ?? 0) > 0;
    if (!hasStints) {
      return { ...driver, team: current, racing: !seasonHasStints };
    }
    const team = teamForRound(stints, driver._id, round);
    return team === null
      ? { ...driver, team: current, racing: false }
      : { ...driver, team, racing: true };
  });
}

/**
 * The drivers actually racing in `round`. The pick pool: anyone not in a car
 * this round must not be offerable.
 */
export function rosterForRound<T extends { _id: Id<'drivers'> }>(
  drivers: ReadonlyArray<T>,
  stints: ReadonlyMap<string, Stint[]>,
  round: number,
): Array<T & { team: string | null; racing: boolean }> {
  return annotateRosterForRound(drivers, stints, round).filter(
    (driver) => driver.racing,
  );
}

/**
 * Where a pick lands when the duel it was made on is replaced.
 *
 * A pick is on a SEAT, not on a person: choosing Lawson in the Racing Bulls
 * duel is a bet on that car beating its sister car, so when Tsunoda takes the
 * seat the bet moves with it. Picking Verstappen over Hadjar is a bet on
 * Verstappen, and he is still there, so it stays put.
 *
 * Resolved by identity rather than by slot position, so it does not depend on
 * the successor pairing happening to list its drivers in the same order:
 *
 * - the picked driver is still in the duel: the pick is unchanged;
 * - the picked driver is gone and exactly one seat changed hands: the pick
 *   goes to whoever took it;
 * - both seats changed at once: there is no identity to follow, so fall back
 *   to slot position, which is the only remaining signal.
 */
export function successorPick(
  previous: { driver1Id: Id<'drivers'>; driver2Id: Id<'drivers'> },
  next: { driver1Id: Id<'drivers'>; driver2Id: Id<'drivers'> },
  pickedDriverId: Id<'drivers'>,
): Id<'drivers'> {
  if (pickedDriverId === next.driver1Id || pickedDriverId === next.driver2Id) {
    return pickedDriverId;
  }

  const previousDrivers = [previous.driver1Id, previous.driver2Id];
  const arrivals = [next.driver1Id, next.driver2Id].filter(
    (driverId) => !previousDrivers.includes(driverId),
  );
  if (arrivals.length === 1) {
    return arrivals[0];
  }

  return pickedDriverId === previous.driver1Id
    ? next.driver1Id
    : next.driver2Id;
}

/**
 * Car number to driver, as the grid stood in `round`.
 *
 * A car number is not a person for a whole season: Hirakawa raced #50 for
 * Haas at round 19 and his replacement could have taken #50 into the same seat
 * from round 20 (Câmara in fact ran #51).
 * Mapping numbers off the `drivers` table alone would hand one of them the
 * other's result, and a recheck of the earlier round would quietly rescore it.
 *
 * A number held by one driver maps to them whatever their stints say, so this
 * only changes anything once a number is shared. Then the one whose stint
 * covers `round` gets it. If that is not exactly one driver the number is left
 * out, which surfaces as an unmapped-number roster gap: loud, and never a
 * wrong attribution.
 *
 * Numbers are the ones each driver raced under in `season`
 * (`carNumberForSeason`): the roster holds the current number, so Norris is #4
 * there, but a 2026 round still has him as #1.
 */
export function driverNumbersForRound(
  drivers: ReadonlyArray<{
    _id: Id<'drivers'>;
    code?: string;
    number?: number;
  }>,
  stints: ReadonlyMap<string, Stint[]>,
  round: number,
  season: number,
): Map<number, Id<'drivers'>> {
  const byNumber = new Map<number, Array<Id<'drivers'>>>();
  for (const driver of drivers) {
    const number = carNumberForSeason(driver, season);
    if (number === undefined) {
      continue;
    }
    const holders = byNumber.get(number) ?? [];
    holders.push(driver._id);
    byNumber.set(number, holders);
  }

  const resolved = new Map<number, Id<'drivers'>>();
  for (const [number, holders] of byNumber) {
    const racing =
      holders.length === 1
        ? holders
        : holders.filter(
            (driverId) => teamForRound(stints, driverId, round) !== null,
          );
    if (racing.length === 1) {
      resolved.set(number, racing[0]);
    }
  }
  return resolved;
}
