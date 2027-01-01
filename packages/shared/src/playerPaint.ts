/**
 * The colours a player can give their helmet and their car.
 *
 * Stored as ids, so a colour can be retuned without touching anyone's account.
 */
import { PAINT_BLACK } from './gridArt';

export const PAINTS = [
  { id: 'yellow', label: 'Yellow', hex: '#d4ff3f' },
  { id: 'gold', label: 'Gold', hex: '#ffc53d' },
  { id: 'orange', label: 'Orange', hex: '#ff9a3d' },
  { id: 'red', label: 'Red', hex: '#e84545' },
  { id: 'pink', label: 'Pink', hex: '#ff8ac2' },
  { id: 'purple', label: 'Purple', hex: '#a05cff' },
  { id: 'blue', label: 'Blue', hex: '#4d8dff' },
  { id: 'teal', label: 'Teal', hex: '#19c7a0' },
  { id: 'green', label: 'Green', hex: '#3f9b57' },
  { id: 'brown', label: 'Brown', hex: '#a8714a' },
  { id: 'cream', label: 'Cream', hex: '#fff6dc' },
  { id: 'black', label: 'Black', hex: PAINT_BLACK },
] as const;

export type PaintId = (typeof PAINTS)[number]['id'];

export const PAINT_IDS = PAINTS.map((paint) => paint.id) as PaintId[];

const HEX_BY_ID = new Map<string, string>(
  PAINTS.map((paint) => [paint.id, paint.hex]),
);

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value = Math.imul(value ^ text.charCodeAt(index), 16777619);
  }
  return value >>> 0;
}

/**
 * The colours a player starts with, before choosing any: settled by their name
 * or id, so they look the same on every screen and every device. Helmet and
 * car always differ.
 */
export function defaultPaint(seed: string): { helmet: PaintId; car: PaintId } {
  const value = hash(seed);
  const car = value % PAINT_IDS.length;
  const step = 1 + (Math.floor(value / 97) % (PAINT_IDS.length - 1));
  return {
    car: PAINT_IDS[car]!,
    helmet: PAINT_IDS[(car + step) % PAINT_IDS.length]!,
  };
}

export type PlayerPaintSource = {
  helmetColor?: string | null;
  carColor?: string | null;
  /** What they wear on their helmet (`accessories.ts`). */
  accessory?: string | null;
};

/** A player's paint ids: their own choice, else the ones they started with. */
export function playerPaintIds(
  seed: string,
  chosen?: PlayerPaintSource | null,
): { helmet: PaintId; car: PaintId } {
  const start = defaultPaint(seed);
  function pick(id: string | null | undefined, fallback: PaintId): PaintId {
    return id && HEX_BY_ID.has(id) ? (id as PaintId) : fallback;
  }
  return {
    helmet: pick(chosen?.helmetColor, start.helmet),
    car: pick(chosen?.carColor, start.car),
  };
}

/** The same, as hex colours ready to draw. */
export function playerPaint(
  seed: string,
  chosen?: PlayerPaintSource | null,
): { helmet: string; car: string } {
  const ids = playerPaintIds(seed, chosen);
  return {
    helmet: HEX_BY_ID.get(ids.helmet)!,
    car: HEX_BY_ID.get(ids.car)!,
  };
}
