import type { FontStyle, FontWeight } from 'satori';

interface SatoriFont {
  name: string;
  data: ArrayBuffer;
  weight: FontWeight;
  style: FontStyle;
}

let fontsCache: SatoriFont[] | null = null;

// Older Firefox UA triggers Google Fonts to serve a single non-subset woff file.
// Satori's opentype.js only supports woff/ttf — NOT woff2.
const WOFF_USER_AGENT =
  'Mozilla/5.0 (Windows NT 6.1; WOW64; rv:27.0) Gecko/20100101 Firefox/27.0';

async function resolveFontUrlForFamily(
  family: string,
  weight: number,
): Promise<string> {
  const encodedFamily = encodeURIComponent(family);
  const cssUrl = `https://fonts.googleapis.com/css2?family=${encodedFamily}:wght@${weight}`;
  const res = await fetch(cssUrl, {
    headers: { 'User-Agent': WOFF_USER_AGENT },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch font CSS: ${res.statusText}`);
  }
  const css = await res.text();

  const urlMatch = css.match(/url\(([^)]+)\)/);
  if (!urlMatch?.[1]) {
    throw new Error('Could not extract font URL from CSS');
  }

  return urlMatch[1];
}

/** Rubik, the site's one typeface: text, names, and heavy titles. */
const WEIGHTS = [500, 900] as const;

export async function loadFonts(): Promise<SatoriFont[]> {
  fontsCache ??= await Promise.all(
    WEIGHTS.map(async (weight): Promise<SatoriFont> => {
      const url = await resolveFontUrlForFamily('Rubik', weight);
      const data = await fetch(url).then((r) => r.arrayBuffer());
      return { name: 'Rubik', data, weight, style: 'normal' };
    }),
  );
  return fontsCache;
}
