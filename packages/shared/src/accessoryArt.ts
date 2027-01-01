/**
 * The accessory drawings, in the helmet's own coordinates (`gridArt.ts`). Hats
 * go above y 0; `headroom` says how far, and the helmet shrinks to fit them in
 * the same box.
 */
import type { AccessoryId } from './accessories';
import type { Shape } from './gridArt';
import { colors } from './tokens';

const INK = colors.ink;
const CREAM = colors.text;

export type AccessoryArt = { headroom: number; shapes: Shape[] };

const outline = {
  stroke: INK,
  strokeWidth: 5,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
} as const;

function crown(fill: string, jewel: string): AccessoryArt {
  return {
    headroom: 22,
    shapes: [
      {
        tag: 'path',
        d: 'M21 23 15-10 35 3 50-18 65 3 85-10 79 23Q50 13 21 23Z',
        fill,
        ...outline,
        strokeWidth: 6,
      },
      {
        tag: 'path',
        d: 'M27 12Q50 5 73 12',
        fill: 'none',
        stroke: '#ffffff',
        strokeOpacity: 0.55,
        strokeWidth: 4,
        strokeLinecap: 'round',
      },
      { tag: 'circle', cx: 50, cy: 0, r: 5, fill: jewel },
    ],
  };
}

/** Leaves up one side of the helmet, mirrored for the other. */
const LEAVES = [
  [7, 40, -10],
  [13, 21, 16],
  [26, 6, 42],
  [41, -3, 66],
] as const;

function leaf(x: number, y: number, turn: number): Shape {
  return {
    tag: 'path',
    transform: `translate(${x} ${y}) rotate(${turn})`,
    d: 'M0 11Q-17 0 0-13 17 0 0 11Z',
    fill: '#6fd07f',
    ...outline,
    strokeWidth: 4,
  };
}

const HALO_RING = 'M22-6a28 9 0 1 0 56 0a28 9 0 1 0-56 0Z';

/** "2026" in strokes: resvg and the small sizes have no font to draw with. */
const PLATE_DIGITS =
  'M30 74h6v4h-6v5h6M41 74h6v9h-6ZM52 74h6v4h-6v5h6M69 74h-6v9h6v-5h-6';

export const ACCESSORY_ART: Record<AccessoryId, AccessoryArt> = {
  crown_gold_2026: crown('#ffc53d', '#e84545'),
  crown_silver_2026: crown('#cfd3d6', '#a05cff'),
  crown_bronze_2026: crown('#d0804a', '#19c7a0'),
  plate_2026: {
    headroom: 0,
    shapes: [
      {
        tag: 'rect',
        x: 23,
        y: 69,
        width: 53,
        height: 19,
        rx: 5,
        fill: CREAM,
        ...outline,
        strokeWidth: 4,
      },
      {
        tag: 'path',
        d: PLATE_DIGITS,
        fill: 'none',
        stroke: INK,
        strokeWidth: 2.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  party_hat: {
    headroom: 34,
    shapes: [
      {
        tag: 'path',
        d: 'M50-22 73 15Q50 23 27 15Z',
        fill: '#ff8ac2',
        ...outline,
        strokeWidth: 6,
      },
      {
        tag: 'path',
        d: 'M43-6 59-1M37 5 66 12',
        fill: 'none',
        stroke: CREAM,
        strokeWidth: 5,
        strokeLinecap: 'round',
      },
      {
        tag: 'circle',
        cx: 50,
        cy: -23,
        r: 7.5,
        fill: '#ffc53d',
        ...outline,
      },
    ],
  },
  propeller_cap: {
    headroom: 28,
    shapes: [
      {
        tag: 'path',
        d: 'M16 26Q18-5 50-5t34 31Q50 15 16 26Z',
        fill: '#e84545',
        ...outline,
        strokeWidth: 6,
      },
      {
        tag: 'path',
        d: 'M38 18Q37 4 50-3 63 4 62 18 50 16 38 18Z',
        fill: '#ffc53d',
      },
      { tag: 'path', d: 'M50-5v-9', fill: 'none', ...outline },
      {
        tag: 'path',
        d: 'M50-15Q33-31 17-18 31-2 50-15Z',
        fill: '#6fd07f',
        ...outline,
        strokeWidth: 4,
      },
      {
        tag: 'path',
        d: 'M50-15Q67-31 83-18 69-2 50-15Z',
        fill: '#6fd07f',
        ...outline,
        strokeWidth: 4,
      },
      { tag: 'circle', cx: 50, cy: -15, r: 4.5, fill: INK },
    ],
  },
  halo: {
    headroom: 22,
    shapes: [
      {
        tag: 'path',
        d: HALO_RING,
        fill: 'none',
        stroke: INK,
        strokeWidth: 13,
      },
      {
        tag: 'path',
        d: HALO_RING,
        fill: 'none',
        stroke: '#ffd95c',
        strokeWidth: 6,
      },
    ],
  },
  laurel: {
    headroom: 17,
    shapes: LEAVES.flatMap(([x, y, turn]) => [
      leaf(x, y, turn),
      leaf(100 - x, y, -turn),
    ]),
  },
};
