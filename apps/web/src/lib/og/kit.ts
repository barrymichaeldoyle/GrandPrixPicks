import type { ReactNode } from 'react';
import { createElement } from 'react';
import type { HelmetMood, Shape } from '@grandprixpicks/shared/gridArt';
import {
  CAR_VIEW_BOX,
  HELMET_VIEW_BOX,
  helmetShapes,
  playerCarShapes,
  TEAM_CAR_VIEW_BOX,
  teamCarShapes,
} from '@grandprixpicks/shared/gridArt';
import { isSecondSeat } from '@grandprixpicks/shared/teams';

import { readableTeamFill } from '../teamColors';
import { colors } from './styles';

/**
 * The Night grid, for pictures: the night ground with its kerb, yellow
 * titles, code plates, helmets and cars. Every share card and social card is
 * built from these, so they stay the same drawings the site uses
 * (`components/night`).
 */

// Shorthand for React.createElement: satori accepts ReactNode trees.
export const e = createElement;

export type Style = Record<string, string | number>;

/** A flex row. Satori needs `display: flex` on anything with two children. */
export function row(style: Style, ...children: ReactNode[]): ReactNode {
  return e('div', { style: { display: 'flex', ...style } }, ...children);
}

/** A flex column. */
export function col(style: Style, ...children: ReactNode[]): ReactNode {
  return row({ flexDirection: 'column', ...style }, ...children);
}

/* ────────── Drawings ────────── */

const ATTRIBUTES: Record<string, string> = {
  fillOpacity: 'fill-opacity',
  strokeOpacity: 'stroke-opacity',
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
};

/**
 * A shape as SVG markup. Text is left out: resvg draws images without the
 * card's fonts, so a number on a helmet would vanish or fall back.
 */
function shapeMarkup(shape: Shape): string {
  if (shape.tag === 'text') {
    return '';
  }
  const { tag, children, text: _text, role: _role, ...attributes } = shape;
  const attrs = Object.entries(attributes)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => ` ${ATTRIBUTES[name] ?? name}="${value}"`)
    .join('');
  return children
    ? `<${tag}${attrs}>${children.map(shapeMarkup).join('')}</${tag}>`
    : `<${tag}${attrs}/>`;
}

function svgDataUri(
  width: number,
  height: number,
  viewBox: string,
  body: string,
) {
  // Every drawing is ASCII, so `btoa` is safe and runs on Workers.
  return `data:image/svg+xml;base64,${btoa(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">${body}</svg>`,
  )}`;
}

function drawing(
  shapes: Shape[],
  viewBox: string,
  width: number,
  style: Style = {},
): ReactNode {
  const [, , boxWidth, boxHeight] = viewBox.split(' ').map(Number);
  const height = Math.round((width * boxHeight) / boxWidth);
  return e('img', {
    src: svgDataUri(width, height, viewBox, shapes.map(shapeMarkup).join('')),
    width,
    height,
    style,
  });
}

export type CardDriver = { code: string; color: string };

export function helmet(
  driver: CardDriver,
  width: number,
  mood?: HelmetMood,
  style?: Style,
): ReactNode {
  const { fill, ink } = readableTeamFill(driver.color);
  return drawing(
    helmetShapes({ fill, ink, chin: isSecondSeat(driver.code), mood }),
    HELMET_VIEW_BOX,
    width,
    style,
  );
}

/** A team's car with nobody in it. */
export function teamCar(color: string, width: number): ReactNode {
  return drawing(
    teamCarShapes(readableTeamFill(color).fill),
    TEAM_CAR_VIEW_BOX,
    width,
  );
}

/** The house car, in the brand yellow, for cards about a player's own score. */
export function houseCar(
  width: number,
  mood: HelmetMood = 'happy',
  style?: Style,
): ReactNode {
  return drawing(
    playerCarShapes(colors.accent, colors.text, mood),
    CAR_VIEW_BOX,
    width,
    style,
  );
}

/**
 * The brand mark: three bars descending like a timing tower, sheared -12deg to
 * echo the signature stripe. Mirrors `components/Wordmark.tsx` and
 * `public/favicon.svg`.
 */
export function brandMark(
  size: number,
  fill: string = colors.accent,
): ReactNode {
  return e(
    'svg',
    { width: size, height: size * (40 / 60), viewBox: '0 0 60 40' },
    e(
      'g',
      {
        fill,
        transform: 'translate(28 20) skewX(-12) translate(-28 -20)',
      },
      e('rect', { x: 7, y: 14, width: 12, height: 24 }),
      e('rect', { x: 24, y: 2, width: 12, height: 36 }),
      e('rect', { x: 41, y: 20, width: 12, height: 18 }),
    ),
  );
}

export function wordmark(size = 22): ReactNode {
  return row(
    { alignItems: 'center', gap: size * 0.55 },
    brandMark(size * 1.5),
    e(
      'div',
      { style: { fontSize: size, fontWeight: 900, letterSpacing: -0.3 } },
      'Grand Prix Picks',
    ),
  );
}

/* ────────── The night ────────── */

const KERB_HEIGHT = 22;
const KERB_STEP = 46;

/** Floodlights, a glow and a kerb along the bottom edge, as one picture. */
function nightGround(width: number, height: number): string {
  const kerbTop = height - KERB_HEIGHT;
  const blocks = Array.from(
    { length: Math.ceil(width / KERB_STEP) },
    (_, index) =>
      `<rect x="${index * KERB_STEP}" y="${kerbTop}" width="${KERB_STEP}" height="${KERB_HEIGHT}" fill="${index % 2 === 0 ? colors.kerbRed : colors.kerb}"/>`,
  ).join('');
  const beam = `<path d="M${width * 0.02} 0H${width * 0.12}L${width * 0.6} ${height}H${width * 0.16}L0 ${height * 0.5}V0Z" fill="url(#beam)"/>`;
  return svgDataUri(
    width,
    height,
    `0 0 ${width} ${height}`,
    `<defs><linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6ff8a" stop-opacity="0.15"/><stop offset="0.85" stop-color="#e6ff8a" stop-opacity="0"/></linearGradient><radialGradient id="glow" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stop-color="${colors.glow}" stop-opacity="0.45"/><stop offset="1" stop-color="${colors.glow}" stop-opacity="0"/></radialGradient></defs><rect width="${width}" height="${height}" fill="${colors.bg}"/><rect width="${width}" height="${height}" fill="url(#glow)"/>${beam}<g transform="translate(${width} 0) scale(-1 1)">${beam}</g>${blocks}<rect y="${kerbTop - 4}" width="${width}" height="4" fill="${colors.ink}"/>`,
  );
}

/** A whole card: the night, the kerb, and `children` in the space above it. */
export function night(
  { width, height }: { width: number; height: number },
  padding: string,
  ...children: ReactNode[]
): ReactNode {
  return col(
    {
      position: 'relative',
      width,
      height,
      backgroundColor: colors.bg,
      fontFamily: 'Rubik',
      fontWeight: 500,
      color: colors.text,
      overflow: 'hidden',
    },
    e('img', {
      src: nightGround(width, height),
      width,
      height,
      style: { position: 'absolute', left: 0, top: 0 },
    }),
    col({ height: height - KERB_HEIGHT - 4, padding }, ...children),
  );
}

/* ────────── Type and plates ────────── */

/** The yellow title, with the hard ink drop the site's `.night-title` has. */
export function title(text: string, size: number, style: Style = {}) {
  return e(
    'div',
    {
      style: {
        display: 'flex',
        fontSize: size,
        fontWeight: 900,
        lineHeight: 1.02,
        letterSpacing: size * -0.025,
        color: colors.accent,
        textShadow: `0 ${Math.max(2, Math.round(size * 0.055))}px 0 ${colors.ink}`,
        ...style,
      },
    },
    text,
  );
}

/** Heavy cream type: names, labels that carry the card. */
export function heavy(text: string, size: number, style: Style = {}) {
  return e(
    'div',
    {
      style: {
        display: 'flex',
        fontSize: size,
        fontWeight: 900,
        lineHeight: 1.1,
        letterSpacing: size * -0.012,
        ...style,
      },
    },
    text,
  );
}

export function muted(text: string, size: number, style: Style = {}) {
  return e(
    'div',
    {
      style: {
        display: 'flex',
        fontSize: size,
        fontWeight: 500,
        lineHeight: 1.3,
        color: colors.textMuted,
        ...style,
      },
    },
    text,
  );
}

/** A driver's code on their team's colour. */
export function plate(
  { code, color }: CardDriver,
  size: number,
  { width = size * 3.1, dim = false }: { width?: number; dim?: boolean } = {},
): ReactNode {
  const { fill, ink } = readableTeamFill(color);
  return row(
    {
      flexShrink: 0,
      alignItems: 'center',
      justifyContent: 'center',
      width,
      height: Math.round(size * 1.7),
      border: `3px solid ${colors.ink}`,
      borderRadius: Math.round(size * 0.42),
      backgroundColor: fill,
      color: ink,
      fontSize: size,
      fontWeight: 900,
      lineHeight: 1,
      letterSpacing: -0.2,
      ...(dim ? { opacity: 0.45 } : {}),
    },
    code,
  );
}

/** A short label on a yellow chip. */
export function tag(text: string, size = 20): ReactNode {
  return row(
    {
      alignSelf: 'flex-start',
      backgroundColor: colors.accent,
      border: `3px solid ${colors.ink}`,
      borderRadius: 12,
      padding: `${size * 0.35}px ${size * 0.75}px`,
      fontSize: size,
      fontWeight: 900,
      lineHeight: 1.1,
      color: colors.ink,
    },
    text,
  );
}

export function flag(src: string | undefined, width: number): ReactNode {
  return src
    ? e('img', {
        src,
        width,
        height: Math.round(width * (2 / 3)),
        style: {
          flexShrink: 0,
          border: `3px solid ${colors.ink}`,
          borderRadius: 8,
          objectFit: 'cover',
        },
      })
    : null;
}

/** The dark ink-outlined row every table on the cards is made of. */
export function gridRow(
  height: number,
  first: boolean,
  key: string,
  ...children: ReactNode[]
): ReactNode {
  return e(
    'div',
    {
      key,
      style: {
        display: 'flex',
        alignItems: 'center',
        height,
        paddingLeft: 14,
        paddingRight: 16,
        gap: 14,
        border: `3px solid ${colors.ink}`,
        borderRadius: 12,
        backgroundColor: first ? colors.surfaceElevated : colors.row,
      },
    },
    ...children,
  );
}

/** Rows split down two columns, the first half on the left. */
export function twoColumns(
  rows: ReactNode[],
  { gap = 4, between = 20 }: { gap?: number; between?: number } = {},
): ReactNode {
  const half = Math.ceil(rows.length / 2);
  return row(
    { gap: between },
    ...[rows.slice(0, half), rows.slice(half)].map((column, index) =>
      e(
        'div',
        {
          key: `col-${index}`,
          style: {
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            flexBasis: 0,
            gap,
          },
        },
        ...column,
      ),
    ),
  );
}

const STEPS = [1, 0.9, 0.81, 0.73, 0.66];

/**
 * Five drivers on five steps going down, as `Podium` draws them: a helmet on a
 * block in the team's colour.
 */
export function podium(
  drivers: readonly CardDriver[],
  { width, height, gap = 12 }: { width: number; height: number; gap?: number },
): ReactNode {
  const slot = (width - gap * (drivers.length - 1)) / drivers.length;
  const head = Math.round(slot * 0.86);
  const block = height - head * 0.92 + 10;
  return row(
    { alignItems: 'flex-end', width, height, gap },
    ...drivers.map((driver, index) => {
      const { fill, ink } = readableTeamFill(driver.color);
      const size = Math.round(slot * 0.3);
      return e(
        'div',
        {
          key: `${driver.code}-${index}`,
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: slot,
          },
        },
        helmet(driver, head, undefined, { marginBottom: -10 }),
        col(
          {
            alignItems: 'center',
            justifyContent: 'center',
            width: slot,
            height: Math.round(block * (STEPS[index] ?? 0.6)),
            border: `4px solid ${colors.ink}`,
            borderRadius: 18,
            backgroundColor: fill,
            color: ink,
            fontWeight: 900,
            lineHeight: 1,
          },
          e('div', { style: { fontSize: size * 0.9 } }, String(index + 1)),
          e(
            'div',
            { style: { marginTop: 6, fontSize: size, letterSpacing: -0.5 } },
            driver.code,
          ),
        ),
      );
    }),
  );
}
