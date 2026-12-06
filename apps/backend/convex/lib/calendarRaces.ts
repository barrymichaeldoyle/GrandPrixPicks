import type { Doc } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { weekendPicksOpenAt } from '@grandprixpicks/shared/seasonPicks';
import { isSyntheticRaceSlug } from '@grandprixpicks/shared/syntheticRaces';

type DbCtx = Pick<QueryCtx, 'db'> | Pick<MutationCtx, 'db'>;

export { isSyntheticRaceSlug };

export function calendarRaces<T extends { slug: string }>(
  races: Array<T>,
): Array<T> {
  return races.filter((race) => !isSyntheticRaceSlug(race.slug));
}

/**
 * The race players can pick now: the next calendar race still upcoming.
 *
 * Null while that race's season has not opened for weekend picks yet
 * (`weekendPicksOpenAt`): a season's rounds can be seeded weeks ahead without
 * round 1 opening before its season picks lock. Everything that decides
 * whether a weekend is open (submissions, the landing hero, the header,
 * `getCurrentWeekend`) comes through here, so they all wait together.
 */
export async function loadNextUpcomingRace(
  ctx: DbCtx,
  now: number,
): Promise<Doc<'races'> | null> {
  const upcoming = await ctx.db
    .query('races')
    .withIndex('by_status_and_predictionLockAt', (q) =>
      q.eq('status', 'upcoming').gt('predictionLockAt', now),
    )
    .take(40);
  const next = calendarRaces(upcoming)[0] ?? null;
  if (next === null) {
    return null;
  }
  const opensAt = weekendPicksOpenAt(next.season);
  return opensAt !== null && now < opensAt ? null : next;
}

export async function loadCurrentLockedRace(
  ctx: DbCtx,
  now: number,
  graceMs: number,
): Promise<Doc<'races'> | null> {
  const locked = await ctx.db
    .query('races')
    .withIndex('by_status_and_predictionLockAt', (q) =>
      q.eq('status', 'locked').gt('predictionLockAt', now - graceMs),
    )
    .order('desc')
    .take(40);
  return calendarRaces(locked)[0] ?? null;
}

export async function loadLatestCalendarRace(
  ctx: DbCtx,
): Promise<Doc<'races'> | null> {
  const latest = await ctx.db
    .query('races')
    .withIndex('by_raceStartAt')
    .order('desc')
    .take(40);
  return calendarRaces(latest)[0] ?? null;
}

/** The calendar race that started most recently, whatever its season. */
export async function loadLastStartedRace(
  ctx: DbCtx,
  now: number,
): Promise<Doc<'races'> | null> {
  const started = await ctx.db
    .query('races')
    .withIndex('by_raceStartAt', (q) => q.lte('raceStartAt', now))
    .order('desc')
    .take(40);
  return calendarRaces(started)[0] ?? null;
}

/**
 * Players predict the next real calendar race. Scenario fixtures are still
 * writable when someone opens them on purpose (admin apply / e2e), so those
 * leftovers cannot block Madrid.
 */
export function isRaceAcceptingPredictions(
  race: Pick<Doc<'races'>, '_id' | 'slug' | 'status' | 'predictionLockAt'>,
  nextCalendarRace: Pick<Doc<'races'>, '_id'> | null,
  now: number,
): boolean {
  if (race.status !== 'upcoming' || race.predictionLockAt <= now) {
    return false;
  }
  if (nextCalendarRace?._id === race._id) {
    return true;
  }
  return isSyntheticRaceSlug(race.slug);
}
