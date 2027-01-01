import { readFileSync } from 'node:fs';

import type { Shape } from '@grandprixpicks/shared/gridArt';
import {
  CAR_VIEW_BOX,
  HELMET_VIEW_BOX,
  helmetShapes,
  playerCarShapes,
} from '@grandprixpicks/shared/gridArt';
import { chromium } from '@playwright/test';

/**
 * Draws the App Store product page header and search results picture into
 * `apps/mobile/store-screenshots/app-store/`. Both are laid out at half size
 * and captured at 2x. Apple crops around a central safe area, in these units:
 * header x 548-1371, y 246-577; search x 418-1502, y 382-897. Apple allows no
 * transparency, prices, web addresses or other brands' names in either.
 *
 *   pnpm --filter @grandprixpicks/web render-app-store-art [folder]
 */
const OUT = process.argv[2] ?? '../mobile/store-screenshots/app-store';
const INK = '#0f0d0a';
const LIME = '#d4ff3f';
const font = readFileSync('public/fonts/rubik-latin-var.woff2').toString(
  'base64',
);

function markup(shapes: Shape[]): string {
  return shapes
    .map(({ tag, children, text, role: _role, ...attributes }) => {
      const attrs = Object.entries(attributes)
        .filter(([, value]) => value !== undefined)
        .map(([name, value]) => {
          const svgName = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
          return ` ${svgName}="${value}"`;
        })
        .join('');
      const inside = children ? markup(children) : (text ?? '');
      return `<${tag}${attrs}>${inside}</${tag}>`;
    })
    .join('');
}

function svg(viewBox: string, shapes: Shape[], style: string): string {
  return `<svg viewBox="${viewBox}" style="position:absolute;overflow:visible;${style}">${markup(shapes)}</svg>`;
}

/** Rows of helmets in the dark. `bottom` is where they meet the barrier. */
function crowd(width: number, bottom: number): string {
  let out = '';
  for (let rowIndex = 0; rowIndex < 3; rowIndex++) {
    const size = 96;
    const top = bottom - 74 - (2 - rowIndex) * 52;
    const shade = ['#211e17', '#26231b', '#2c2920'][rowIndex];
    for (let x = rowIndex % 2 ? -52 : 0; x < width; x += 104) {
      out += `<div style="position:absolute;left:${x}px;top:${top}px;width:${size}px;height:150px;border:5px solid ${INK};border-radius:48px 48px 0 0;box-sizing:border-box;background:${shade}"><i style="position:absolute;left:12px;right:12px;top:34px;height:24px;border-radius:12px;background:#15130f"></i></div>`;
    }
  }
  return out;
}

function beams(): string {
  return ['0 0,26% 0,76% 100%,22% 100%', '74% 0,100% 0,78% 100%,24% 100%']
    .map(
      (shape) =>
        `<div style="position:absolute;inset:0;clip-path:polygon(${shape});background:linear-gradient(rgb(212 255 63/.34),rgb(212 255 63/.05))"></div>`,
    )
    .join('');
}

function kerb(top: number, height: number): string {
  return `<div style="position:absolute;left:0;right:0;top:${top}px;height:${height}px;box-sizing:border-box;border-block:7px solid ${INK};background:repeating-linear-gradient(90deg,#d94040 0 96px,#fff5dd 0 192px)"></div>`;
}

type Racer = {
  left: number;
  /** Where the tyres touch. */
  ground: number;
  width: number;
  shapes: Shape[];
};

function racer({ left, ground, width, shapes }: Racer): string {
  const height = width * 0.48;
  return `<div style="position:absolute;left:${left + width * 0.04}px;top:${ground - width * 0.02}px;width:${width * 0.91}px;height:${width * 0.038}px;border-radius:50%;background:rgb(0 0 0/.35)"></div>${svg(CAR_VIEW_BOX, shapes, `left:${left}px;top:${ground - height}px;width:${width}px;height:${height}px`)}`;
}

/** The app icon's plain yellow helmet, winning in a red car. */
function leader(): Shape[] {
  const [car, driver] = playerCarShapes('#e84545', LIME, 'happy');
  return [
    car,
    { ...driver, children: helmetShapes({ fill: LIME, mood: 'happy' }) },
  ];
}

/** Two rows of chequers across the track, leaning with the view. */
function finishLine(left: number, top: number, height: number): string {
  return `<div style="position:absolute;left:${left}px;top:${top}px;width:104px;height:${height}px;transform:skewX(-14deg);background:repeating-conic-gradient(#fff5dd 0 25%,${INK} 0 50%) 0 0/104px 76px"></div>`;
}

function header(): string {
  const ground = 577;
  return `${beams()}${crowd(1920, 400)}
    <div style="position:absolute;left:0;right:0;top:370px;bottom:0;background:#3b372b;border-top:7px solid ${INK}"></div>
    ${finishLine(1560, 377, ground + 96 - 377)}
    ${kerb(ground + 96, 46)}
    <div style="position:absolute;left:0;right:0;top:${ground + 142}px;bottom:0;background:#1c1913"></div>
    ${racer({ left: 225, ground: 462, width: 430, shapes: playerCarShapes('#ff9d3c', '#1cc8a5', 'sad') })}
    ${racer({ left: -170, ground: 610, width: 690, shapes: playerCarShapes('#a05aff', '#4d8dff', 'sad') })}
    ${racer({ left: 625, ground, width: 690, shapes: leader() })}`;
}

/** Looking up and left, at whoever is first. */
function envious(fill: string): Shape[] {
  return helmetShapes({ fill }).map((shape) =>
    shape.role === 'eyes'
      ? {
          ...shape,
          children: shape.children?.map((eye) =>
            eye.r === 5.5
              ? { ...eye, cx: (eye.cx ?? 0) - 8, cy: (eye.cy ?? 0) - 4 }
              : eye,
          ),
        }
      : shape,
  );
}

function search(): string {
  const ground = 1040;
  const slots = [LIME, '#ff5a5f', '#ff9d2e', '#2df069', '#e36bff'];
  return `${beams()}${crowd(1920, ground + 10)}
    <h1 style="position:absolute;left:0;right:0;top:376px;margin:0;text-align:center;font:900 104px/1 Rubik;letter-spacing:-.035em;word-spacing:.07em;color:${LIME};text-shadow:0 8px 0 ${INK}">Call the top five.<br>Beat your friends.</h1>
    ${slots
      .map((color, index) => {
        const left = 418 + index * 219;
        const top = 764 + index * 15;
        const shapes =
          index === 0
            ? helmetShapes({ fill: color, mood: 'happy' })
            : envious(color);
        return `<div style="position:absolute;left:${left}px;top:${top}px;width:208px;height:${ground - top + 4}px;box-sizing:border-box;border:9px solid ${INK};border-radius:30px 30px 0 0;background:${color};text-align:center;font:900 92px/124px Rubik;color:${INK}">${index + 1}</div>
        ${svg(HELMET_VIEW_BOX, shapes, `left:${left + 10}px;top:${top - 160}px;width:188px;height:173px`)}`;
      })
      .join('')}
    ${kerb(ground, 52)}
    <div style="position:absolute;left:0;right:0;top:${ground + 52}px;bottom:0;background:#3b372b"></div>`;
}

const ART = [
  { name: 'header', height: 823, body: header() },
  { name: 'search-results', height: 1280, body: search() },
];

const browser = await chromium.launch();
for (const { name, height, body } of ART) {
  const page = await browser.newPage({
    viewport: { width: 1920, height },
    deviceScaleFactor: 2,
  });
  await page.setContent(`<style>
    @font-face { font-family: Rubik; src: url(data:font/woff2;base64,${font}); font-weight: 300 900 }
    body { margin: 0; height: ${height}px; position: relative; overflow: hidden;
      background: radial-gradient(circle at 50% 35%, #3d382a, #1c1913 75%) }
  </style>${body}`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: `${OUT}/${name}.png` });
  await page.close();
}
await browser.close();
