/**
 * Draws the App Store and Google Play screenshots from the plain captures in
 * `store-screenshots/raw/`: a caption over each, or just a frame for Android
 * tablets, where Play asks for no added text. Captures are only ever cropped,
 * below the status bar (or at `top`, in source pixels), so clocks do not differ.
 *
 *   node scripts/compose-store-screenshots.mjs
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(join(app, '../web/package.json'))(
  '@playwright/test',
);
const shots = join(app, 'store-screenshots');
function uri(path, type) {
  return `data:${type};base64,${readFileSync(path).toString('base64')}`;
}
const font = uri(
  join(app, '../web/public/fonts/rubik-latin-var.woff2'),
  'font/woff2',
);

const TOP5 = 'Pick your top five';
const DUEL = 'Pick the team-mates';
const SCORED = 'See what you scored';
const BOARD = 'Climb the standings';
const CAR = 'Make it yours';

const APPLE = {
  '01-top5': TOP5,
  '02-duel': DUEL,
  '03-scored': SCORED,
  '04-leaderboard': BOARD,
  '05-your-car': CAR,
};
const PLAY_TABLET = {
  '01-top5': null,
  '02-duel': null,
  '03-leaderboard': null,
  '04-your-car': null,
  '05-home': null,
};
const SETS = [
  {
    raw: 'iphone',
    out: 'iphone-medium',
    width: 1206,
    height: 2622,
    shots: APPLE,
    top: { default: 175 },
  },
  {
    raw: 'ipad',
    out: 'ipad-13',
    width: 2064,
    height: 2752,
    shots: APPLE,
    radius: 0.03,
    top: { default: 50 },
    // Short enough that the save button under the top five is not cut in half.
    header: 0.155,
    scale: 0.86,
    zoom: { '02-duel': 1.25, '05-your-car': 1.15 },
  },
  {
    // The open Duo on its side: the caption is sized by the height it has.
    raw: 'duo',
    out: 'duo',
    width: 2853,
    height: 2007,
    shots: APPLE,
    radius: 0.03,
    header: 0.16,
    captionSize: 180,
    scale: 0.85,
  },
  {
    raw: 'play-phone',
    out: 'play/phone',
    width: 1080,
    height: 1920,
    top: { default: 90 },
    shots: {
      '01-top5': TOP5,
      '02-duel': DUEL,
      '03-leaderboard': BOARD,
      '04-your-car': CAR,
      '05-home': 'Know when picks lock',
    },
  },
  {
    raw: 'play-tablet-7',
    out: 'play/tablet-7',
    width: 1080,
    height: 1920,
    shots: PLAY_TABLET,
    ratio: 1.6,
  },
  {
    raw: 'play-tablet-10',
    out: 'play/tablet-10',
    width: 1440,
    height: 2560,
    shots: PLAY_TABLET,
    ratio: 1.6,
  },
];

function html(set, name) {
  const {
    raw,
    width,
    height,
    shots: captions,
    radius = 0.06,
    ratio,
    header = 0.17,
    scale = 0.88,
    captionSize = Math.round(width * 0.08),
  } = set;
  const caption = captions[name];
  const zoom = set.zoom?.[name] ?? 1;
  const imageWidth = width * scale * zoom;
  const imageTop = (set.top?.[name] ?? set.top?.default ?? 0) * scale * zoom;
  // With no caption the whole capture shows, centred.
  const box = caption
    ? `top: ${header * 100}%; bottom: -60px`
    : `top: ${(height - width * scale * ratio) / 2}px; height: ${width * scale * ratio}px`;
  return `<style>
    @font-face { font-family: Rubik; src: url(${font}); font-weight: 300 900 }
    body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; position: relative;
      background: radial-gradient(circle at 50% 30%, #3d382a, #1c1913 70%) }
    .beam { position: absolute; top: 0; width: 60%; height: 100%; background: linear-gradient(rgb(212 255 63 / .3), rgb(212 255 63 / .04)) }
    h1 { position: absolute; top: 0; height: ${header * 100}%; width: 100%; margin: 0; display: grid; place-items: center;
      font: 900 ${captionSize}px/1 Rubik; letter-spacing: -.035em; color: #d4ff3f; text-shadow: 0 ${captionSize * 0.07}px 0 #0f0d0a }
    .screen { position: absolute; ${box}; left: ${((1 - scale) / 2) * 100}%; width: ${scale * 100}%; overflow: hidden;
      box-sizing: border-box; border: ${width * 0.01}px solid #0f0d0a; border-radius: ${width * radius}px; background: #1c1913 }
    img { position: absolute; top: ${-imageTop}px; left: ${(width * scale - imageWidth) / 2 - width * 0.01}px; width: ${imageWidth}px }
  </style>
  <div class="beam" style="left:-12%;clip-path:polygon(0 0,35% 0,100% 100%,25% 100%)"></div>
  <div class="beam" style="right:-12%;clip-path:polygon(65% 0,100% 0,75% 100%,0 100%)"></div>
  <h1>${caption ?? ''}</h1>
  <div class="screen"><img src="${uri(join(shots, 'raw', raw, `${name}.jpg`), 'image/jpeg')}"></div>`;
}

const browser = await chromium.launch();
for (const set of SETS) {
  const page = await browser.newPage({
    viewport: { width: set.width, height: set.height },
  });
  for (const name of Object.keys(set.shots)) {
    await page.setContent(html(set, name));
    await page.evaluate(() => document.fonts.ready);
    // JPEG: both stores take it, and it is a fifth of the size in git.
    await page.screenshot({
      path: join(shots, set.out, `${name}.jpg`),
      quality: 92,
    });
  }
  await page.close();
}
await browser.close();
