import { brandMarkShapes, shapeMarkup } from '@grandprixpicks/shared/gridArt';
import { colors } from '@grandprixpicks/shared/tokens';

/**
 * The tab icon: the brand mark with no plate behind it, so the helmet gets
 * every pixel. `scripts/render-logo-png.mts` writes this to
 * `public/favicon.svg`, and `faviconBadge.test.ts` fails if that file is stale.
 *
 * It is inlined rather than fetched because the badge has to be able to appear
 * the instant the unread count arrives.
 */
export const FAVICON_ARTWORK = `<g transform="translate(-1.5 0.08) scale(0.35)">${brandMarkShapes().map(shapeMarkup).join('')}</g>`;

/**
 * The unread dot: amber, like the header badge, because errors and alerts are
 * amber in this system and the icon should not be the one place they turn red.
 *
 * The dot is a dot and never a number. It renders at 16 CSS pixels in a tab
 * strip, where the whole mark is the size of a word's first letter, so a digit
 * inside a third of it is not a digit any more. The count lives in the title
 * and in the OS badge, both of which have room for it.
 *
 * The larger circle behind it is ink, so the amber never sits directly against
 * the yellow helmet: at tab size those two hues are close enough to merge into
 * one shape.
 */
const BADGE = `
  <circle cx="23" cy="9" r="9" fill="#0d0c08"/>
  <circle cx="23" cy="9" r="6.5" fill="${colors.error}"/>
`;

function svgDataUrl(body: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">` +
    `${body}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;
}

/** The app icon with an unread dot, ready for a `<link rel="icon">` href. */
export const UNREAD_FAVICON_HREF = svgDataUrl(FAVICON_ARTWORK + BADGE);

/**
 * The app icon, unbadged, from the same source as the badged one.
 *
 * The indicator swaps this back in rather than removing its `<link>`, because a
 * removed icon link is not reliably re-read: browsers re-resolve the favicon
 * when an href changes, and may keep showing the last one they fetched when the
 * element simply disappears.
 */
export const PLAIN_FAVICON_HREF = svgDataUrl(FAVICON_ARTWORK);
