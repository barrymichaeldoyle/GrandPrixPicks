import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

import { colors } from '@grandprixpicks/shared/tokens';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import type { ReactNode } from 'react';
import satori from 'satori';

import { loadFonts } from '../src/lib/og/fonts';
import { col, night, podium, row, title } from '../src/lib/og/kit';

/**
 * Renders the @GrandPrixPicks and r/GPPicks profile art into `public/social/`.
 *
 * On demand rather than at build time: unlike `og-default.png`, nothing serves
 * these to a crawler. They are uploaded to X and Reddit by hand, so building
 * them every time would churn several large PNGs in git without changing
 * anything anybody sees. Run it when the copy or the palette changes:
 *
 *   pnpm --filter @grandprixpicks/web render-x-banner
 *   pnpm --filter @grandprixpicks/web render-reddit-banners
 *
 * Fonts come from `src/lib/og/fonts.ts`, the same loader the share cards use,
 * so the banners cannot drift onto a different typeface from the OG images.
 */

/*
 * X's three layout traps, all of which the previous banner ignored.
 *
 * 1. The avatar overlaps the lower left. It renders about 200x200 at desktop
 *    sizes and hangs below the banner's bottom edge, so the bottom-left corner
 *    is not usable space, it is a hole.
 * 2. The top and bottom bands crop by different amounts depending on viewport
 *    and whether the profile is seen in-app or on web. Anything within ~50px of
 *    a horizontal edge is not guaranteed to survive.
 * 3. The left and right edges crop on narrow mobile viewports.
 *
 * Reddit uses three different shapes here: a 1000x300 user-profile cover and
 * separate 1072x128 desktop / 1080x128 mobile community strips. Each gets its
 * own composition. The community assets render at 2x those minimum dimensions
 * so type stays crisp after Reddit resamples the upload.
 */
const X_AVATAR_COLUMN = 340;
const X_EDGE_SAFE = 96;

const PLAIN_HELMET_COLORS = [
  colors.accent,
  '#ff5a5f',
  '#ff9d2e',
  '#2df069',
  '#e36bff',
];

/**
 * X header: the night, the pitch and five helmets, like the share cards.
 *
 * Nothing on it dates: no driver, livery, round or season. No wordmark or
 * domain either, since X prints the name and the bio link just below.
 */
function xBanner(width: number, height: number): ReactNode {
  const helmets = PLAIN_HELMET_COLORS.map((color) => ({ code: '', color }));
  return night(
    { width, height },
    `0 ${X_EDGE_SAFE}px 0 ${X_AVATAR_COLUMN}px`,
    row(
      { flex: 1, alignItems: 'center', justifyContent: 'space-between' },
      // Not the landing headline: the account is news first (see the bio),
      // and the game is the second thing it does.
      col(
        {},
        title('F1 news,', 66),
        title('race previews and', 66),
        title('a free Top 5 game.', 66),
      ),
      row(
        { alignSelf: 'flex-end' },
        podium(helmets, { width: 390, height: 350, gap: 8 }),
      ),
    ),
  );
}

/**
 * Reddit user profile. The left quarter stays empty for the avatar.
 */
function redditProfileBanner(width: number, height: number): ReactNode {
  const helmets = PLAIN_HELMET_COLORS.map((color) => ({ code: '', color }));
  return night(
    { width, height },
    '0 56px 0 240px',
    row(
      { flex: 1, alignItems: 'center', justifyContent: 'space-between' },
      col(
        {},
        title('Pick your F1', 48),
        title('top five for', 48),
        title('every session.', 48),
      ),
      row(
        { alignSelf: 'flex-end' },
        podium(helmets, { width: 270, height: 220, gap: 6 }),
      ),
    ),
  );
}

/**
 * Community strip, one for desktop and one for mobile. Reddit crops the sides
 * and puts the icon and name below, so it all sits in the middle and neither
 * repeats.
 */
function redditCommunityBanner(width: number, height: number): ReactNode {
  const helmets = PLAIN_HELMET_COLORS.map((color) => ({ code: '', color }));
  return night(
    { width, height },
    '0',
    row(
      { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 72 },
      col(
        {},
        title('Pick your F1 top five', 62),
        title('for every session.', 62),
      ),
      row(
        { alignSelf: 'flex-end' },
        podium(helmets, { width: 290, height: 206, gap: 6 }),
      ),
    ),
  );
}

/**
 * Google Play's feature graphic. Play may crop the edges and puts the icon and
 * the app name beside it, so everything sits well inside and neither repeats.
 */
function playFeatureGraphic(width: number, height: number): ReactNode {
  // Plain colours and no codes: a driver or a livery would date it.
  const helmets = PLAIN_HELMET_COLORS.map((color) => ({ code: '', color }));
  return night(
    { width, height },
    '0 64px',
    row(
      { flex: 1, alignItems: 'center', justifyContent: 'space-between' },
      col(
        {},
        title('Pick your F1', 58),
        title('top five for', 58),
        title('every session.', 58),
      ),
      // Standing on the kerb.
      row(
        { alignSelf: 'flex-end' },
        podium(helmets, { width: 450, height: 290, gap: 8 }),
      ),
    ),
  );
}

async function renderPng(
  element: ReactNode,
  width: number,
  height: number,
  outPath: string,
) {
  const svg = await satori(element, {
    width,
    height,
    fonts: await loadFonts(),
  });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: width } })
    .render()
    .asPng();
  await writeFile(outPath, png);
  console.log('Wrote %s (%d x %d)', outPath, width, height);
}

async function main() {
  const require = createRequire(import.meta.url);
  await initWasm(
    await readFile(require.resolve('@resvg/resvg-wasm/index_bg.wasm')),
  );

  const xOnly = process.argv.includes('--x-only');
  const redditOnly = process.argv.includes('--reddit-only');

  if (process.argv.includes('--play-only')) {
    await renderPng(
      playFeatureGraphic(1024, 500),
      1024,
      500,
      '../mobile/store-screenshots/play/feature-graphic.png',
    );
    return;
  }

  if (!redditOnly) {
    await renderPng(
      xBanner(1500, 500),
      1500,
      500,
      'public/social/x-banner.png',
    );
  }

  if (!xOnly) {
    await renderPng(
      redditProfileBanner(1000, 300),
      1000,
      300,
      'public/social/reddit/profile-banner.png',
    );
    await renderPng(
      redditCommunityBanner(2144, 256),
      2144,
      256,
      'public/social/reddit/banner-desktop.png',
    );
    await renderPng(
      redditCommunityBanner(2160, 256),
      2160,
      256,
      'public/social/reddit/banner-mobile.png',
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
