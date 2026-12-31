import type { ReactNode } from 'react';

import { readableTeamFill } from '../teamColors';
import {
  col,
  e,
  heavy,
  helmet,
  muted,
  night,
  plate,
  row,
  title,
  wordmark,
} from './kit';
import { colors } from './styles';

/**
 * Branded cards for posting *as* Grand Prix Picks, as opposed to the OG cards
 * that sit under a link.
 *
 * The distinction is not cosmetic. An OG card is 1200x630 because that is the
 * shape a scraper crops to, and it is only ever seen small, under a headline
 * the platform supplies. A social post is the content: it is the thing being
 * scrolled past, it has no headline attached, and Instagram crops anything
 * taller than 4:5.
 *
 * The composition: wordmark and section name along the top, the driver, a
 * heavy yellow headline, the content block filling the middle, and a call to
 * action above the kerb. The Monza roundup slides differ because they compose
 * over hand-made collage art; without art, that layout leaves the bottom
 * two-thirds of a portrait frame empty.
 */

export type SocialCardSize = 'instagram' | 'x';

/**
 * The house sizes, matching every campaign in `artifacts/social/`: 1080x1350
 * for Instagram and 1600x900 for X.
 *
 * `footerAlign` exists because of a lesson recorded in the Dutch GP campaign:
 * X draws its own ALT badge over the lower-left corner of an image, so a
 * footer parked there gets covered. On X the call to action is right-aligned;
 * on Instagram, which has no such overlay, it stays left with everything else.
 *
 * The facts stack in portrait and run in a row on the wide card. That is what
 * fills the middle of a 4:5 frame — three columns across 1080px leaves the
 * bottom half of the card empty, which is exactly how this looked before.
 */
const SIZES = {
  instagram: {
    width: 1080,
    height: 1350,
    pad: 64,
    helmet: 150,
    headline: 92,
    standfirst: 30,
    factLabel: 19,
    factValue: 46,
    factsColumn: true,
    factsGap: 34,
    // Constrains where the headline breaks rather than how wide it may be.
    // Left to the full frame, the X card orphaned "2030" on its own line.
    headlineWidth: 950,
    standfirstWidth: 880,
    footerAlign: 'flex-start' as const,
  },
  x: {
    width: 1600,
    height: 900,
    pad: 72,
    helmet: 104,
    headline: 92,
    standfirst: 33,
    factLabel: 19,
    factValue: 40,
    factsColumn: false,
    factsGap: 72,
    headlineWidth: 1260,
    standfirstWidth: 1100,
    footerAlign: 'flex-end' as const,
  },
} satisfies Record<SocialCardSize, Record<string, unknown>>;

type Size = (typeof SIZES)[SocialCardSize];

export function getSocialCardDimensions(size: SocialCardSize): {
  width: number;
  height: number;
} {
  const { width, height } = SIZES[size];
  return { width, height };
}

export interface SocialNewsCard {
  /** Section name for the top strip, e.g. "Contract news". */
  eyebrow: string;
  /** The story in one line. Written short: this is set very large. */
  headline: string;
  /** One or two sentences under the headline. */
  standfirst: string;
  /** Optional driver code + team colour, shown as a helmet and code plate. */
  driver?: { code: string; color: string };
  /** Optional kicker beside the chip, e.g. the team name. */
  kicker?: string;
  /** Up to four label/value pairs. */
  facts: { label: string; value: string }[];
  /**
   * An optional span-of-years bar. When present it replaces the stacked facts
   * as the card's main block and the facts drop to a compact row beneath it.
   *
   * Use it when the story *is* a duration. A contract card is three dates and
   * a headline; drawn as a bar, the length of the commitment is the thing you
   * see before reading a word, which is the whole point of the news.
   */
  timeline?: {
    /** First and last labelled year of the axis. */
    from: number;
    to: number;
    /** Where the solid run ends. Anything past it renders as the option tail. */
    solidTo: number;
    /** Team colour for the filled run. */
    color: string;
    marks: { year: number; label: string }[];
    tailLabel?: string;
  };
}

function topStrip(eyebrow: string): ReactNode {
  return row(
    { alignItems: 'center', justifyContent: 'space-between' },
    wordmark(30),
    heavy(eyebrow, 28),
  );
}

function driverKicker(
  driver: { code: string; color: string } | undefined,
  kicker: string | undefined,
  helmetWidth: number,
): ReactNode {
  if (!driver && !kicker) {
    return null;
  }
  return row(
    { alignItems: 'center', gap: 20 },
    driver ? helmet(driver, helmetWidth) : null,
    driver ? plate(driver, 40) : null,
    kicker ? heavy(kicker, 34) : null,
  );
}

function factBlock(
  fact: { label: string; value: string },
  s: Size,
  compact = false,
  dense = false,
): ReactNode {
  const size = compact
    ? s.factValue * 0.62
    : dense
      ? s.factValue * 0.78
      : s.factValue;
  return e(
    'div',
    {
      key: fact.label,
      style: {
        display: 'flex',
        flexDirection: 'column',
        ...(dense ? { flexBasis: 0, flexGrow: 1, minWidth: 0 } : {}),
      },
    },
    muted(fact.label, s.factLabel + 3),
    heavy(fact.value, size, { marginTop: 4 }),
  );
}

/**
 * The span-of-years bar.
 *
 * Laid out with percentage offsets against the axis rather than flex, because
 * the marks have to line up with real years: a mark at 2026 sits where 2026
 * actually falls, not wherever a flex row happens to put it. Satori supports
 * percentage `left` on an absolutely positioned child, which is the only piece
 * of arithmetic this needs.
 *
 * The tail past `solidTo` is the same colour at low opacity: an option that has
 * not been taken up should read as lighter than a signed commitment, and a
 * second hue would put a fourth colour on a card that allows two.
 */
function timelineBar(
  timeline: NonNullable<SocialNewsCard['timeline']>,
  s: Size,
): ReactNode {
  const span = timeline.to - timeline.from;
  const railHeight = s.factsColumn ? 34 : 30;
  const { fill } = readableTeamFill(timeline.color);

  /** A year's position along the axis, as a percentage of its full width. */
  function pct(year: number): number {
    return ((year - timeline.from) / span) * 100;
  }

  return e(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column' as const,
        marginTop: s.factsColumn ? 56 : 44,
      },
    },
    // Rail: unfilled ground, solid run, then the option tail.
    e(
      'div',
      {
        style: {
          display: 'flex',
          position: 'relative' as const,
          width: '100%',
          height: railHeight + 8,
          border: `4px solid ${colors.ink}`,
          borderRadius: 12,
          overflow: 'hidden' as const,
          backgroundColor: colors.surfaceElevated,
        },
      },
      e('div', {
        style: {
          position: 'absolute' as const,
          left: 0,
          top: 0,
          width: `${pct(timeline.solidTo)}%`,
          height: railHeight,
          backgroundColor: fill,
        },
      }),
      e('div', {
        style: {
          position: 'absolute' as const,
          left: `${pct(timeline.solidTo)}%`,
          top: 0,
          width: `${100 - pct(timeline.solidTo)}%`,
          height: railHeight,
          backgroundColor: fill,
          opacity: 0.32,
        },
      }),
    ),
    // Marks: a tick at the real year, its figure, its label under.
    e(
      'div',
      {
        style: {
          display: 'flex',
          position: 'relative' as const,
          width: '100%',
          height: s.factsColumn ? 128 : 112,
        },
      },
      ...timeline.marks.map((mark) =>
        e(
          'div',
          {
            key: mark.label,
            style: {
              display: 'flex',
              flexDirection: 'column' as const,
              position: 'absolute' as const,
              left: `${pct(mark.year)}%`,
              top: 0,
              // The last mark would otherwise run off the right edge.
              transform:
                pct(mark.year) > 85 ? 'translateX(-100%)' : 'translateX(0)',
              alignItems: pct(mark.year) > 85 ? 'flex-end' : 'flex-start',
            },
          },
          e('div', {
            style: {
              width: 3,
              height: 14,
              backgroundColor: colors.borderStrong,
            },
          }),
          e(
            'div',
            {
              style: {
                fontSize: s.factsColumn ? 38 : 33,
                fontWeight: 900,
                marginTop: 8,
              },
            },
            String(mark.year),
          ),
          e(
            'div',
            {
              style: {
                fontSize: s.factLabel + 1,
                color: colors.textMuted,
                marginTop: 6,
              },
            },
            mark.label,
          ),
        ),
      ),
    ),
  );
}

export function socialNewsCard(
  data: SocialNewsCard,
  size: SocialCardSize,
): ReactNode {
  const s = SIZES[size];
  const denseFacts = !s.factsColumn && data.facts.length === 4;

  return night(
    s,
    `${s.pad}px ${s.pad}px ${s.pad * 0.6}px`,
    topStrip(data.eyebrow),
    col(
      { flex: 1, justifyContent: 'center', paddingTop: 12 },
      driverKicker(data.driver, data.kicker, s.helmet),
      title(data.headline, s.headline, {
        marginTop: 28,
        maxWidth: s.headlineWidth,
      }),
      muted(data.standfirst, s.standfirst, {
        color: colors.text,
        lineHeight: 1.42,
        marginTop: 26,
        maxWidth: s.standfirstWidth,
      }),
      data.timeline ? timelineBar(data.timeline, s) : null,
      // The facts row is dropped from the wide card whenever a timeline is
      // shown: 900px does not hold both, and on X the same facts are in the
      // post copy anyway.
      row(
        {
          flexDirection: data.timeline || !s.factsColumn ? 'row' : 'column',
          gap: data.timeline ? 56 : denseFacts ? 44 : s.factsGap,
          marginTop: data.timeline ? 44 : s.factsColumn ? 56 : 48,
        },
        ...(data.timeline && !s.factsColumn
          ? []
          : data.facts
              .slice(0, 4)
              .map((fact) => factBlock(fact, s, !!data.timeline, denseFacts))),
      ),
    ),
    row(
      { justifyContent: s.footerAlign, gap: 10 },
      heavy('Make your picks at', 30),
      heavy('GrandPrixPicks.com', 30, { color: colors.accent }),
    ),
  );
}
