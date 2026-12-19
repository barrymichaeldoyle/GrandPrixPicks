/**
 * The guides themselves: the writing served at /guides/<slug>.
 *
 * Front matter lives in `guideMeta.ts` and this module merges the two, so a
 * caller still sees one `Guide`. Import this module only from a route's
 * component (or from something a component renders) — importing it from a
 * `loader` or `head` puts every word in the client entry, which is the thing
 * the split exists to prevent. `guideMeta.ts` explains why.
 *
 * Keep entries evergreen: anything that depends on a single season's standings
 * belongs on a data page (/f1-standings, /leaderboard), not in a guide that
 * nobody will remember to update.
 */
import type { F1StorePage } from '@/components/race-writeups/RaceWriteupStoreLink';

import type { GuideMeta } from './guideMeta';
import { getGuideMeta } from './guideMeta';

/**
 * Evergreen written guides served at /guides/<slug>.
 *
 * Content lives here rather than in per-route JSX so the sitemap, the index
 * page and the article route all read from one list. Keep entries evergreen:
 * anything that depends on a single season's standings belongs on a data page
 * (/f1-standings, /leaderboard), not in a guide that nobody will remember to
 * update.
 */

/**
 * A table rendered after the paragraphs, for content that is actually tabular.
 *
 * The definition list below was this module's only structural primitive for a
 * while, which meant genuinely columnar content arrived as prose: a points
 * scale read "the top nine score: 13, 10, 8, 6, 5, 4, 3, 2, 1", which is a row
 * flattened into a clause and cannot be scanned. Tables are also the shape
 * Google will lift into a result; a `<dl>` is not.
 *
 * Use it only when the cells are short and the columns mean the same thing all
 * the way down. Anything that wants a sentence per row is still a `list`.
 */
type GuideTable = {
  columns: readonly string[];
  /** Cells in column order. The first is rendered as the row's header. */
  rows: readonly (readonly string[])[];
};

type GuideSection = {
  heading: string;
  paragraphs: readonly string[];
  /** Driver profiles use the existing flat panel style. */
  card?: boolean;
  /**
   * A credited photograph for a `card` section, cropped square beside the
   * heading.
   *
   * Credit and licence are required fields rather than optional ones: every
   * one of these is a freely licensed copyrighted photograph, and the licence
   * is only honoured while the attribution renders with the image. Files and
   * their verification live in `public/images/guides/ATTRIBUTION.md`.
   */
  image?: {
    src: string;
    width: number;
    height: number;
    alt: string;
    /**
     * Where the square crop should sit, as a CSS `object-position`.
     *
     * A centred crop of a standing portrait lands on the chest: every face
     * here sits in the top third of its source photograph, so the offset is
     * per-image data rather than one shared rule. Omitted for anything already
     * framed square, and for the car photograph, whose subject is central.
     */
    focus?: string;
    credit: string;
    sourceUrl: string;
    license: string;
    licenseUrl: string;
  };
  sources?: readonly { label: string; url: string }[];
  /** Optional definition list rendered after the paragraphs. */
  list?: readonly { term: string; detail: string }[];
  /** Optional table rendered after the paragraphs. See {@link GuideTable}. */
  table?: GuideTable;
  /**
   * An F1 Store affiliate link closing a `card` section, for a driver whose
   * merch is part of the story. One per guide at most; see `F1StorePageLink`.
   */
  storeLink?: { page: F1StorePage; text: string; label: string };
};

/**
 * A page on this site that shows the guide's subject as live data.
 *
 * Guides used to link only to other guides, which left the pages carrying the
 * most search impressions pointing at nothing that could convert a reader into
 * a player. The union is closed so a link cannot rot into a 404.
 */
type GuideLiveLink = {
  to:
    | '/'
    | '/f1-standings'
    | '/f1-team-mate-battles'
    | '/races'
    | '/leaderboard'
    | '/f1-2027-driver-line-up';
  label: string;
  detail: string;
};

/** A guide's writing, keyed by the slug its front matter carries. */
type GuideBody = {
  sections: readonly GuideSection[];
  status?: string;
  hero?: {
    src: string;
    width: number;
    height: number;
    alt: string;
    caption: string;
    credit: string;
    sourceUrl: string;
    license: string;
    licenseUrl: string;
  };
  liveLinks?: readonly GuideLiveLink[];
};

/** Front matter and writing, as the article route renders it. */
export type Guide = GuideMeta & GuideBody;

const GUIDE_BODIES: Record<string, GuideBody> = {
  'f1-points-system-explained': {
    sections: [
      {
        heading: 'Grand Prix points',
        paragraphs: [
          'The top ten finishers score in a Formula 1 Grand Prix. The scale rewards winning far more than a solid points finish: first place alone is worth seven more points than second, which is a bigger step than any other on the scale.',
        ],
        table: {
          columns: ['Position', 'Points'],
          rows: [
            ['1st', '25'],
            ['2nd', '18'],
            ['3rd', '15'],
            ['4th', '12'],
            ['5th', '10'],
            ['6th', '8'],
            ['7th', '6'],
            ['8th', '4'],
            ['9th', '2'],
            ['10th', '1'],
          ],
        },
      },
      {
        heading: 'Sprint points',
        paragraphs: [
          'Sprints award a smaller set of points to the leading finishers, on a much shallower scale than a Grand Prix. The intent is to make the sprint worth contesting without letting it distort the championship, so winning a sprint is worth meaningfully less than winning a Grand Prix.',
          'Only the top eight score, rather than the top ten, and the gap between winning and finishing second is a single point rather than seven.',
          'Sprint points count towards both championships in exactly the same way as Grand Prix points. They are simply added to the total.',
        ],
        table: {
          columns: ['Position', 'Points'],
          rows: [
            ['1st', '8'],
            ['2nd', '7'],
            ['3rd', '6'],
            ['4th', '5'],
            ['5th', '4'],
            ['6th', '3'],
            ['7th', '2'],
            ['8th', '1'],
          ],
        },
      },
      {
        heading: 'Two championships, one set of results',
        paragraphs: [
          'Every point a driver scores counts twice: once towards the drivers’ championship, and once towards their team’s constructors’ total. A team’s constructors’ score is the sum of what both of its drivers score, which is why a team with two consistently strong drivers can out-score a team with one exceptional driver and one struggling one.',
          'This is also why teams sometimes make decisions that look strange from a single driver’s perspective. Protecting a constructors’ position is worth real money in prize distribution, and it can outweigh an individual driver’s interest late in a season.',
        ],
      },
      {
        heading: 'Ties and classification',
        paragraphs: [
          'When two drivers finish a season on the same number of points, the tie is broken by countback: whoever has more wins takes the higher position. If they are still level, it goes to the count of second places, then third, and so on until the tie resolves.',
          'A driver must also be classified to score. In practice that means completing enough of the race distance, so a car that retires very late can still be classified and can still score, while an early retirement cannot.',
        ],
      },
      {
        heading: 'How this differs from predicting',
        paragraphs: [
          'It is worth being clear that Formula 1 championship points and Grand Prix Picks points are entirely separate systems. F1 rewards where a driver finishes. A prediction game rewards how accurately you called it.',
          'That distinction matters when you are choosing picks. Backing the championship leader in every slot is not a strategy, because you are not scored on how good your drivers are. You are scored on how close your predicted order is to the real one, which means the interesting decisions are almost always in positions three to five rather than at the front.',
        ],
      },
    ],
    liveLinks: [
      {
        to: '/f1-standings',
        label: 'F1 championship standings',
        detail:
          'The current drivers and constructors tables, built from these points.',
      },
      {
        to: '/leaderboard',
        label: 'Prediction leaderboard',
        detail: 'How players are scoring, which is a different table entirely.',
      },
    ],
  },
};

/** A single guide by slug, or null when the slug is unknown. */
export function getGuide(slug: string): Guide | null {
  const meta = getGuideMeta(slug);
  const body = GUIDE_BODIES[slug];
  return meta && body ? { ...meta, ...body } : null;
}
