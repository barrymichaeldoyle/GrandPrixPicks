/**
 * Design tokens: the single source of truth for the Grand Prix Picks palette,
 * type scale and spacing. Dark theme only.
 *
 * The look is "Night grid" (docs/night-grid.md): a floodlit night, bright
 * yellow, thick ink outlines, helmets and cars, very few words. No blue in the
 * interface; blue only appears as team colours and player car colours.
 *
 * The web app is the reference implementation: these values are what
 * apps/web renders, and this file is the only place they are authored.
 * Mobile consumes the same values via `@grandprixpicks/shared/tokens`.
 *
 * Web never redefines a token locally. Editing a value here changes both
 * apps. Run `pnpm generate-tokens` to regenerate apps/web/src/tokens.generated.css
 * (done automatically before web dev/build).
 */
export const colors = {
  /*
   * Base: a floodlit night. Warm, never blue and never pure black.
   *
   *   page      #1b1911   the night sky behind everything
   *   surface   #252216   quiet panels
   *   elevated  #35311f   raised panels, dark buttons
   *   hover     #403c2a   hovering something raised, the road surface
   *   ink       #0d0c08   every outline: 3 to 4px round anything you can press
   */
  page: '#1b1911',
  surface: '#252216',
  surfaceElevated: '#35311f',
  surfaceMuted: '#2e2a1b',
  surfaceHover: '#403c2a',
  surfaceSunken: '#12100a',

  // Panels, rows and outlines.
  panel: '#35311f',
  panelDeep: '#252216',
  glow: '#5a5433',
  ink: '#0d0c08',
  row: '#2e2a1b',
  rowHover: '#403c2a',
  edge: '#6d6749',
  textSoft: '#d8cfae',

  // Outlines are ink. `borderStrong` is the one that must be seen on its own,
  // such as an empty input (3:1 on the page).
  border: '#0d0c08',
  borderStrong: '#8a8260',

  // Text. Muted copy clears 7:1 on both page and surface backgrounds so
  // long-form public content remains comfortable rather than merely passing.
  text: '#fff6dc',
  textMuted: '#bdb596',
  textDisabled: '#857d61',
  textOnAccent: '#0d0c08',

  // Accent (chartreuse) — CTAs, active states, the current user, the stripe.
  // Never body text, never a large fill except a primary button.
  accent: '#d4ff3f',
  accentHover: '#e2ff6e',
  accentPress: '#b8e035',
  // Kept under the old names so existing `bg-accent-muted` utilities land on
  // the quiet tint rather than breaking.
  accentMuted: '#39421a',

  // Primary action. In this system the CTA *is* the accent — there is no
  // separate red button colour, and nothing is raised, so there is no
  // pressed bottom edge either.
  buttonAccent: '#d4ff3f',
  buttonAccentHover: '#e2ff6e',
  buttonAccentShadow: '#8fb01c',

  // Prediction result semantics, F1 sector-colour inspired.
  //
  // Named for the scoring bands in lib/scoring.ts, richest to quietest. The
  // previous names (perfect / beat / close) described a game that does not
  // exist: nothing in the engine "beats" a prediction, and "close" read as
  // off-by-one when it actually means in-the-top-five-but-off-by-two-or-more.
  //
  // These four hues mean scoring bands. Reuse them elsewhere only where the
  // sector-colour reading genuinely holds; they are not a general status set.
  //
  // A miss is RED. It was grey (#71717a) on the theory that a zero should stay
  // quiet, but quiet is the wrong job here: grey read as "no data" rather than
  // "you got this wrong", and at 3.3:1 on `surfaceElevated` it was under AA as
  // text anyway. Red is free to mean this because errors in this system are
  // amber, so nothing else claims it. `deltaDown` (#f87171) is a softer,
  // oranger coral for a dropped leaderboard position and stays distinct.
  // Lifted from #d000ff, which was the one colour in this family that did
  // not clear 4.5:1: it managed 4.68 on `page` but fell to 4.46 on
  // `surface` and 4.25 on `surfaceElevated`, so the scoring legend on
  // /how-to-play failed AA as small text. This clears all three at 5.0+.
  resultExact: '#e36bff', // exact position, driver finished <= P5, 5 pts
  resultNear: '#2df069', // off by exactly one, incl. P5 -> P6, 3 pts (also H2H correct, 1 pt)
  resultTop5: '#ffe600', // in the actual top five but off by 2+, 1 pt
  resultMiss: '#ff5a5f', // no points — clears 4.5:1 on page, surface and elevated

  // Position delta, for batch leaderboard updates. Movement is *labelled*
  // (▲2 / ▼1 / –), never animated.
  deltaUp: '#4ade80',
  deltaDown: '#f87171',
  deltaFlat: '#857d61',

  // Brand — retained names, retuned to the new palette. `racingRed` is now
  // only the delta-down coral; nothing uses it as atmosphere any more. It is
  // deliberately softer than `resultMiss`, which is the system's one loud red.
  racingRed: '#f87171',
  racingRedMuted: '#3a1f22',
  racingAmber: '#facc15',

  // Sprint weekends — the one domain concept with its own colour. Reuses the
  // violet result semantic so the palette stays at one accent plus four
  // meanings rather than growing a sixth hue.
  sprint: '#c084fc',
  sprintBorder: '#c084fc',
  sprintText: '#d8b4fe',

  // Podium — leaderboard ranks 1/2/3 and the OG share cards. Flat data
  // colours in the manner of team colours: no gradient, no bevel, no metal.
  podiumGold: '#e0b64a',
  podiumSilver: '#a1a1aa',
  podiumBronze: '#b07a44',

  // Start lights: the red of an F1 start gantry, for the off-season hero's
  // milestone lights (`OffSeasonHero`). Not a status colour: a lit light means
  // a date on the way to round 1 has passed.
  startLight: '#ff2d38',

  // Crash density — the sequential ramp on the Baku crash map, and the only
  // ramp in the system. Like team colours it is DATA rather than theme: it
  // encodes "how many cars this corner has collected", so it is ordered by
  // magnitude and not by meaning, and it is scoped to that one map.
  //
  // One hue, five steps, lightness climbing monotonically. A sequential scale
  // is never a rainbow: two hues would imply two kinds of thing where there is
  // only more and less of one. The anchor is flipped for a dark ground, so the
  // brightest step is the *most* incidents rather than the fewest.
  //
  // Every step clears 3:1 on `surface` (3.59 at the low end, 10.97 at the
  // high), so a marker is legible on its own rather than relying on the size
  // channel beside it. Orange rather than the obvious red because `resultMiss`
  // owns the system's one loud red and means "you got this wrong", and amber
  // means an error; neither should read as a quantity.
  crashHeat1: '#a85f28',
  crashHeat2: '#c9762c',
  crashHeat3: '#e08f3c',
  crashHeat4: '#f2a856',
  crashHeat5: '#ffc278',

  // Timing sectors on a lap map. DATA, like team colours: they are the colours
  // F1's own circuit graphics use for sectors 1, 2 and 3, matched to the Monza
  // and Madrid maps, so they stay the same on every lap the site draws.
  trackSector1: '#e30161',
  trackSector2: '#f1d225',
  trackSector3: '#2f6fb4',

  // Semantic. Errors are amber and instructive, not red and alarming.
  error: '#facc15',
  errorMuted: '#4a4016',
  success: '#4ade80',
  successMuted: '#1f3d22',
  warning: '#facc15',
  warningMuted: '#4a4016',
} as const;

/**
 * The reading theme, for long text only (race guides, guides, rules, policies).
 * The game is always dark. These pages follow the device, so nobody reading at
 * night gets a bright page.
 */
export const readingColors = {
  dark: {
    bg: '#25221a',
    text: '#ebe2c9',
    head: '#fff6dc',
    soft: '#b3ab8e',
    line: '#d4ff3f',
    rule: '#454030',
    kerb: '#cfc6a9',
    kerbRed: '#d63f3f',
  },
  light: {
    bg: '#fff6dc',
    text: '#0d0c08',
    head: '#0d0c08',
    soft: '#5d563f',
    line: '#8fb01c',
    rule: '#ddd2ae',
    kerb: '#fff6dc',
    kerbRed: '#ff4a4a',
  },
} as const;

/**
 * Team colours are DATA, not theme — they change every season, which is why
 * they sit apart from the palette above rather than inside it.
 *
 * They appear in exactly two forms: a 3px full-height bar on the left edge of
 * a driver row or chip (`.gpp-team-bar`), and a 5px dot before a team name
 * (`.gpp-team-dot`). Never a background, never text colour, never a card
 * border. Eleven teams in one list stays calm only because the colour is
 * confined to 3px.
 *
 * This lived in two hand-maintained copies (`apps/web/src/lib/teamColors.ts`
 * and `apps/mobile/src/lib/teamColors.ts`) that happened to still agree. Both
 * now re-export from here, so the 2027 grid is one edit.
 */
export const teams = {
  Mercedes: '#00d7b6',
  McLaren: '#f47600',
  Ferrari: '#ed1131',
  'Red Bull Racing': '#4781d7',
  Williams: '#1868db',
  Alpine: '#00a1e8',
  Audi: '#f50537',
  'Racing Bulls': '#6c98ff',
  Haas: '#9c9fa2',
  'Aston Martin': '#229971',
  Cadillac: '#909090',
} as const;

/**
 * Shown for a driver whose team is unknown or not on the current grid.
 *
 * Deliberately darker than every real livery: Haas `#9c9fa2` and Cadillac
 * `#909090` are both silver, so a mid grey here reads as a team rather than as
 * missing data.
 */
export const fallbackTeamColor = '#3f4147';

/**
 * Corner radii in px. Everything is round and chunky: chips 10, buttons and
 * rows 16, big panels 22.
 */
export const radii = {
  sm: 10, // chips, code plates, inputs
  md: 12,
  lg: 16, // buttons, rows
  xl: 18,
  '2xl': 22, // panels, lists
  pill: 999,
} as const;

/** Ink outline widths in px. */
export const outline = {
  thin: 3, // chips, plates, dots
  base: 4, // buttons, rows, panels
} as const;

/**
 * The base unit every numeric spacing utility multiplies: `p-4` is
 * `spacing * 4`, `gap-3` is `spacing * 3`, and so on across ~2,400 usages.
 *
 * This is the app's density dial. Changing it retunes every margin, padding and
 * gap at once without touching a component. It is here rather than left to the
 * framework default precisely so a redesign has that lever.
 */
export const spacingBase = 4; // px

/**
 * Deliberate two-speed density. Page chrome is generous while data is
 * compact — that contrast *is* the timing-sheet feel, and it is the one
 * thing to preserve when tuning anything else here.
 */
export const density = {
  rowHeightCompact: 36, // timing sheet rows
  rowHeight: 44, // touch target minimum
  controlHeight: 36,
  controlHeightLg: 44,
} as const;

/**
 * Page frame. Full-bleed nav, 1280px content, 16px gutters. The header and the
 * page containers share this frame so the nav tabs line up with the columns
 * underneath them — don't widen one without the other.
 */
export const layout = {
  pageMax: 1280,
  pageGutter: 16,
  navHeight: 64,
  mobileNavHeight: 60,
} as const;

/**
 * Type scale, in px.
 *
 * Weights run one step lighter than usual because light type on dark reads
 * bolder: display and h1 at 300, h2 at 400, h3 and labels at 500, primary
 * buttons at 600. See `weights` below.
 *
 * Names match the Tailwind scale, so `text-sm` in a component and `sm` here
 * are the same thing and the ~850 existing usages need no edit.
 * `lineHeight: null` means 1.
 */
export const typeScale = {
  xs: { size: 12, lineHeight: 17 }, // micro / eyebrow — always uppercase + tracked
  sm: { size: 14, lineHeight: 21 }, // metadata, controls and dense data
  base: { size: 16, lineHeight: 24 }, // minimum default reading size
  lg: { size: 18, lineHeight: 28 }, // marketing and introductory copy
  xl: { size: 22, lineHeight: 29 },
  '2xl': { size: 28, lineHeight: 35 },
  '3xl': { size: 32, lineHeight: 40 },
  '4xl': { size: 40, lineHeight: 45 },
  '5xl': { size: 48, lineHeight: 53 }, // page hero, race name
  '6xl': { size: 60, lineHeight: 64 },
} as const;

/**
 * Monospace data scale. Everything a person *compares* is mono with
 * tabular-nums: lap times, points, positions, deltas, race numbers.
 * Numbers are always numerals, never spelled out.
 */
export const dataScale = {
  xs: 12, // race numbers, deltas
  sm: 14, // lap times, row points
  md: 18, // points totals
  lg: 26, // slot position numbers
  xl: 40, // countdown digits
} as const;

/** Headings are heavy, reading text is regular. */
export const weights = {
  regular: 400, // body
  medium: 500, // sources, dates
  strong: 700, // labels and controls
  heavy: 900, // titles, codes, numbers
} as const;

/** Letter spacing. Display goes negative; micro labels go wide. */
export const tracking = {
  display: '-0.03em',
  tight: '-0.02em',
  normal: '0',
  label: '0.01em', // sentence-case micro labels (were tracked capitals until 2026-11-17)
  data: '-0.02em',
} as const;

export const lineHeights = {
  tight: 1.05,
  snug: 1.25,
  body: 1.5,
} as const;

/**
 * One typeface, Rubik, for everything. Self-hosted from apps/web/public/fonts
 * on web and `@expo-google-fonts/rubik` on mobile. `data` is the same face:
 * figures are set tabular, never in a second font.
 */
export const fonts = {
  ui: "'Rubik', ui-rounded, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  data: "'Rubik', ui-rounded, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
} as const;

/**
 * Motion. Things you press squash, things you pick hop, results jump or shake.
 * `easeSpring` overshoots. All of it stops under reduced motion.
 */
export const motion = {
  easeOut: 'cubic-bezier(0.16, 1, 0.3, 1)',
  easeSpring: 'cubic-bezier(0.34, 1.6, 0.5, 1)',
  durFast: '150ms',
  dur: '200ms',
  durSlow: '350ms',
  staggerStep: '40ms',
} as const;

/**
 * The signature motif: a 3px vertical bar in the accent, skewed -12deg,
 * pinned to the left edge of the thing that matters — the active card, the
 * selected slot, the current user's row, the active nav item.
 *
 * One stripe per container. Never two, never on all sides, never as a
 * flourish in empty space.
 */
export const motif = {
  stripeWidth: 3,
  /**
   * How far the bottom of the stripe sits left of its top, in px. A fixed
   * offset rather than an angle: see the note on `.gpp-stripe` in styles.css
   * for why a proportional skew cannot work on a container of arbitrary height.
   */
  stripeLean: 5,
  /** Team colour appears only as this bar, or as a 5px dot. Never a fill. */
  teamBarWidth: 3,
  teamDotSize: 5,
  /**
   * Every country flag renders in this ratio, cropped to fill, regardless of
   * the asset's own proportions.
   *
   * Real flags vary enormously — in this set Belgium is 1.15:1 and Qatar is
   * 4.17:1, so at a shared height Qatar rendered 3.6x wider than Belgium.
   * Anywhere a flag sat beside text, that difference pushed the layout around
   * by round. A fixed ratio is the only way a flag can be a predictable box.
   *
   * 4:3 because the fixed size ramp was already built on it (16x12, 24x18,
   * 40x30...), so adopting it changed nothing that was already consistent.
   */
  flagAspect: '4 / 3',
} as const;

/**
 * The named shadow scale compiles to `none`.
 *
 * Roughly 40 legacy `shadow-*` utilities are still in the markup from before
 * the flat redesign. Mapping the scale to `none` keeps them inert; giving it
 * real values would switch all of them back on at once. A new design that
 * wants a shadow or glow should define its own value (an arbitrary
 * `shadow-[...]` or a new token) rather than revive this scale.
 */
export const elevation = {
  sm: 'none',
  md: 'none',
  lg: 'none',
  xl: 'none',
  '2xl': 'none',
} as const;

/**
 * Transactional email palette — the one light surface in the system.
 *
 * Email is the exception to "dark theme only", and deliberately so: Gmail and
 * Outlook both mangle dark backgrounds (Outlook desktop drops them outright,
 * Gmail's dark mode force-inverts what it does keep), so a dark shell renders
 * as a different email for a large share of readers. A light shell renders the
 * same everywhere. It is authored here rather than inline in the templates
 * because `apps/web/src/lib/og/styles.ts` proved what happens otherwise: a
 * hand-copied palette drifted until eight of its nine colours no longer matched
 * the product.
 *
 * The neutrals are the dark ramp inverted, keeping its slight warmth so the
 * mail reads as the same brand rather than a generic slate template.
 *
 * **Accent is a background only, never ink.** Chartreuse on white is about
 * 1.4:1. It works as a button fill under near-black text, which is exactly how
 * the app uses it; a chartreuse link would be unreadable, so links are ink plus
 * an underline.
 */
export const emailColors = {
  page: '#f4f4f2',
  surface: '#ffffff',
  surfaceMuted: '#fafaf9',
  border: '#e3e3e0',
  borderStrong: '#c9c9c5',
  text: colors.textOnAccent,
  textMuted: '#62636a',
  accent: colors.accent,
  accentHover: colors.accentHover,
  textOnAccent: colors.textOnAccent,
  /**
   * Sprint weekends, the one domain concept with its own colour. Darker than
   * the app's `sprint` violet because that value is tuned for a near-black
   * background and drops to ~2:1 on white.
   */
  sprint: '#6d28d9',
} as const;

export type Colors = typeof colors;
export type EmailColors = typeof emailColors;
export type Teams = typeof teams;
export type Radii = typeof radii;
export type TypeScale = typeof typeScale;
export type DataScale = typeof dataScale;
export type ReadingColors = typeof readingColors;
export type Outline = typeof outline;
export type Elevation = typeof elevation;
export type Density = typeof density;
export type Layout = typeof layout;
export type Weights = typeof weights;
export type Tracking = typeof tracking;
export type Fonts = typeof fonts;
export type Motion = typeof motion;
export type Motif = typeof motif;
