// Where the calendar stands when no race weekend is open (`gpp race`,
// `gpp news scan` and `gpp news list` without a slug).
//
// `ops:raceState` answers null in two cases: the last race is more than 72
// hours behind us and nothing follows it, or the next season's round 1 is
// seeded but not open for weekend picks yet (`weekendPicksOpenAt`). Both are
// the off-season to an operator, and neither is a failure.

// Neither file imports anything, so Node runs the TypeScript directly.
import { weekendPicksOpenAt } from '../packages/shared/src/seasonPicks.ts';
import { isSyntheticRaceSlug } from '../packages/shared/src/syntheticRaces.ts';

/**
 * The races either side of `now`, or null when the calendar holds neither.
 *
 * `picksOpenAt` is when the next race opens for weekend picks, and with it
 * when `gpp race` shows that weekend instead: null when there is no next race
 * or it has no later opening time.
 */
export function findOffSeason(races, now = Date.now()) {
  const calendar = races
    .filter((r) => r.status !== 'cancelled' && !isSyntheticRaceSlug(r.slug))
    .sort((a, b) => a.raceStartAt - b.raceStartAt);
  const lastRace = calendar.filter((r) => r.raceStartAt <= now).at(-1) ?? null;
  const nextRace = calendar.find((r) => r.raceStartAt > now) ?? null;
  if (!lastRace && !nextRace) {
    return null;
  }
  const opensAt = nextRace ? weekendPicksOpenAt(nextRace.season) : null;
  return {
    lastRace,
    nextRace,
    picksOpenAt: opensAt !== null && opensAt > now ? opensAt : null,
  };
}
