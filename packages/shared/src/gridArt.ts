/**
 * The Night grid drawings: helmets and cars, as plain data.
 *
 * Web and mobile both render these shapes (`components/night/SvgShapes` in
 * each app), so a helmet is drawn once and cannot drift between them. Property
 * names are the ones React and react-native-svg share.
 */
import { colors } from './tokens';

export type Shape = {
  tag: 'path' | 'circle' | 'rect' | 'text' | 'g';
  children?: Shape[];
  text?: string;
  d?: string;
  cx?: number;
  cy?: number;
  r?: number;
  x?: number;
  y?: number;
  rx?: number;
  width?: number;
  height?: number;
  transform?: string;
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeOpacity?: number;
  strokeWidth?: number;
  strokeLinecap?: 'round';
  strokeLinejoin?: 'round';
  /** The eyes, so a renderer can blink them. */
  role?: 'eyes';
};

/**
 * ok: looking at you. happy: a good pick. sad: lost a duel. out: no points.
 */
export type HelmetMood = 'ok' | 'happy' | 'sad' | 'out';

export type HelmetOptions = {
  fill: string;
  /** Number colour. */
  ink?: string;
  number?: number | string | null;
  /** A stripe over the top: players' helmets have one, drivers' do not. */
  stripe?: string;
  /** A cream chin. The second seat of a team, so team-mates differ. */
  chin?: boolean;
  mood?: HelmetMood;
};

const INK = colors.ink;
const CREAM = colors.text;
const VISOR = '#1d1b14';

export const HELMET_VIEW_BOX = '0 0 100 92';
export const CAR_VIEW_BOX = '0 0 150 72';
export const TEAM_CAR_VIEW_BOX = '0 0 150 60';

function eyes(mood: HelmetMood): Shape[] {
  if (mood === 'happy') {
    return [
      {
        tag: 'path',
        d: 'M27 55q10-15 20 0M53 55q10-15 20 0',
        fill: 'none',
        stroke: '#ffffff',
        strokeWidth: 6,
        strokeLinecap: 'round',
      },
    ];
  }
  if (mood === 'out') {
    return [
      {
        tag: 'path',
        d: 'M29 43l16 16M45 43 29 59M55 43l16 16M71 43 55 59',
        fill: 'none',
        stroke: '#ffffff',
        strokeWidth: 6,
        strokeLinecap: 'round',
      },
    ];
  }
  const pupils: Shape[] =
    mood === 'sad'
      ? [
          { tag: 'circle', cx: 37, cy: 57, r: 5, fill: INK },
          { tag: 'circle', cx: 63, cy: 57, r: 5, fill: INK },
          {
            tag: 'path',
            d: 'M24 45l20-8M76 45l-20-8',
            fill: 'none',
            stroke: VISOR,
            strokeWidth: 9,
          },
        ]
      : [
          { tag: 'circle', cx: 40, cy: 52, r: 5.5, fill: INK },
          { tag: 'circle', cx: 66, cy: 52, r: 5.5, fill: INK },
        ];
  return [
    { tag: 'circle', cx: 37, cy: 51, r: 11, fill: '#ffffff' },
    { tag: 'circle', cx: 63, cy: 51, r: 11, fill: '#ffffff' },
    ...pupils,
  ];
}

export function helmetShapes({
  fill,
  ink = INK,
  number,
  stripe,
  chin = false,
  mood = 'ok',
}: HelmetOptions): Shape[] {
  const shapes: Shape[] = [
    {
      tag: 'path',
      d: 'M8 54C6 22 26 4 50 4s44 18 42 50l-3 20q-2 13-16 13H27q-14 0-16-13Z',
      fill,
      stroke: INK,
      strokeWidth: 6,
      strokeLinejoin: 'round',
    },
  ];
  if (chin) {
    shapes.push({
      tag: 'path',
      d: 'M10 62h80l-2 13q-2 11-15 11H27q-13 0-15-11Z',
      fill: CREAM,
    });
  }
  if (stripe) {
    shapes.push({ tag: 'path', d: 'M43 7h14v24H43z', fill: stripe });
  }
  shapes.push(
    {
      tag: 'path',
      d: 'M17 36Q20 17 35 12',
      fill: 'none',
      stroke: '#ffffff',
      strokeOpacity: 0.5,
      strokeWidth: 5,
      strokeLinecap: 'round',
    },
    {
      tag: 'rect',
      x: 13,
      y: 35,
      width: 74,
      height: 33,
      rx: 15,
      fill: VISOR,
      stroke: INK,
      strokeWidth: 5,
    },
    { tag: 'g', role: 'eyes', children: eyes(mood) },
    {
      tag: 'path',
      d: 'M40 78h20',
      fill: 'none',
      stroke: INK,
      strokeOpacity: 0.55,
      strokeWidth: 5,
      strokeLinecap: 'round',
    },
  );
  if (number !== undefined && number !== null && number !== '') {
    shapes.push({ tag: 'text', x: 50, y: 30, fill: ink, text: String(number) });
  }
  return shapes;
}

function wheels(y: number): Shape[] {
  return [
    ...[34, 112].map((cx): Shape => ({
      tag: 'circle',
      cx,
      cy: y,
      r: 14,
      fill: '#211f17',
      stroke: INK,
      strokeWidth: 5,
    })),
    ...[34, 112].map((cx): Shape => ({
      tag: 'circle',
      cx,
      cy: y,
      r: 5,
      fill: CREAM,
    })),
  ];
}

function bodywork(fill: string): Shape[] {
  const line = {
    stroke: INK,
    strokeWidth: 5,
    strokeLinejoin: 'round',
  } as const;
  return [
    { tag: 'path', d: 'M4 6h24v10H16v22H8z', fill: CREAM, ...line },
    {
      tag: 'path',
      d: 'M10 28q28-14 52-12l12 8q32 0 66 18v6H12z',
      fill,
      ...line,
    },
    { tag: 'path', d: 'M122 46h25v7h-25z', fill: CREAM, ...line },
  ];
}

/** A player's car, with the player in it. */
export function playerCarShapes(
  car: string,
  helmet: string,
  mood: HelmetMood = 'ok',
): Shape[] {
  return [
    {
      tag: 'g',
      transform: 'translate(0 12)',
      children: [...bodywork(car), ...wheels(43)],
    },
    {
      tag: 'g',
      transform: 'translate(47 0) scale(0.4)',
      children: helmetShapes({
        fill: helmet,
        stripe: playerStripe(car, helmet),
        mood,
      }),
    },
  ];
}

/**
 * A team's car with nobody in it, for stories about a team. An empty seat, so
 * it never reads as one driver's news.
 */
export function teamCarShapes(fill: string): Shape[] {
  return [
    ...bodywork(fill),
    ...wheels(43),
    {
      tag: 'path',
      d: 'M56 19q16-15 36 9',
      fill: 'none',
      stroke: INK,
      strokeWidth: 7,
      strokeLinecap: 'round',
    },
  ];
}

/**
 * The stripe on a player's helmet takes the car's colour, so any two colours
 * look like a set. When both are the same it falls back to ink, or to cream on
 * a black helmet.
 */
export function playerStripe(car: string, helmet: string): string {
  if (car !== helmet) {
    return car;
  }
  return helmet === PAINT_BLACK ? CREAM : INK;
}

export const PAINT_BLACK = '#3a3730';
