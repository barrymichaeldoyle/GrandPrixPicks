/**
 * Draws every logo file from the helmet in `packages/shared/src/gridArt.ts`,
 * so browser, install, email, profile and app icons cannot drift.
 *
 *   pnpm --filter @grandprixpicks/web render-logo            # web (every build)
 *   pnpm --filter @grandprixpicks/web render-logo --mobile   # app icons too
 *
 * The app icons need the flag because they are part of the Expo fingerprint:
 * once a changed one is on main, over-the-air updates stop reaching the app
 * that is in the stores. Run it only when cutting the next store build.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Shape } from '@grandprixpicks/shared/gridArt';
import {
  brandMarkShapes,
  brandSilhouetteShapes,
  helmetShapes,
  shapeMarkup,
} from '@grandprixpicks/shared/gridArt';
import { colors } from '@grandprixpicks/shared/tokens';
import { initWasm, Resvg } from '@resvg/resvg-wasm';

import { FAVICON_ARTWORK } from '../src/lib/faviconBadge';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE = join(ROOT, '..', 'mobile');

/** A drawing centred in a 100 unit square, `width` units across. */
function centred(shapes: Shape[], width: number): string {
  const scale = width / 100;
  // The helmet's box is 100 x 92.
  return `<g transform="translate(${50 - 50 * scale} ${50 - 46 * scale}) scale(${scale})">${shapes.map(shapeMarkup).join('')}</g>`;
}

const HELMET = helmetShapes({ fill: colors.accent });

/** Floodlights on the night. Square unless a radius is asked for. */
function plate(radius = 0): string {
  const beam = '<path d="M4 0H30L74 100H38Z" fill="url(#beam)"/>';
  return (
    '<defs><linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6ff8a" stop-opacity="0.3"/><stop offset="1" stop-color="#e6ff8a" stop-opacity="0.04"/></linearGradient>' +
    `<clipPath id="plate"><rect width="100" height="100" rx="${radius}"/></clipPath></defs>` +
    `<g clip-path="url(#plate)"><rect width="100" height="100" fill="${colors.page}"/>${beam}<g transform="translate(100 0) scale(-1 1)">${beam}</g></g>`
  );
}

async function png(path: string, size: number, body: string, box = 100) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}" width="${size}" height="${size}">${body}</svg>`;
  await writeFile(path, new Resvg(svg).render().asPng());
  console.log('Wrote %s (%d x %d)', path, size, size);
}

/** An .ico holding one 32px PNG, for clients that only ask for that path. */
async function ico(path: string, pngPath: string) {
  const image = await readFile(pngPath);
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(1, 4); // one image
  header.writeUInt8(32, 6);
  header.writeUInt8(32, 7);
  header.writeUInt16LE(1, 10); // colour planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(image.length, 14);
  header.writeUInt32LE(header.length, 18);
  await writeFile(path, Buffer.concat([header, image]));
  console.log('Wrote %s', path);
}

async function main() {
  const require = createRequire(import.meta.url);
  await initWasm(
    await readFile(require.resolve('@resvg/resvg-wasm/index_bg.wasm')),
  );

  const web = (name: string) => join(ROOT, 'public', name);
  const rounded = plate(19) + centred(HELMET, 86);
  // Platforms round the corners themselves.
  const square = plate() + centred(HELMET, 86);
  const silhouette = brandSilhouetteShapes('#ffffff');

  await writeFile(
    web('favicon.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" role="img" aria-label="Grand Prix Picks">${FAVICON_ARTWORK}</svg>\n`,
  );
  await png(web('favicon-16x16.png'), 16, FAVICON_ARTWORK, 32);
  await png(web('favicon-32x32.png'), 32, FAVICON_ARTWORK, 32);
  await ico(web('favicon.ico'), web('favicon-32x32.png'));
  await png(web('apple-touch-icon.png'), 180, square);
  await png(web('android-chrome-192x192.png'), 192, rounded);
  await png(web('android-chrome-512x512.png'), 512, rounded);
  // Launchers keep the middle 80%.
  await png(
    web('maskable-icon-512x512.png'),
    512,
    plate() + centred(HELMET, 64),
  );
  await png(web('notification-badge.png'), 96, centred(silhouette, 96));
  // Profile pictures, which are cropped to a circle.
  await png(web('logo-storefront.png'), 1024, square);
  // Emails show it small, and most clients cannot draw SVG.
  await png(
    web('logo-email.png'),
    128,
    plate(19) + centred(brandMarkShapes(), 80),
  );

  // TRMNL's black and white mark. Its templates carry their own copy
  // (`apps/trmnl/src/shared.liquid`).
  const ink = brandSilhouetteShapes('#000');
  await writeFile(
    web('trmnl-icon.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${centred(ink, 100)}</svg>\n`,
  );
  await png(
    web('trmnl-icon-512.png'),
    512,
    `<rect width="100" height="100" fill="#fff"/>${centred(ink, 76)}`,
  );

  if (!process.argv.includes('--mobile')) {
    return;
  }
  const asset = (name: string) => join(MOBILE, 'assets', name);
  await png(asset('icon.png'), 1024, square);
  await png(join(MOBILE, 'store-screenshots/play/icon-512.png'), 512, square);
  // Android keeps the middle two thirds of an adaptive icon.
  await png(asset('adaptive-icon.png'), 1024, centred(HELMET, 57));
  await png(asset('adaptive-background.png'), 1024, plate());
  // Themed icons keep only the outline, so the visor has to be a hole.
  await png(asset('monochrome-icon.png'), 1024, centred(silhouette, 54));
  await png(asset('splash-icon.png'), 512, centred(HELMET, 80));
  await png(asset('notification-icon.png'), 96, centred(silhouette, 96));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
