import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

import { colors } from '@grandprixpicks/shared/tokens';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import type { ReactNode } from 'react';
import { createElement as e } from 'react';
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
 * so small mono type stays crisp after Reddit resamples the upload.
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

/** The shared two-line lockup; only the final phrase gets the brand accent. */
function brandHeadline(fontSize: number, align: 'left' | 'center'): ReactNode {
  const cross = align === 'center' ? 'center' : 'flex-start';
  return e(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column' as const,
        alignItems: cross,
        fontSize,
        fontWeight: 300,
        letterSpacing: -fontSize / 48,
        lineHeight: 1.08,
        color: colors.text,
      },
    },
    e('div', {}, "Everyone's a strategist"),
    e(
      'div',
      { style: { display: 'flex' } },
      e('div', {}, 'on Sunday.\u00a0'),
      e('div', { style: { color: colors.accent } }, 'Prove it.'),
    ),
  );
}

function redditLabel(text: string, fontSize: number): ReactNode {
  return e(
    'div',
    {
      style: {
        display: 'flex',
        fontFamily: 'IBM Plex Mono',
        fontSize,
        fontWeight: 500,
        letterSpacing: fontSize * 0.08,
        color: colors.textMuted,
      },
    },
    text,
  );
}

/** `.com`, not the `.app` the brief quoted. See `siteConfig.url`. */
function domainLine(fontSize: number): ReactNode {
  return e(
    'div',
    {
      style: {
        display: 'flex',
        fontSize,
        fontFamily: 'IBM Plex Mono',
        color: colors.textMuted,
      },
    },
    'GrandPrixPicks.com',
  );
}

function frame(
  width: number,
  height: number,
  ...children: ReactNode[]
): ReactNode {
  return e(
    'div',
    {
      style: {
        display: 'flex',
        position: 'relative' as const,
        width,
        height,
        // Flat. The brief asked for "the same subtle texture as the OG image";
        // there isn't one. Rule 2 of the system is that backgrounds are flat
        // colour, and the OG cards render on plain `page`.
        backgroundColor: colors.page,
        fontFamily: 'Archivo',
        color: colors.text,
        overflow: 'hidden' as const,
      },
    },
    ...children,
  );
}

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

/** One-line version for Reddit's very short community banner slot. */
function compactBrandHeadline(fontSize: number): ReactNode {
  return e(
    'div',
    {
      style: {
        display: 'flex',
        fontSize,
        fontWeight: 300,
        letterSpacing: -fontSize / 48,
        lineHeight: 1.08,
        color: colors.text,
      },
    },
    e('div', {}, "Everyone's a strategist on Sunday.\u00a0"),
    e('div', { style: { color: colors.accent } }, 'Prove it.'),
  );
}

/**
 * User-profile header. The left third stays expendable for Reddit's avatar;
 * the headline occupies the vertical centre that survives mobile cropping.
 */
function redditProfileBanner(): ReactNode {
  const width = 1000;
  const height = 300;
  return frame(
    width,
    height,
    e('div', {
      style: {
        position: 'absolute' as const,
        left: 226,
        top: 52,
        bottom: 52,
        width: 2,
        backgroundColor: colors.accent,
      },
    }),
    e(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column' as const,
          position: 'absolute' as const,
          left: 252,
          top: 45,
          width: 700,
        },
      },
      redditLabel('u/GrandPrixPicks', 12),
      e(
        'div',
        { style: { display: 'flex', marginTop: 13 } },
        brandHeadline(40, 'left'),
      ),
      e(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column' as const,
            marginTop: 13,
            fontSize: 15,
            lineHeight: 1.45,
            color: colors.textMuted,
          },
        },
        e('div', {}, 'Free F1 prediction game.'),
        e(
          'div',
          {},
          'Climb the global leaderboard. Compete with friends in private leagues.',
        ),
      ),
      e('div', { style: { display: 'flex', marginTop: 15 } }, domainLine(14)),
    ),
  );
}

/**
 * Community desktop header. It is deliberately typographic: Reddit supplies
 * the icon and community name directly below this strip, so duplicating a logo
 * lockup inside the image would create two competing mastheads.
 */
function redditCommunityDesktopBanner(): ReactNode {
  const width = 2144;
  const height = 256;
  return frame(
    width,
    height,
    e(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column' as const,
          alignItems: 'center',
          justifyContent: 'center',
          position: 'absolute' as const,
          left: 0,
          top: 0,
          width,
          height,
        },
      },
      redditLabel('r/GPPicks', 18),
      e(
        'div',
        { style: { display: 'flex', marginTop: 14 } },
        compactBrandHeadline(48),
      ),
      e(
        'div',
        {
          style: {
            display: 'flex',
            marginTop: 14,
            fontSize: 18,
            lineHeight: 1.4,
            color: colors.textMuted,
          },
        },
        'Free F1 prediction game. Climb the global leaderboard. Compete with friends in private leagues.',
      ),
      e('div', { style: { display: 'flex', marginTop: 11 } }, domainLine(16)),
    ),
  );
}

/** Mobile gets a quieter lockup with no body copy to become illegible. */
function redditCommunityMobileBanner(): ReactNode {
  const width = 2160;
  const height = 256;
  return frame(
    width,
    height,
    e(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column' as const,
          alignItems: 'center',
          justifyContent: 'center',
          position: 'absolute' as const,
          left: 0,
          top: 0,
          width,
          height,
        },
      },
      redditLabel('r/GPPicks', 18),
      e(
        'div',
        { style: { display: 'flex', marginTop: 18 } },
        compactBrandHeadline(42),
      ),
      e(
        'div',
        {
          style: {
            display: 'flex',
            marginTop: 16,
            fontSize: 17,
            lineHeight: 1.4,
            color: colors.textMuted,
          },
        },
        'Free F1 prediction game. Climb the global leaderboard. Compete with friends in private leagues.',
      ),
      e('div', { style: { display: 'flex', marginTop: 12 } }, domainLine(16)),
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
      redditProfileBanner(),
      1000,
      300,
      'public/social/reddit/profile-banner.png',
    );
    await renderPng(
      redditCommunityDesktopBanner(),
      2144,
      256,
      'public/social/reddit/banner-desktop.png',
    );
    await renderPng(
      redditCommunityMobileBanner(),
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
