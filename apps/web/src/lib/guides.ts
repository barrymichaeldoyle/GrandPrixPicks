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
          'The top ten finishers score in a Formula 1 Grand Prix. A win is worth seven points more than second place, the biggest step on the scale.',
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
          'Only the top eight score in a sprint. The winner gets 8 points, and each place after that is worth one point less.',
          'Sprint points count towards both championships, added to the Grand Prix points.',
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
          'Every point a driver scores counts twice: once in the drivers’ championship and once in the constructors’ championship, where a team’s total is what its two cars score. A team with two strong drivers can beat a team with one great driver and one who is struggling.',
          'Prize money depends on the constructors’ championship, so late in a season a team may put its own position ahead of one driver’s.',
        ],
      },
      {
        heading: 'Ties and classification',
        paragraphs: [
          'When two drivers finish a season on the same number of points, the tie is broken by countback: whoever has more wins takes the higher position. If they are still level, it goes to the count of second places, then third, and so on until the tie resolves.',
          'A driver must also be classified to score, which means completing enough of the race distance. A car that retires in the last few laps can still be classified and score.',
        ],
      },
      {
        heading: 'How this differs from predicting',
        paragraphs: [
          'Grand Prix Picks points are separate from championship points. You score for how close your predicted order is to the official result: 5 points for the exact position, 3 for one place out and 1 for a driver elsewhere in the top five.',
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
        detail: 'How Grand Prix Picks players are scoring this season.',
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
