import { getCircuitLap } from '@grandprixpicks/shared/circuitLaps';
import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import {
  getCircuitPieceForRace,
  getNamedCornersForRace,
  getRaceNotes,
  type RaceContentPiece,
} from '@grandprixpicks/shared/raceContent';
import { slugHasWeekendPage } from '@grandprixpicks/shared/weekendPage';
import { createServerFn } from '@tanstack/react-start';

import { getCircuitGuide, type CircuitGuide } from './circuitGuides';

/**
 * The writing about each circuit (the weekend page's circuit pieces in
 * `packages/shared/src/raceContent`, the older guides in `circuitGuides.ts`)
 * and the circuit maps (`packages/shared/src/circuitLaps.ts`), served from
 * the server rather than shipped in the bundle.
 *
 * All three are large and each page needs one circuit's worth. Imported
 * directly they rode in the client entry chunk (the race page's `head` asks
 * whether a piece exists) and in chunks every race page and hero loaded, so a
 * visitor downloaded all 24 circuits to read one. The handlers below are
 * stripped from the client build, so only what a page asks for crosses the
 * wire, in its loader data. On the server render the call is in-process.
 */

export type CircuitLap = NonNullable<ReturnType<typeof getCircuitLap>>;

/** What a hero draws behind the race name: the outline alone. */
export type HeroLap = Pick<CircuitLap, 'width' | 'height' | 'd'>;

/** What a race page reads about its circuit. */
export type RaceCircuitContent = {
  /**
   * A weekend page's reviewed circuit piece, or null: a weekend page without
   * one stays unindexed. Always null on a race from before weekend pages.
   */
  piece: RaceContentPiece | null;
  /** A weekend page's reviewed notes for this weekend, or null. */
  notes: RaceContentPiece | null;
  /** The map's legend: turn numbers with the corner names the piece uses. */
  corners: readonly (readonly [string, string])[];
  /** The weekend page's circuit map, or null. */
  lap: CircuitLap | null;
  /** The older circuit guide, wherever there is no piece to stand in for. */
  guide: CircuitGuide | null;
};

const fetchRaceCircuitContent = createServerFn({ method: 'GET' })
  .validator((raceSlug: string) => raceSlug)
  .handler(({ data: raceSlug }): RaceCircuitContent => {
    const weekend = slugHasWeekendPage(raceSlug);
    const piece = weekend ? getCircuitPieceForRace(raceSlug) : null;
    return {
      piece,
      notes: weekend ? getRaceNotes(raceSlug) : null,
      corners: weekend ? getNamedCornersForRace(raceSlug) : [],
      lap: weekend
        ? (getCircuitLap(getCircuitForRace(raceSlug)?.slug) ?? null)
        : null,
      guide: piece ? null : getCircuitGuide(raceSlug),
    };
  });

const fetchHeroLap = createServerFn({ method: 'GET' })
  .validator((raceSlug: string) => raceSlug)
  .handler(({ data: raceSlug }): HeroLap | null => {
    const lap = getCircuitLap(getCircuitForRace(raceSlug)?.slug);
    return lap ? { width: lap.width, height: lap.height, d: lap.d } : null;
  });

/**
 * Remembered for the tab's life: the content changes only with a deploy, so
 * going back to a race page or the home page costs no second request.
 */
const clientCache = new Map<string, Promise<unknown>>();

function remembered<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (typeof window === 'undefined') {
    return load();
  }
  const cached = clientCache.get(key) as Promise<T> | undefined;
  if (cached) {
    return cached;
  }
  const pending = load();
  clientCache.set(key, pending);
  // A failed request is not worth remembering: the next visit asks again.
  pending.catch(() => clientCache.delete(key));
  return pending;
}

/** A race page's writing about its circuit, and a weekend page's map. */
export function loadRaceCircuitContent(
  raceSlug: string,
): Promise<RaceCircuitContent> {
  return remembered(`race:${raceSlug}`, () =>
    fetchRaceCircuitContent({ data: raceSlug }),
  );
}

/** How long a page waits for a hero's circuit outline before going without. */
const HERO_LAP_WAIT_MS = 2_500;

/**
 * The outline a hero draws for a race's circuit, or null where there is no
 * map. Decoration, so a failed request costs the drawing and not the page.
 */
export function loadHeroLap(
  raceSlug: string | null | undefined,
): Promise<HeroLap | null> {
  if (!raceSlug) {
    return Promise.resolve(null);
  }
  const key = `lap:${raceSlug}`;
  const lap = remembered(key, () => fetchHeroLap({ data: raceSlug })).catch(
    () => null,
  );
  if (typeof window === 'undefined') {
    // On the server the request is an in-process call, not a network hop.
    return lap;
  }
  // The loaders that ask for it wait on it, so a request that never answers
  // must not hold the page: give up on the drawing and let a later visit ask
  // again.
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      clientCache.delete(key);
      resolve(null);
    }, HERO_LAP_WAIT_MS);
    void lap.then((value) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}
