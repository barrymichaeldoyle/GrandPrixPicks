/**
 * Generates `packages/shared/src/circuitLaps.ts`: the circuit maps. The landing and
 * write-up heroes draw a lap's outline behind the race name, the race weekend
 * page draws the full map (`CircuitLapMap`), and the TRMNL off-season screen
 * draws round 1's.
 *
 *   pnpm --filter @grandprixpicks/web generate-circuit-laps          # from the raw files
 *   pnpm --filter @grandprixpicks/web generate-circuit-laps --fetch  # refetch them first
 *   pnpm --filter @grandprixpicks/web generate-circuit-laps --fetch spa  # one circuit
 *   pnpm --filter @grandprixpicks/web generate-circuit-laps --fetch-osm spa  # OSM only
 *
 * Three sources, each for what it is good at, committed under
 * `artifacts/circuit-laps/raw/` so the output is reproducible:
 *
 * - **F1's car positions** for one timed lap, with F1's corner numbers, as
 *   MultiViewer serves them (`api.multiviewer.app/api/v1/circuits/<key>/<year>`,
 *   `<slug>.json`). They set the frame, the corners and the start/finish
 *   line. Where MultiViewer has no circuit (a new venue), OpenF1's positions
 *   for a race lap stand in, without corner numbers.
 * - **OpenStreetMap's centre line** (`<slug>.osm.json`, from the OSM API around the
 *   circuit's coordinates in `packages/shared/src/circuits.ts`). A car's lap
 *   is the racing line, which cuts every apex, so its hairpins come out
 *   round; F1's own maps draw the track. Every closed loop in OSM near the
 *   lap's length is fitted onto the car's lap (turn, scale, shift), and the
 *   one that fits best is the lap: that picks the Grand Prix layout out of a
 *   venue's club circuits and pit lanes by shape, not by name.
 * - **OpenF1's sector times** (`<slug>.sectors.json`): where one race lap's
 *   car was when sectors 1 and 2 ended. Same feed, same frame. A circuit F1
 *   has not raced at since OpenF1 began (2023) has none, so its ends are
 *   read by hand off the sector colours on formula1.com's map (`from`).
 *
 * Each circuit is turned to sit the way up formula1.com's map draws it, which
 * is how fans know it: `rotationDeg` is measured by
 * `scripts/fit-circuit-rotation.mts`, never guessed (by eye, Bahrain was 5°
 * out). To add a circuit: add an entry with `rotationDeg: 0`, run with
 * `--fetch <slug>`, run the fit, set the angle it prints, run again, then
 * format the output.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCircuit } from '../../../packages/shared/src/circuits';

const HERE = dirname(fileURLToPath(import.meta.url));
const RAW = join(HERE, '../../../artifacts/circuit-laps/raw');
const OUT = join(HERE, '../../../packages/shared/src/circuitLaps.ts');
const MULTIVIEWER = 'https://api.multiviewer.app/api/v1/circuits';
const OPENF1 = 'https://api.openf1.org/v1';

const WIDTH = 1000;
const SIMPLIFY_EPSILON = 0.5;
/** Points round the lap before smoothing, and the smoothing's reach either side. */
const RESAMPLE_POINTS = 1200;
/** Just enough to soften OSM's node-to-node kinks, not its corners. */
const SMOOTH_RADIUS = 1;
/** For a car's lap drawn as the track: its position samples are noisy. */
const CAR_SMOOTH_RADIUS = 6;
/** Points the car's lap and the centre line are compared at. */
const CAR_POINTS = 700;
/**
 * OSM loops considered: within this share of the car's lap length. The
 * racing line runs about 1.5% short of the centre line.
 */
const LAP_TOLERANCE = 0.06;
/** The longest break in OSM's line that is bridged to close a lap. */
const GAP_METRES = 100;
/** The fitted centre line may sit at most this share of the lap's span off the car. */
const MAX_FIT_ERROR = 0.012;
/** How far a corner number sits from the track's centre line, in output units. */
const CORNER_LABEL_OFFSET = 40;
/** A corner badge's radius, as the maps draw it. */
const CORNER_BADGE = 21;
/** Centre to centre, two badges never closer than this. */
const CORNER_BADGE_GAP = CORNER_BADGE * 2 + 4;
/** A badge's centre never closer to the centre line than this. */
const CORNER_TRACK_CLEARANCE = 36;
/** Points either side of a corner (of RESAMPLE_POINTS) that count as its own stretch. */
const CORNER_OWN_STRETCH = 50;
/** How much nearer its own stretch a badge sits than any other. */
const CORNER_OWN_MARGIN = 6;
/** How far out a badge may go, nearest first, to find room. */
const CORNER_OFFSETS = [40, 56, 72, 88];
/** The flag's distance from the centre line, and the room it needs. */
const FLAG_OFFSET = 44;
const FLAG_CLEARANCE = 30;
/** How far ahead of the flag, along the direction of travel, the chevrons sit. */
const CHEVRONS_AHEAD = 52;

type LatLon = { lat: number; lon: number };
type OsmWay = {
  type: 'way';
  id: number;
  geometry: LatLon[];
  tags?: Record<string, string>;
};
type OsmRelation = {
  type: 'relation';
  id: number;
  tags?: Record<string, string>;
  members: (
    | { type: 'way'; role: string; ref: number; geometry?: LatLon[] }
    | { type: 'node'; role: string; lat: number; lon: number }
  )[];
};

type CircuitSource = {
  /** Circuit slug, as in `packages/shared/src/circuits.ts`. */
  slug: string;
  /** F1's circuit key (live timing, OpenF1, MultiViewer). */
  circuitKey: number;
  /**
   * Turn, in degrees clockwise, after the data's own frame, so the lap sits
   * as formula1.com's map draws it. Measured by `fit-circuit-rotation.mts`.
   */
  rotationDeg: number;
  /**
   * OSM circuit relations to read as well as the raceway ways around the
   * circuit: a street circuit's public roads carry no raceway tag, so its
   * lap is only in the relation.
   */
  osmRelations?: readonly number[];
  /**
   * Turns MultiViewer numbers that formula1.com's map does not (the kinks
   * Hungaroring calls 1A and 12A).
   */
  hiddenCorners?: readonly string[];
  /**
   * Metres to move the start/finish line along the lap (forwards is
   * positive), where the car's lap starts away from the line on
   * formula1.com's map. Measured by overlaying the two.
   */
  startShiftMetres?: number;
  /**
   * Badges placed by hand, in map units, where no automatic spot reads as
   * the corner's own: Shanghai's 3 sits inside the turn 1-3 loop, as on
   * formula1.com's map.
   */
  cornerBadges?: Readonly<Record<string, readonly [number, number]>>;
};

/** Every circuit on the calendar we draw, in 2027 round order. */
const CIRCUITS: readonly CircuitSource[] = [
  { slug: 'sakhir', circuitKey: 63, rotationDeg: 264.1, startShiftMetres: -28 },
  { slug: 'jeddah', circuitKey: 149, rotationDeg: 249.3 },
  {
    slug: 'albert-park',
    circuitKey: 10,
    rotationDeg: 314.8,
    osmRelations: [280443],
    startShiftMetres: -38,
  },
  {
    slug: 'suzuka',
    circuitKey: 46,
    rotationDeg: 359.8,
    osmRelations: [284570],
  },
  {
    slug: 'shanghai',
    circuitKey: 49,
    rotationDeg: 120.5,
    osmRelations: [2094941],
    startShiftMetres: -32,
    cornerBadges: { '3': [536, 41] },
  },
  { slug: 'miami', circuitKey: 151, rotationDeg: 346.0, startShiftMetres: -29 },
  {
    slug: 'gilles-villeneuve',
    circuitKey: 23,
    rotationDeg: 302.7,
    osmRelations: [284595],
    startShiftMetres: 15,
  },
  {
    slug: 'monaco',
    circuitKey: 22,
    rotationDeg: 49.6,
    osmRelations: [148194],
    startShiftMetres: -67,
  },
  {
    slug: 'portimao',
    circuitKey: 147,
    rotationDeg: 286.1,
    osmRelations: [7509968],
    startShiftMetres: 83,
  },
  {
    slug: 'silverstone',
    circuitKey: 2,
    rotationDeg: 91.8,
    osmRelations: [51160],
    startShiftMetres: -85,
  },
  {
    slug: 'red-bull-ring',
    circuitKey: 19,
    rotationDeg: 350.9,
    osmRelations: [5309181],
  },
  {
    slug: 'spa',
    circuitKey: 7,
    rotationDeg: 258.9,
    osmRelations: [284560],
    startShiftMetres: -27,
  },
  {
    slug: 'hungaroring',
    circuitKey: 4,
    rotationDeg: 49.7,
    osmRelations: [284557],
    hiddenCorners: ['1A', '12A'],
    startShiftMetres: -22,
  },
  {
    slug: 'monza',
    circuitKey: 39,
    rotationDeg: 261.5,
    osmRelations: [284565],
    startShiftMetres: 40,
  },
  {
    slug: 'madring',
    circuitKey: 153,
    rotationDeg: 88.3,
    osmRelations: [18813472],
  },
  {
    slug: 'baku',
    circuitKey: 144,
    rotationDeg: 54.9,
    osmRelations: [11266687],
  },
  {
    slug: 'istanbul-park',
    circuitKey: 59,
    rotationDeg: 10.4,
    startShiftMetres: -38,
  },
  {
    slug: 'marina-bay',
    circuitKey: 61,
    rotationDeg: 359.2,
    osmRelations: [421263],
  },
  { slug: 'cota', circuitKey: 9, rotationDeg: 5.2, osmRelations: [6537729] },
  {
    slug: 'mexico-city',
    circuitKey: 65,
    rotationDeg: 357.3,
    osmRelations: [16251935],
    startShiftMetres: -32,
  },
  {
    slug: 'interlagos',
    circuitKey: 14,
    rotationDeg: 89.9,
    startShiftMetres: -23,
  },
  {
    slug: 'las-vegas',
    circuitKey: 152,
    rotationDeg: 271.7,
    osmRelations: [16696508],
  },
  { slug: 'lusail', circuitKey: 150, rotationDeg: 298.7, startShiftMetres: 30 },
  { slug: 'yas-marina', circuitKey: 70, rotationDeg: 97.9 },
];

type Raw = {
  circuitName: string;
  year: number;
  x: number[];
  y: number[];
  corners: {
    number: number;
    letter?: string;
    angle: number;
    trackPosition: { x: number; y: number };
  }[];
  candidateLap: { session: string; lapNumber: number; driverNumber: string };
};

type Sectors = {
  session_key?: number;
  driver_number?: number;
  lap_number?: number;
  /** Set where the ends were read off formula1.com's map instead. */
  from?: string;
  /** Where sectors 1 and 2 ended, in the lap's raw frame. */
  ends: [[number, number], [number, number]];
};

type Point = readonly [number, number];
type Similarity = { a: number; b: number; tx: number; ty: number };

/** Positive is clockwise on screen (y runs down). */
function signedArea(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [a, b] = [points[i]!, points[(i + 1) % points.length]!];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum;
}

function rotate([x, y]: Point, degrees: number): Point {
  const r = (degrees * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
}

function perpendicularDistance(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  if (dx === 0 && dy === 0) {
    return Math.hypot(p[0] - a[0], p[1] - a[1]);
  }
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  const c = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + c * dx), p[1] - (a[1] + c * dy));
}

/** Ramer-Douglas-Peucker, iterative. */
function simplify(points: Point[], epsilon: number): Point[] {
  const keep = points.map(() => false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let worst = 0;
    let index = -1;
    for (let i = first + 1; i < last; i += 1) {
      const d = perpendicularDistance(
        points[i]!,
        points[first]!,
        points[last]!,
      );
      if (d > worst) {
        worst = d;
        index = i;
      }
    }
    if (worst > epsilon && index !== -1) {
      keep[index] = true;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/**
 * The closed lap at `count` evenly spaced points, from the same first point.
 * Telemetry samples bunch in braking zones and spread on straights, and an
 * uneven spacing makes the curves through them overshoot.
 */
function resample(points: readonly Point[], count: number): Point[] {
  const loop = [...points, points[0]!];
  const lengths = [0];
  for (let i = 1; i < loop.length; i += 1) {
    lengths.push(
      lengths[i - 1]! +
        Math.hypot(
          loop[i]![0] - loop[i - 1]![0],
          loop[i]![1] - loop[i - 1]![1],
        ),
    );
  }
  const total = lengths.at(-1)!;
  const out: Point[] = [];
  let j = 0;
  for (let k = 0; k < count; k += 1) {
    const at = (k / count) * total;
    while (lengths[j + 1]! < at) j += 1;
    const t = (at - lengths[j]!) / (lengths[j + 1]! - lengths[j]! || 1);
    out.push([
      loop[j]![0] + (loop[j + 1]![0] - loop[j]![0]) * t,
      loop[j]![1] + (loop[j + 1]![1] - loop[j]![1]) * t,
    ]);
  }
  return out;
}

/**
 * Binomial smoothing round the loop: one car's line wobbles over kerbs, and
 * drawn thick those wobbles read as bumps.
 */
function smooth(points: readonly Point[], radius: number): Point[] {
  const n = points.length;
  const weights = Array.from({ length: 2 * radius + 1 }, (_, k) => {
    let c = 1;
    for (let i = 0; i < k; i += 1) c = (c * (2 * radius - i)) / (i + 1);
    return c;
  });
  const sum = weights.reduce((a, w) => a + w, 0);
  return points.map((_, i) => {
    let [x, y] = [0, 0];
    weights.forEach((w, k) => {
      const p = points[(i + k - radius + n) % n]!;
      x += p[0] * w;
      y += p[1] * w;
    });
    return [x / sum, y / sum] as const;
  });
}

/**
 * Straight segments between the simplified points. Dense enough to read as
 * curves, and unlike a fitted curve they cannot swing past a sharp corner at
 * the end of a long straight.
 */
function curve(points: readonly Point[], closed: boolean): string {
  const r = (v: number) => Math.round(v * 10) / 10;
  const d = `M${points.map((p) => `${r(p[0])} ${r(p[1])}`).join('L')}`;
  return closed ? `${d}Z` : d;
}

function nearestIndex(points: readonly Point[], [x, y]: Point): number {
  let best = 0;
  for (let i = 1; i < points.length; i += 1) {
    if (
      Math.hypot(points[i]![0] - x, points[i]![1] - y) <
      Math.hypot(points[best]![0] - x, points[best]![1] - y)
    ) {
      best = i;
    }
  }
  return best;
}

function key(p: LatLon): string {
  return `${p.lat.toFixed(7)},${p.lon.toFixed(7)}`;
}

/** Metres east and south of the equator/meridian: y runs down, like F1's frame once flipped. */
function project(p: LatLon, cos: number): Point {
  const metresPerDegree = 111_320;
  return [p.lon * metresPerDegree * cos, -p.lat * metresPerDegree];
}

function length(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(
      points[i]![0] - points[i - 1]![0],
      points[i]![1] - points[i - 1]![1],
    );
  }
  return total;
}

function apply({ a, b, tx, ty }: Similarity, [x, y]: Point): Point {
  return [a * x - b * y + tx, b * x + a * y + ty];
}

/** The turn, scale and shift taking `from` onto `to`, point for point. */
function similarity(from: readonly Point[], to: readonly Point[]): Similarity {
  const n = from.length;
  const mean = (ps: readonly Point[]) =>
    ps.reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n] as Point, [0, 0]);
  const [fx, fy] = mean(from);
  const [gx, gy] = mean(to);
  let [re, im, norm] = [0, 0, 0];
  for (let i = 0; i < n; i += 1) {
    const [x, y] = [from[i]![0] - fx, from[i]![1] - fy];
    const [u, v] = [to[i]![0] - gx, to[i]![1] - gy];
    re += u * x + v * y;
    im += v * x - u * y;
    norm += x * x + y * y;
  }
  const [a, b] = [re / norm, im / norm];
  return { a, b, tx: gx - (a * fx - b * fy), ty: gy - (b * fx + a * fy) };
}

function nearestDistance(points: readonly Point[], [x, y]: Point): number {
  return Math.hypot(...minus(points[nearestIndex(points, [x, y])]!, [x, y]));
}

function minus(p: Point, q: Point): [number, number] {
  return [p[0] - q[0], p[1] - q[1]];
}

/**
 * Fits OSM's centre line onto the car's lap: every whole-degree turn as a
 * start, then iterative closest points. Returns the fitted line and how far
 * it sits from the car on average, in the lap's own units.
 */
function fitOnto(line: Point[], lap: Point[]) {
  const centre = (ps: readonly Point[]) => {
    const n = ps.length;
    return ps.reduce(
      (m, p) => [m[0] + p[0] / n, m[1] + p[1] / n] as Point,
      [0, 0],
    );
  };
  const spread = (ps: readonly Point[], c: Point) =>
    Math.sqrt(
      ps.reduce((sum, p) => sum + Math.hypot(...minus(p, c)) ** 2, 0) /
        ps.length,
    );
  const [lc, kc] = [centre(line), centre(lap)];
  const scale = spread(lap, kc) / spread(line, lc);
  const error = (moved: readonly Point[]) =>
    moved.reduce((sum, p) => sum + nearestDistance(lap, p), 0) / moved.length;

  let best: { t: Similarity; error: number } | null = null;
  for (let degrees = 0; degrees < 360; degrees += 1) {
    const r = (degrees * Math.PI) / 180;
    const [a, b] = [scale * Math.cos(r), scale * Math.sin(r)];
    const t = {
      a,
      b,
      tx: kc[0] - (a * lc[0] - b * lc[1]),
      ty: kc[1] - (b * lc[0] + a * lc[1]),
    };
    const e = error(line.filter((_, i) => i % 4 === 0).map((p) => apply(t, p)));
    if (!best || e < best.error) best = { t, error: e };
  }
  let t = best!.t;
  for (let step = 0; step < 40; step += 1) {
    const moved = line.map((p) => apply(t, p));
    const targets = moved.map((p) => lap[nearestIndex(lap, p)]!);
    t = similarity(line, targets);
  }
  const fitted = line.map((p) => apply(t, p));
  return { fitted, error: error(fitted) };
}

/**
 * Drops OSM's spurs: where a way runs a few metres past a junction node and
 * back, the line folds back on itself, and drawn thick that fold is a stub
 * sticking out of the corner. A real hairpin turns over many points; a spur
 * reverses within two.
 */
function despike(points: Point[]): Point[] {
  let out = points;
  for (let pass = 0; pass < 10; pass += 1) {
    const n = out.length;
    const drop = new Set<number>();
    for (let i = 0; i < n; i += 1) {
      const [p, q, r] = [out[(i - 2 + n) % n]!, out[i]!, out[(i + 2) % n]!];
      const [u, v] = [minus(q, p), minus(r, q)];
      const cos =
        (u[0] * v[0] + u[1] * v[1]) /
        (Math.hypot(...u) * Math.hypot(...v) || 1);
      if (cos < -0.5) {
        drop
          .add((i - 1 + n) % n)
          .add(i)
          .add((i + 1) % n);
      }
    }
    if (drop.size === 0) {
      return out;
    }
    // Never the first point: it is the start/finish line.
    drop.delete(0);
    out = out.filter((_, i) => !drop.has(i));
  }
  return out;
}

const rawFile = (slug: string) => join(RAW, `${slug}.json`);
const osmFile = (slug: string) => join(RAW, `${slug}.osm.json`);
const sectorsFile = (slug: string) => join(RAW, `${slug}.sectors.json`);
/**
 * Corners for a circuit MultiViewer does not have (Madring): F1's turn
 * labels read off formula1.com's map and placed on the lap, in
 * MultiViewer's shape. Written by hand, never by `--fetch`.
 */
const cornersFile = (slug: string) => join(RAW, `${slug}.corners.json`);

async function openF1<T>(path: string): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    // OpenF1's free tier allows a few requests a second.
    await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
    const res = await fetch(`${OPENF1}${path}`, {
      signal: AbortSignal.timeout(60_000),
    });
    if (res.ok) {
      return (await res.json()) as T;
    }
    // OpenF1 answers an empty result with a 404.
    if (res.status === 404) {
      return [] as T;
    }
    if (attempt === 3) {
      throw new Error(`${res.status} from OpenF1 ${path}`);
    }
  }
}

type OpenF1Lap = {
  driver_number: number;
  lap_number: number;
  date_start: string | null;
  lap_duration: number | null;
  duration_sector_1: number | null;
  duration_sector_2: number | null;
  is_pit_out_lap: boolean;
};

/**
 * Clean laps early in the races F1 ran here, newest race first, as far
 * back as OpenF1 goes (2023).
 */
async function openF1RaceLaps(source: CircuitSource): Promise<RaceLap[]> {
  const found: RaceLap[] = [];
  for (let year = new Date().getUTCFullYear(); year >= 2023; year -= 1) {
    const [session] = await openF1<{ session_key: number }[]>(
      `/sessions?year=${year}&circuit_key=${source.circuitKey}&session_name=Race`,
    );
    if (!session) {
      continue;
    }
    const laps = await openF1<OpenF1Lap[]>(
      `/laps?session_key=${session.session_key}&lap_number=10`,
    );
    found.push(
      ...laps
        .filter(
          (l) =>
            l.date_start &&
            l.lap_duration &&
            l.duration_sector_1 &&
            l.duration_sector_2 &&
            !l.is_pit_out_lap,
        )
        .slice(0, 3)
        .map((lap) => ({ year, sessionKey: session.session_key, lap })),
    );
  }
  return found;
}

type RaceLap = {
  year: number;
  sessionKey: number;
  lap: OpenF1Lap;
};

const iso = (ms: number) => new Date(ms).toISOString().replace('Z', '');

async function positions(
  sessionKey: number,
  driver: number,
  from: number,
  to: number,
) {
  return openF1<{ date: string; x: number; y: number }[]>(
    `/location?session_key=${sessionKey}&driver_number=${driver}&date>${iso(from)}&date<${iso(to)}`,
  );
}

/** Null where OpenF1 has no position near a sector's end on this lap. */
async function fetchSectors(race: RaceLap): Promise<Sectors | null> {
  const { sessionKey, lap } = race;
  const start = Date.parse(lap.date_start!);
  const ends: [number, number][] = [];
  for (const seconds of [
    lap.duration_sector_1!,
    lap.duration_sector_1! + lap.duration_sector_2!,
  ]) {
    const at = start + seconds * 1000;
    const samples = await positions(
      sessionKey,
      lap.driver_number,
      at - 1500,
      at + 1500,
    );
    if (samples.length === 0) {
      return null;
    }
    const nearest = samples.reduce((best, s) =>
      Math.abs(Date.parse(s.date) - at) < Math.abs(Date.parse(best.date) - at)
        ? s
        : best,
    );
    ends.push([nearest.x, nearest.y]);
  }
  return {
    session_key: sessionKey,
    driver_number: lap.driver_number,
    lap_number: lap.lap_number,
    ends: ends as Sectors['ends'],
  };
}

/** OpenF1's car positions for the lap, as MultiViewer's shape, no corners. */
async function openF1Raw(source: CircuitSource, race: RaceLap): Promise<Raw> {
  const { sessionKey, lap } = race;
  const start = Date.parse(lap.date_start!);
  const samples = await positions(
    sessionKey,
    lap.driver_number,
    start,
    start + lap.lap_duration! * 1000,
  );
  return {
    circuitName: getCircuit(source.slug)?.name ?? source.slug,
    year: race.year,
    x: samples.map((s) => s.x),
    y: samples.map((s) => s.y),
    corners: [],
    candidateLap: {
      session: 'Race',
      lapNumber: lap.lap_number,
      driverNumber: String(lap.driver_number),
    },
  };
}

const OSM_API = 'https://api.openstreetmap.org/api/0.6';
/** Map tiles, in degrees: small enough to stay under the API's node limit in a city. */
const OSM_TILE = 0.01;

type OsmApiElement =
  | { type: 'node'; id: number; lat: number; lon: number }
  | { type: 'way'; id: number; nodes: number[]; tags?: Record<string, string> }
  | {
      type: 'relation';
      id: number;
      tags?: Record<string, string>;
      members: { type: string; ref: number; role: string }[];
    };

async function osmApi(path: string): Promise<OsmApiElement[]> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const res = await fetch(`${OSM_API}${path}`, {
        headers: { 'user-agent': 'grand-prix-picks circuit maps' },
        signal: AbortSignal.timeout(60_000),
      });
      if (res.ok) {
        return ((await res.json()) as { elements: OsmApiElement[] }).elements;
      }
      if (attempt === 3) {
        throw new Error(`${res.status} from the OSM API ${path}`);
      }
    } catch (error) {
      if (attempt === 3) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }
}

/**
 * The raceway ways around the circuit (from `circuits.ts`'s coordinates) and
 * any configured circuit relation, from the OSM API, saved in Overpass's
 * `out geom` shape. (Overpass would do it in one query, but its public
 * servers were down or refusing for hours at a time.)
 */
async function fetchOsm(source: CircuitSource) {
  const circuit = getCircuit(source.slug);
  if (!circuit) {
    throw new Error(`${source.slug}: not in packages/shared/src/circuits.ts`);
  }
  const elements: OsmApiElement[] = [];
  for (const id of source.osmRelations ?? []) {
    elements.push(...(await osmApi(`/relation/${id}/full.json`)));
  }
  const { latitude: lat, longitude: lon } = circuit;
  // A relation holds the lap; tiling the area is for circuits without one.
  const tiles = source.osmRelations ? 0 : 0.025;
  for (let south = lat - tiles; south < lat + tiles; south += OSM_TILE) {
    for (
      let west = lon - tiles * 1.4;
      west < lon + tiles * 1.4;
      west += OSM_TILE
    ) {
      const box = [west, south, west + OSM_TILE, south + OSM_TILE]
        .map((n) => n.toFixed(5))
        .join(',');
      elements.push(...(await osmApi(`/map.json?bbox=${box}`)));
    }
  }
  const nodes = new Map<number, LatLon>();
  const ways = new Map<number, Extract<OsmApiElement, { type: 'way' }>>();
  const relations = new Map<
    number,
    Extract<OsmApiElement, { type: 'relation' }>
  >();
  for (const e of elements) {
    if (e.type === 'node') nodes.set(e.id, { lat: e.lat, lon: e.lon });
    else if (e.type === 'way') ways.set(e.id, e);
    else relations.set(e.id, e);
  }
  const geometry = (way: { nodes: number[] }) =>
    way.nodes.map((id) => nodes.get(id)).filter((n): n is LatLon => !!n);
  const wanted = new Set(source.osmRelations ?? []);
  const out: (OsmWay | OsmRelation)[] = [
    ...[...ways.values()]
      .filter((w) => w.tags?.highway === 'raceway' || source.osmRelations)
      .map((w) => ({
        type: 'way' as const,
        id: w.id,
        tags: w.tags,
        geometry: geometry(w),
      })),
    ...[...relations.values()]
      .filter((r) => wanted.has(r.id))
      .map((r) => ({
        type: 'relation' as const,
        id: r.id,
        tags: r.tags,
        members: r.members.flatMap((m) => {
          const way = m.type === 'way' ? ways.get(m.ref) : undefined;
          return way
            ? [
                {
                  type: 'way' as const,
                  role: m.role,
                  ref: m.ref,
                  geometry: geometry(way),
                },
              ]
            : [];
        }),
      })),
  ];
  writeFileSync(osmFile(source.slug), `${JSON.stringify({ elements: out })}\n`);
}

async function fetchRaw(source: CircuitSource) {
  // The newest lap OpenF1 has sector positions for (Monaco 2026's laps
  // have none).
  const laps = await openF1RaceLaps(source);
  let race: RaceLap | null = laps[0] ?? null;
  let sectors: Sectors | null = null;
  for (const lap of laps) {
    sectors = await fetchSectors(lap);
    if (sectors) {
      race = lap;
      break;
    }
  }
  const res = await fetch(`${MULTIVIEWER}/${source.circuitKey}/2026`, {
    headers: { 'user-agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(60_000),
  });
  let raw: Raw;
  if (res.ok) {
    raw = (await res.json()) as Raw;
  } else if (race) {
    raw = await openF1Raw(source, race);
  } else {
    throw new Error(`${source.slug}: neither MultiViewer nor OpenF1 has a lap`);
  }
  writeFileSync(rawFile(source.slug), `${JSON.stringify(raw)}\n`);
  // A file read off formula1.com's map (it says so in `from`) stays: where
  // OpenF1 has no sectors, or (Hungaroring) has them out of order.
  const kept =
    existsSync(sectorsFile(source.slug)) &&
    (
      JSON.parse(readFileSync(sectorsFile(source.slug), 'utf8')) as {
        from?: string;
      } | null
    )?.from;
  if (!kept) {
    writeFileSync(sectorsFile(source.slug), `${JSON.stringify(sectors)}\n`);
  }
  await fetchOsm(source);
}

/**
 * OSM's lap candidates: raceway ways, and the ways of any circuit relation
 * (a street circuit's roads carry no raceway tag), as directed edges. A
 * relation's `forward`/`backward` members, and `oneway` ways, run one way.
 */
function readEdges(slug: string) {
  const raw = JSON.parse(readFileSync(osmFile(slug), 'utf8')) as {
    elements: (OsmWay | OsmRelation)[];
  };
  const ways = new Map<number, { geometry: LatLon[]; oneway: boolean }>();
  for (const element of raw.elements) {
    if (element.type === 'relation') {
      for (const member of element.members ?? []) {
        if (member.type !== 'way' || !member.geometry) continue;
        if (/pit|penalty/i.test(member.role)) continue;
        ways.set(member.ref, {
          geometry: member.geometry,
          // `forward` and `backward` roles are too often set against the
          // way's real direction to trust (Albert Park's are), and the car's
          // lap sets the direction anyway.
          oneway: false,
        });
      }
    } else if (
      element.type === 'way' &&
      !/pit|penalty/i.test(element.tags?.name ?? '') &&
      element.tags?.raceway !== 'pitlane' &&
      !ways.has(element.id)
    ) {
      ways.set(element.id, {
        geometry: element.geometry,
        oneway: false,
      });
    }
  }
  return [...ways.values()];
}

/**
 * Every closed loop in OSM within `LAP_TOLERANCE` of `metres`. One-way ways
 * are walked only in their own direction; the rest either way.
 */
function findLoops(slug: string, metres: number): Point[][] {
  const ways = readEdges(slug);
  if (ways.length === 0) {
    throw new Error(`${slug}: no OSM ways`);
  }
  const cos = Math.cos((ways[0]!.geometry[0]!.lat * Math.PI) / 180);
  type Edge = { id: number; to: string; points: Point[]; metres: number };
  const edges = new Map<string, Edge[]>();
  const add = (from: string, edge: Edge) =>
    edges.set(from, [...(edges.get(from) ?? []), edge]);
  // Split every way where another way meets it, not only at its ends: OSM
  // often joins a way to the middle of another.
  const uses = new Map<string, number>();
  for (const way of ways) {
    for (const node of new Set(way.geometry.map(key))) {
      uses.set(node, (uses.get(node) ?? 0) + 1);
    }
  }
  let id = 0;
  const addPiece = (nodes: LatLon[], oneway: boolean) => {
    const points = nodes.map((p) => project(p, cos));
    const m = length(points);
    const [first, last] = [key(nodes[0]!), key(nodes.at(-1)!)];
    id += 1;
    add(first, { id, to: last, points, metres: m });
    if (!oneway) {
      add(last, { id, to: first, points: [...points].reverse(), metres: m });
    }
  };
  for (const way of ways) {
    let from = 0;
    way.geometry.forEach((node, i) => {
      if (
        i > from &&
        (i === way.geometry.length - 1 || (uses.get(key(node)) ?? 0) > 1)
      ) {
        addPiece(way.geometry.slice(from, i + 1), way.oneway);
        from = i;
      }
    });
  }
  // Bridge a gap where the mapped track breaks off and resumes a few metres
  // on (Monaco's relation has three): join each dead end to the nearest
  // other dead end within GAP_METRES, in a straight line.
  const position = new Map<string, LatLon>();
  for (const way of ways)
    for (const node of way.geometry) position.set(key(node), node);
  const deadEnds = [...edges.entries()]
    .filter(([, out]) => out.length === 1)
    .map(([node]) => node);
  const bridged = new Set<string>();
  for (const a of deadEnds) {
    const pa = project(position.get(a)!, cos);
    let best: { node: string; metres: number } | null = null;
    for (const b of deadEnds) {
      if (b === a || edges.get(a)![0]!.to === b) continue;
      const metres = Math.hypot(...minus(project(position.get(b)!, cos), pa));
      if (metres < GAP_METRES && (!best || metres < best.metres))
        best = { node: b, metres };
    }
    const pair = best ? [a, best.node].sort().join('|') : '';
    if (best && !bridged.has(pair)) {
      bridged.add(pair);
      addPiece([position.get(a)!, position.get(best.node)!], false);
    }
  }

  const [low, high] = [
    metres * (1 - LAP_TOLERANCE),
    metres * (1 + LAP_TOLERANCE),
  ];
  const loops = new Map<string, Point[]>();
  let budget = 3_000_000;
  for (const origin of edges.keys()) {
    const stack: {
      node: string;
      path: Edge[];
      metres: number;
      seen: Set<string>;
    }[] = [{ node: origin, path: [], metres: 0, seen: new Set([origin]) }];
    while (stack.length > 0 && budget > 0) {
      budget -= 1;
      const { node, path, metres: so, seen } = stack.pop()!;
      for (const edge of edges.get(node) ?? []) {
        const total = so + edge.metres;
        if (total > high || path.some((e) => e.id === edge.id)) continue;
        if (edge.to === origin) {
          if (total >= low) {
            const id = [...path, edge]
              .map((e) => e.id)
              .sort((a, b) => a - b)
              .join(',');
            if (!loops.has(id)) {
              const points: Point[] = [];
              for (const step of [...path, edge]) {
                points.push(
                  ...(points.length === 0 ? step.points : step.points.slice(1)),
                );
              }
              loops.set(id, points.slice(0, -1));
            }
          }
          continue;
        }
        if (!seen.has(edge.to)) {
          stack.push({
            node: edge.to,
            path: [...path, edge],
            metres: total,
            seen: new Set([...seen, edge.to]),
          });
        }
      }
    }
  }
  return [...loops.values()];
}

function build(source: CircuitSource) {
  const raw = JSON.parse(readFileSync(rawFile(source.slug), 'utf8')) as Raw;
  // The data is y-up; the screen is y-down.
  const toScreen = (x: number, y: number) =>
    rotate([x, -y], source.rotationDeg);
  const carRaw = raw.x.map((x, i) => toScreen(x, raw.y[i]!));
  const sectors = JSON.parse(
    readFileSync(sectorsFile(source.slug), 'utf8'),
  ) as Sectors | null;
  let car = resample(carRaw, CAR_POINTS);
  const rawCorners: Raw['corners'] = (
    existsSync(cornersFile(source.slug))
      ? (
          JSON.parse(readFileSync(cornersFile(source.slug), 'utf8')) as {
            corners: Raw['corners'];
          }
        ).corners
      : raw.corners
  ).filter(
    (corner) =>
      !source.hiddenCorners?.includes(`${corner.number}${corner.letter ?? ''}`),
  );
  // A lap whose points run against the direction of travel meets its
  // corners in falling order; turn it round.
  const cornerIndices = rawCorners.map((corner) =>
    nearestIndex(car, toScreen(corner.trackPosition.x, corner.trackPosition.y)),
  );
  let rising = 0;
  cornerIndices.forEach((index, i) => {
    const next = cornerIndices[(i + 1) % cornerIndices.length]!;
    const step = (next - index + car.length) % car.length;
    rising += step < car.length / 2 ? 1 : -1;
  });
  if (rising < 0) {
    car = [car[0]!, ...car.slice(1).reverse()];
  }
  // Position data is in decimetres.
  const carMetres = length([...carRaw, carRaw[0]!]) / 10;

  // OSM's centre line: the loop near the lap's length whose shape fits the
  // car's lap best, laid on it.
  const span =
    Math.max(...car.map((p) => p[0])) - Math.min(...car.map((p) => p[0]));
  const loops = findLoops(source.slug, carMetres * 1.015);
  let best: ReturnType<typeof fitOnto> | null = null;
  for (const loop of loops) {
    const fit = fitOnto(resample(loop, CAR_POINTS), car);
    if (!best || fit.error < best.error) best = fit;
  }
  // Where OSM has no loop that fits (Madring's public-road half is not
  // mapped as track), the car's own lap stands in, smoothed harder: its
  // corners come out rounder, but the shape is right.
  const fromCar = !best || best.error > span * MAX_FIT_ERROR;
  if (fromCar) {
    console.warn(
      `${source.slug}: ${loops.length} OSM loops, best ${best ? ((best.error / span) * 100).toFixed(1) : '-'}% off the car's lap; drawing the car's lap`,
    );
  }
  const { fitted, error } = fromCar ? { fitted: car, error: 0 } : best!;
  const clockwise = signedArea(car) > 0;
  let line =
    signedArea(fitted) > 0 === clockwise ? fitted : [...fitted].reverse();
  // The lap starts where the car's lap did, moved to where formula1.com's
  // map puts the line where the two differ.
  const shift = Math.round(
    ((source.startShiftMetres ?? 0) / carMetres) * line.length,
  );
  const first =
    (nearestIndex(line, car[0]!) + shift + line.length) % line.length;
  line = [...line.slice(first), ...line.slice(0, first)];
  let points = smooth(
    resample(despike(resample(line, RESAMPLE_POINTS)), RESAMPLE_POINTS),
    fromCar ? CAR_SMOOTH_RADIUS : SMOOTH_RADIUS,
  );

  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const scale = WIDTH / (Math.max(...xs) - minX);
  const fit = ([x, y]: Point): Point => [
    (x - minX) * scale,
    (y - minY) * scale,
  ];
  points = points.map(fit);

  const simplified = simplify([...points, points[0]!], SIMPLIFY_EPSILON);
  const d = curve(simplified.slice(0, -1), true);

  // The three sectors, each its own open path, meeting where the timed
  // sectors ended.
  let sectorPaths: [string, string, string] | null = null;
  if (sectors) {
    const [end1, end2] = sectors.ends.map(([x, y]) =>
      nearestIndex(points, fit(toScreen(x, y))),
    ) as [number, number];
    if (!(0 < end1 && end1 < end2 && end2 < points.length - 1)) {
      throw new Error(`${source.slug}: the sector ends are out of order`);
    }
    sectorPaths = [
      points.slice(0, end1 + 1),
      points.slice(end1, end2 + 1),
      [...points.slice(end2), points[0]!],
    ].map((part) => curve(simplify(part, SIMPLIFY_EPSILON), false)) as [
      string,
      string,
      string,
    ];
  }

  // The start/finish line: the lap's first point, across the direction of
  // travel.
  const [s0, s1] = [points[0]!, points[3]!];
  const travel = (Math.atan2(s1[1] - s0[1], s1[0] - s0[0]) * 180) / Math.PI;

  // Corner numbers sit off the track on the side F1's own map puts them, at
  // a fixed distance from the centre line.
  // A badge reads as its own corner's only while that stretch of track is
  // the nearest to it: badges pushed off a crowded corner (Monaco's
  // swimming pool, Suzuka's 17) otherwise land beside another one.
  const distances = (p: Point, own: number) => {
    let [mine, other] = [Infinity, Infinity];
    points.forEach((q, i) => {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const apart = Math.abs(i - own);
      if (Math.min(apart, points.length - apart) <= CORNER_OWN_STRETCH) {
        mine = Math.min(mine, d);
      } else {
        other = Math.min(other, d);
      }
    });
    return { mine, other };
  };
  const readsAsOwn = (p: Point, own: number) => {
    const { mine, other } = distances(p, own);
    return (
      mine >= CORNER_TRACK_CLEARANCE - 1 &&
      other >= CORNER_TRACK_CLEARANCE &&
      other > mine + CORNER_OWN_MARGIN
    );
  };
  const turn = ([x, y]: Point, degrees: number): Point =>
    rotate([x, y], degrees);
  // MultiViewer's side first, then turned a little, then the other side.
  const TURNS = [0, 30, -30, 60, -60, 90, -90, 180, 150, -150, 120, -120];

  const placed = rawCorners.map((corner) => {
    const at = fit(toScreen(corner.trackPosition.x, corner.trackPosition.y));
    const index = nearestIndex(points, at);
    const nearest = points[index]!;
    // MultiViewer's angle points from the corner to where its label goes,
    // in the data's own frame.
    const preferred = rotate(
      [
        Math.cos((corner.angle * Math.PI) / 180),
        -Math.sin((corner.angle * Math.PI) / 180),
      ],
      source.rotationDeg,
    );
    return {
      n: `${corner.number}${corner.letter ?? ''}`,
      index,
      nearest,
      preferred,
      away: preferred,
      at: [
        nearest[0] + preferred[0] * CORNER_LABEL_OFFSET,
        nearest[1] + preferred[1] * CORNER_LABEL_OFFSET,
      ] as [number, number],
    };
  });
  type Placed = (typeof placed)[number];
  const overlaps = (corner: Placed, p: Point) =>
    placed.some(
      (other) =>
        other !== corner &&
        Math.hypot(other.at[0] - p[0], other.at[1] - p[1]) < CORNER_BADGE_GAP,
    );
  // Choose where a badge goes: the first direction, nearest first, where it
  // reads as its own corner (and, once the others are placed, clears them).
  // Where none does (a badge squeezed between two stretches, COTA's 14),
  // the spot that leans furthest towards its own corner.
  const choose = (corner: Placed, avoidOthers: boolean) => {
    let fallback: { away: Point; at: Point; lean: number } | null = null;
    for (const offset of CORNER_OFFSETS) {
      for (const degrees of TURNS) {
        const away = turn(corner.preferred, degrees);
        const at: Point = [
          corner.nearest[0] + away[0] * offset,
          corner.nearest[1] + away[1] * offset,
        ];
        if (avoidOthers && overlaps(corner, at)) continue;
        if (readsAsOwn(at, corner.index)) {
          corner.away = away;
          corner.at = at;
          return;
        }
        const { mine, other } = distances(at, corner.index);
        const lean = Math.min(other - mine, other - CORNER_TRACK_CLEARANCE);
        if (
          mine >= CORNER_TRACK_CLEARANCE - 1 &&
          (!fallback || lean > fallback.lean)
        ) {
          fallback = { away, at, lean };
        }
      }
    }
    if (fallback) {
      corner.away = fallback.away;
      corner.at = fallback.at;
    }
  };
  const pinned = new Set<Placed>();
  for (const corner of placed) {
    const at = source.cornerBadges?.[corner.n];
    if (at) {
      corner.at = [at[0], at[1]];
      pinned.add(corner);
    }
  }
  for (const corner of placed) {
    if (!pinned.has(corner)) choose(corner, false);
  }

  // Corners close together (Madring's 5 and 5A, a chicane's two apexes) put
  // their badges on top of each other. Push each overlapping pair apart,
  // then any badge that ends up on the track back off it along its own
  // direction, until nothing moves. A badge the pushing leaves beside
  // another stretch of track is placed again, clear of the rest.
  const relax = () => {
    for (let round = 0; round < 60; round += 1) {
      let moved = false;
      for (let i = 0; i < placed.length; i += 1) {
        for (let j = i + 1; j < placed.length; j += 1) {
          if (pinned.has(placed[i]!) && pinned.has(placed[j]!)) continue;
          const [a, b] = [placed[i]!.at, placed[j]!.at];
          const gap = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (gap < CORNER_BADGE_GAP) {
            const [ux, uy] =
              gap > 0.01
                ? [(b[0] - a[0]) / gap, (b[1] - a[1]) / gap]
                : [-placed[i]!.away[1], placed[i]!.away[0]];
            // A pinned badge stays put; the other moves the whole way.
            const push = (CORNER_BADGE_GAP - gap) / 2 + 0.5;
            const [pa, pb] = pinned.has(placed[i]!)
              ? [0, push * 2]
              : pinned.has(placed[j]!)
                ? [push * 2, 0]
                : [push, push];
            a[0] -= ux * pa;
            a[1] -= uy * pa;
            b[0] += ux * pb;
            b[1] += uy * pb;
            moved = true;
          }
        }
      }
      for (const corner of placed) {
        if (pinned.has(corner)) continue;
        const clearance = nearestDistance(points, corner.at);
        if (clearance < CORNER_TRACK_CLEARANCE) {
          const out = CORNER_TRACK_CLEARANCE - clearance + 0.5;
          corner.at[0] += corner.away[0] * out;
          corner.at[1] += corner.away[1] * out;
          moved = true;
        }
      }
      if (!moved) break;
    }
  };
  relax();
  for (let pass = 0; pass < 4; pass += 1) {
    const stray = placed.filter(
      (c) => !pinned.has(c) && !readsAsOwn(c.at, c.index),
    );
    if (stray.length === 0) break;
    for (const corner of stray) choose(corner, true);
    relax();
  }
  for (const corner of placed) {
    if (!pinned.has(corner) && !readsAsOwn(corner.at, corner.index)) {
      const { mine, other } = distances(corner.at, corner.index);
      console.warn(
        `${source.slug}: T${corner.n}'s badge is ${Math.round(mine)} from its corner and ${Math.round(other)} from other track`,
      );
    }
  }
  const corners = placed.map(({ n, at }) => ({
    n,
    x: Math.round(at[0]),
    y: Math.round(at[1]),
  }));

  // The chequered flag and the chevrons ahead of it, beside the line: inside
  // the lap where they fit, as F1's maps put them, else outside, else
  // slid along the straight. They must clear every corner badge and every
  // other stretch of track.
  const direction: Point = [
    Math.cos((travel * Math.PI) / 180),
    Math.sin((travel * Math.PI) / 180),
  ];
  const inside = clockwise ? 1 : -1;
  const normal: Point = [-direction[1] * inside, direction[0] * inside];
  const along = (p: Point, distance: number): Point => [
    p[0] + direction[0] * distance,
    p[1] + direction[1] * distance,
  ];
  const clear = (p: Point) =>
    corners.every(
      (c) => Math.hypot(c.x - p[0], c.y - p[1]) > CORNER_BADGE + FLAG_CLEARANCE,
    ) &&
    points.every(
      (q, i) =>
        Math.hypot(q[0] - p[0], q[1] - p[1]) > FLAG_CLEARANCE ||
        // The start/finish straight itself, either side of the line.
        Math.min(i, points.length - i) < 60,
    );
  const flag = (() => {
    for (const shift of [0, -80, 80, -160, 160, -240, 240]) {
      for (const side of [1, -1]) {
        const at: Point = along(
          [
            points[0]![0] + normal[0] * side * FLAG_OFFSET,
            points[0]![1] + normal[1] * side * FLAG_OFFSET,
          ],
          shift,
        );
        if (clear(at) && clear(along(at, CHEVRONS_AHEAD))) {
          return { x: Math.round(at[0]), y: Math.round(at[1]) };
        }
      }
    }
    throw new Error(`${source.slug}: no room for the start/finish flag`);
  })();

  return {
    slug: source.slug,
    lap: `${fromCar ? "Car's lap" : `OSM centre line (${loops.length} loops tried)`} on ${raw.circuitName} ${raw.year} ${raw.candidateLap.session}, lap ${raw.candidateLap.lapNumber}, car ${raw.candidateLap.driverNumber}: ${((error / span) * 100).toFixed(2)}% off`,
    width: WIDTH,
    height: Math.round((Math.max(...ys) - minY) * scale),
    d,
    sectors: sectorPaths,
    start: {
      x: Math.round(points[0]![0]),
      y: Math.round(points[0]![1]),
      angle: Math.round(travel),
    },
    flag,
    corners,
  };
}

function render(laps: ReturnType<typeof build>[]) {
  return `/**
 * Circuit maps, keyed by circuit slug (\`packages/shared/src/circuits.ts\`).
 * The landing and write-up heroes draw \`d\` behind the race name; the race
 * weekend page (\`CircuitLapMap\`) and the TRMNL off-season screen draw the
 * full map, with its sectors, corners and start/finish line.
 *
 * GENERATED by \`scripts/generate-circuit-laps.mts\` from OpenStreetMap's
 * centre line (© OpenStreetMap contributors, ODbL) laid on F1's car-position
 * data, which gives the corners and sectors; raw files in
 * \`artifacts/circuit-laps/raw/\`. Do not edit by hand. A circuit without an
 * entry has no map. Each path starts at the start/finish line and runs the
 * way the race does, so the car the hero sends round goes the right way.
 * Each sits the way up formula1.com's map draws it.
 */

type CircuitLap = {
  width: number;
  height: number;
  /** One closed path in lap order, starting at the start/finish line. */
  d: string;
  /**
   * Sectors 1, 2 and 3: open paths that together make \`d\`. Null where F1
   * has not raced since sector data began (2023).
   */
  sectors: readonly [string, string, string] | null;
  /** The start/finish line and the direction of travel there, in degrees. */
  start: { x: number; y: number; angle: number };
  /**
   * Where the chequered flag goes beside the line, clear of the badges. Drawn
   * turned to \`start.angle\`, with the chevrons ${CHEVRONS_AHEAD} ahead of it.
   */
  flag: { x: number; y: number };
  /** Where each corner's number goes, just off the track. Empty where F1's corner data is missing. */
  corners: readonly { n: string; x: number; y: number }[];
};

const CIRCUIT_LAPS: Record<string, CircuitLap> = {
${laps
  .map(
    (lap) => `  // ${lap.lap}.
  '${lap.slug}': {
    width: ${lap.width},
    height: ${lap.height},
    d: '${lap.d}',
    sectors: ${JSON.stringify(lap.sectors)},
    start: ${JSON.stringify(lap.start)},
    flag: ${JSON.stringify(lap.flag)},
    corners: ${JSON.stringify(lap.corners)},
  },`,
  )
  .join('\n')}
};

export function getCircuitLap(circuitSlug: string | undefined) {
  return circuitSlug ? (CIRCUIT_LAPS[circuitSlug] ?? null) : null;
}
`;
}

async function main() {
  const only = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
  const chosen =
    only.length > 0 ? CIRCUITS.filter((c) => only.includes(c.slug)) : CIRCUITS;
  if (process.argv.includes('--fetch')) {
    for (const source of chosen) {
      console.log(`fetching ${source.slug}`);
      await fetchRaw(source).catch((error: Error) =>
        console.error(`${source.slug}: fetch failed: ${error.message}`),
      );
    }
  } else if (process.argv.includes('--fetch-osm')) {
    for (const source of chosen) {
      console.log(`fetching ${source.slug} from OSM`);
      await fetchOsm(source);
    }
  }
  const laps = [];
  const failed: string[] = [];
  for (const source of CIRCUITS) {
    if (
      !existsSync(rawFile(source.slug)) ||
      !existsSync(osmFile(source.slug))
    ) {
      failed.push(
        `${source.slug}: no raw files yet (run with --fetch ${source.slug})`,
      );
      continue;
    }
    try {
      laps.push(build(source));
    } catch (error) {
      failed.push((error as Error).message);
    }
  }
  writeFileSync(OUT, render(laps));
  for (const lap of laps) {
    console.log(
      `${lap.slug}: ${lap.lap}, ${lap.corners.length} corners${lap.sectors ? '' : ', no sectors'}`,
    );
  }
  console.log('Now run: pnpm exec oxfmt packages/shared/src/circuitLaps.ts');
  if (failed.length > 0) {
    // The rest are written: a circuit without an entry has no map.
    console.error(`\nLeft out (no map):\n${failed.join('\n')}`);
    process.exitCode = 1;
  }
}

await main();
