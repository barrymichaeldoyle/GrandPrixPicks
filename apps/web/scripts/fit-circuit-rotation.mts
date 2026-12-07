/**
 * Measures how far each lap in `packages/shared/src/circuitLaps.ts` is turned from
 * formula1.com's own map of that circuit, so `rotationDeg` in
 * `generate-circuit-laps.mts` can be set from a measurement rather than by
 * eye (by eye, Bahrain was 5° out).
 *
 *   pnpm --filter @grandprixpicks/web exec tsx scripts/fit-circuit-rotation.mts [slug...]
 *
 * For each circuit it fetches F1's map image, takes its dark track pixels,
 * and finds the turn, scale and shift that lay our lap on them best. It
 * prints the turn to add to `rotationDeg`, and how far the line then sits
 * from F1's on average as a share of the map's width. A turn near 0 and an
 * error under 1% is a match; a large error means a different layout (or a
 * stretched drawing: F1's Las Vegas art is about 8% wide).
 */
import { getCircuitLap } from '../../../packages/shared/src/circuitLaps';

/** formula1.com's image name for each circuit slug. */
/**
 * formula1.com's 2027 map for each circuit, as its race page links it
 * (`formula1.com/en/racing/2027/<race>`): the asset path on its image host.
 * The older 16x9 maps drew Portimão at a different angle and Singapore's
 * pre-2023 layout.
 */
const F1_MAPS: Record<string, string> = {
  sakhir: 'v1789978151/common/f1/2027/track/2027tracksakhirdetailed.png',
  jeddah: 'v1789978020/common/f1/2027/track/2027trackjeddahdetailed.png',
  'albert-park':
    'v1789978072/common/f1/2027/track/2027trackmelbournedetailed.png',
  suzuka: 'v1789978223/common/f1/2027/track/2027tracksuzukadetailed.png',
  shanghai: 'v1789978161/common/f1/2027/track/2027trackshanghaidetailed.png',
  miami: 'v1789978100/common/f1/2027/track/2027trackmiamidetailed.png',
  'gilles-villeneuve':
    'v1789978123/common/f1/2027/track/2027trackmontrealdetailed.png',
  monaco: 'v1789978109/common/f1/2027/track/2027trackmontecarlodetailed.png',
  portimao:
    'v1789745191/common/f1/2027/track/2027trackalgarveinternationalcircuitdetailed.png',
  silverstone:
    'v1789978175/common/f1/2027/track/2027tracksilverstonedetailed.png',
  'red-bull-ring':
    'v1789978211/common/f1/2027/track/2027trackspielbergdetailed.png',
  spa: 'v1789978197/common/f1/2027/track/2027trackspafrancorchampsdetailed.png',
  hungaroring:
    'v1789977986/common/f1/2027/track/2027trackhungaroringdetailed.png',
  monza: 'v1789978133/common/f1/2027/track/2027trackmonzadetailed.png',
  madring: 'v1789978062/common/f1/2027/track/2027trackmadringdetailed.png',
  baku: 'v1789977955/common/f1/2027/track/2027trackbakudetailed.png',
  'istanbul-park':
    'v1789737577/common/f1/2027/track/2027trackistanbuldetailed.png',
  'marina-bay':
    'v1789978188/common/f1/2027/track/2027tracksingaporedetailed.png',
  cota: 'v1789977948/common/f1/2027/track/2027trackaustindetailed.png',
  'mexico-city':
    'v1789978087/common/f1/2027/track/2027trackmexicocitydetailed.png',
  interlagos:
    'v1789977995/common/f1/2027/track/2027trackinterlagosdetailed.png',
  'las-vegas': 'v1789978035/common/f1/2027/track/2027tracklasvegasdetailed.png',
  lusail: 'v1789978048/common/f1/2027/track/2027tracklusaildetailed.png',
  'yas-marina':
    'v1789978256/common/f1/2027/track/2027trackyasmarinadetailed.png',
};

type Point = [number, number];

/**
 * F1's map as pixels. Its image host converts on request, so it is fetched
 * as a 32-bit BMP, which needs no decoder: a header, then rows of BGRA.
 */
async function trackPixels(name: string): Promise<Point[]> {
  const url = name.includes('/')
    ? `https://media.formula1.com/image/upload/f_bmp,c_limit,w_1600/${name}`
    : `https://media.formula1.com/image/upload/f_bmp,c_limit,w_1600/content/dam/fom-website/2018-redesign-assets/Circuit%20maps%2016x9/${name}_Circuit`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`${res.status} for ${url}`);
  }
  const bmp = Buffer.from(await res.arrayBuffer());
  const offset = bmp.readUInt32LE(10);
  const width = bmp.readInt32LE(18);
  const rows = bmp.readInt32LE(22);
  // 32-bit (BGRA) where the image has transparency, else 24-bit (BGR, each
  // row padded to four bytes).
  const bytes = bmp.readUInt16LE(28) / 8;
  if (bytes !== 3 && bytes !== 4) {
    throw new Error(`${name}: expected a 24- or 32-bit BMP`);
  }
  const stride = Math.ceil((width * bytes) / 4) * 4;
  const height = Math.abs(rows);
  const dark: Point[] = [];
  for (let row = 0; row < height; row += 1) {
    // A positive height stores the bottom row first.
    const y = rows > 0 ? height - 1 - row : row;
    for (let x = 0; x < width; x += 1) {
      const i = offset + row * stride + x * bytes;
      const [b, g, r] = [bmp[i]!, bmp[i + 1]!, bmp[i + 2]!];
      const a = bytes === 4 ? bmp[i + 3]! : 255;
      // F1's track is near-black (#15151e); its labels are green and pink.
      if (a > 128 && r < 70 && g < 70 && b < 80) {
        dark.push([x, y]);
      }
    }
  }
  // An even sample is plenty, and keeps the search quick.
  const step = Math.max(1, Math.floor(dark.length / 5000));
  return dark.filter((_, i) => i % step === 0);
}

function lapPoints(d: string): Point[] {
  const numbers = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const points: Point[] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    points.push([numbers[i]!, numbers[i + 1]!]);
  }
  return points.filter((_, i) => i % 2 === 0);
}

function centre(points: readonly Point[]): Point {
  const n = points.length;
  return points.reduce<Point>(
    (m, p) => [m[0] + p[0] / n, m[1] + p[1] / n],
    [0, 0],
  );
}

function spread(points: readonly Point[], c: Point): number {
  return Math.sqrt(
    points.reduce((s, p) => s + (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2, 0) /
      points.length,
  );
}

/** Mean distance from each of `ours`, placed by the parameters, to F1's ink. */
function cost(
  ours: readonly Point[],
  ink: readonly Point[],
  [turn, scale, tx, ty]: readonly number[],
): number {
  const [c, s] = [Math.cos(turn!), Math.sin(turn!)];
  let sum = 0;
  for (const [x, y] of ours) {
    const px = (x * c - y * s) * scale! + tx!;
    const py = (x * s + y * c) * scale! + ty!;
    let best = Infinity;
    for (const [ix, iy] of ink) {
      const d = (ix - px) ** 2 + (iy - py) ** 2;
      if (d < best) best = d;
    }
    sum += Math.sqrt(best);
  }
  return sum / ours.length;
}

async function fit(slug: string) {
  const lap = getCircuitLap(slug);
  const name = F1_MAPS[slug];
  if (!lap || !name) {
    return `${slug}: no lap or no formula1.com map`;
  }
  const ink = await trackPixels(name);
  const raw = lapPoints(lap.d);
  const oc = centre(raw);
  const ours: Point[] = raw
    .filter((_, i) => i % 3 === 0)
    .map(([x, y]) => [x - oc[0], y - oc[1]]);
  const ic = centre(ink);
  // F1's ink includes the corner badges round the lap, so its spread runs a
  // little wide; the search below corrects the scale.
  const scale0 = (spread(ink, ic) / spread(ours, [0, 0])) * 0.95;

  let params = [0, scale0, ic[0], ic[1]];
  let best = Infinity;
  for (let degrees = -180; degrees < 180; degrees += 4) {
    const trial = [(degrees * Math.PI) / 180, scale0, ic[0], ic[1]];
    const c = cost(ours, ink, trial);
    if (c < best) [best, params] = [c, trial];
  }
  const steps = [(2 * Math.PI) / 180, scale0 * 0.03, 12, 12];
  while (steps[0]! > (0.05 * Math.PI) / 180) {
    let moved = false;
    for (let k = 0; k < 4; k += 1) {
      for (const sign of [1, -1]) {
        const trial = [...params];
        trial[k]! += sign * steps[k]!;
        const c = cost(ours, ink, trial);
        if (c < best) [best, params, moved] = [c, trial, true];
      }
    }
    if (!moved) steps.forEach((_, k) => (steps[k]! /= 2));
  }
  const xs = ink.map((p) => p[0]);
  const width = Math.max(...xs) - Math.min(...xs);
  const turn = (params[0]! * 180) / Math.PI;
  return `${slug}: add ${turn >= 0 ? '+' : ''}${turn.toFixed(1)}° to rotationDeg, ${((best / width) * 100).toFixed(2)}% off`;
}

const slugs = process.argv.slice(2);
for (const slug of slugs.length > 0 ? slugs : Object.keys(F1_MAPS)) {
  console.log(await fit(slug));
}
