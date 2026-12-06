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
  // Keep this URL if the pairing later changes. The shortlist stays as dated
  // context of who Haas considered before 14 October 2026.
  'f1-2027-haas-second-seat': {
    status:
      'Haas signed Rafael Câmara on 14 October 2026 on a multi-year deal for 2027. He replaces Esteban Ocon alongside Oliver Bearman, and made his F1 debut early, at the 2026 São Paulo Grand Prix.',
    hero: {
      src: '/images/guides/haas-monza-2025.jpg',
      width: 1280,
      height: 853,
      alt: 'Oliver Bearman driving the Haas VF-25 during qualifying at Monza in 2025',
      caption:
        'Bearman at Monza in 2025. Haas signed Câmara to partner him in 2027.',
      credit: 'Eustace Bagge',
      sourceUrl:
        'https://commons.wikimedia.org/wiki/File:Oliver_Bearman_2025_Italian_Grand_Prix_qualifying.jpg',
      license: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
    sections: [
      {
        heading: 'Ocon’s exit',
        paragraphs: [
          'Esteban Ocon announced on 30 September 2026 that he would leave Haas when the season ended, and Haas confirmed it with a statement from Ayao Komatsu. The team said it would not share further driver news at that time.',
          'Ocon said he leaves with his head held high and that this is “absolutely not the end of my Formula 1 career”. He has not said where he goes next. Haas named Rafael Câmara as his replacement on 14 October 2026.',
          'Haas dropped Ocon midway through the Mexico City Grand Prix weekend without giving a reason, and reserve Ryo Hirakawa drove from Saturday. Haas then confirmed Ocon would not race for the team again in 2026, and named Câmara to partner Bearman at the São Paulo Grand Prix. Câmara kept the seat for the last four rounds of the season.',
        ],
        sources: [
          {
            label:
              'Sky Sports: Ocon will not race for Haas again this season (3 November 2026)',
            url: 'https://www.skysports.com/f1/news/13607256/esteban-ocon-will-not-race-for-haas-again-this-season-as-rafael-camara-replaces-him-at-sao-paulo-grand-prix',
          },
          {
            label:
              'Haas: Ocon replaced by Câmara from São Paulo (November 2026)',
            url: 'https://www.haasf1team.com/news/team-statement-driver-update-0',
          },
          {
            label:
              'Grande Prêmio: Câmara races for Haas in Qatar and Abu Dhabi (22 November 2026)',
            url: 'https://grandepremio.com/en/f1/haas-confirms-rafael-camara-for-qatar-and-abu-dhabi-as-brazilian-sacrifices-f2-title-bid/',
          },
          {
            label:
              'Formula 1: Ocon confirms he will leave Haas (30 September 2026)',
            url: 'https://www.formula1.com/en/latest/article/ocon-confirms-he-will-leave-haas-at-end-of-2026-season.cJjg9W9Om5ZW6Mn9GZ75v',
          },
          {
            label: 'Haas: Câmara confirmed for 2027 (14 October 2026)',
            url: 'https://www.haasf1team.com/news/rafael-camara-confirmed-tgr-haas-f1-team-2027',
          },
        ],
      },
      {
        heading: 'What Komatsu has said',
        paragraphs: [
          'Writing for the Japanese publication as-web.jp during the Monza weekend, Ayao Komatsu named the five drivers in contention for one 2027 Haas seat.',
          'Ocon held the seat and was one of the five. Haas compared the others in private testing. Grandprix.com reports that Hirakawa, Fornaroli and Bearman were within a tenth of a second of each other at Jerez, and that Haas gathered more data at Portimao afterwards. Doohan has since completed his own test at Jerez, running alongside Hirakawa and Sho Tsuboi. It was the last of the runs Haas said it wanted before deciding. Asked on 18 September when he would decide, Komatsu said: “I don’t know, not next week, shall I say.” He added that performance comes first, and that a driver’s backing only counts if two candidates are otherwise equal.',
        ],
        sources: [
          {
            label:
              'Grandprix.com: Komatsu’s five-driver shortlist (4 September)',
            url: 'https://www.grandprix.com/news/komatsu-confirms-five-driver-fight-for-ocons-haas-seat.html',
          },
          {
            label: 'SPEEDWEEK: Komatsu’s comments at Monza (5 September)',
            url: 'https://www.speedweek.com/en/a/formula-1/haas-team-principal-ayao-komatsu-these-five-drivers-are-in-the-running-for-2027',
          },
          {
            label:
              'Grandprix.com: Doohan completes his Jerez test (20 September)',
            url: 'https://www.grandprix.com/news/doohan-completes-first-haas-test-at-jerez.html',
          },
          {
            label:
              'Motorsport Week: Komatsu on timing and “performance first” (18 September)',
            url: 'https://www.motorsportweek.com/2026/09/18/haas-f1-2027-driver-decision/',
          },
        ],
      },
      {
        heading: 'Haas signs Câmara',
        paragraphs: [
          'Haas announced on 14 October 2026 that Rafael Câmara has signed a multi-year deal to replace Esteban Ocon in 2027, partnering Oliver Bearman. Formula 1 reported the same promotion the following day. Câmara is 21 and has been a Ferrari Driver Academy member since 2021, the same pathway Bearman took to this team. He was leading Formula 2 when he gave up its last two rounds to race for Haas in Qatar and Abu Dhabi, and finished the championship third.',
          'RacingNews365 had reported on 11 October that Haas and Ferrari reached an agreement in Singapore, and that Câmara and Jack Doohan emerged as the final two candidates after testing. Câmara’s case rested on a private Haas test at Portimão in late August. McLaren announced on 19 October that Leonardo Fornaroli races its WEC Hypercar in 2027 and stays its Formula 1 reserve.',
        ],
        sources: [
          {
            label: 'Haas: Câmara confirmed for 2027 (14 October 2026)',
            url: 'https://www.haasf1team.com/news/rafael-camara-confirmed-tgr-haas-f1-team-2027',
          },
          {
            label:
              'Formula 1: Ferrari junior Câmara promoted to F1 with Haas (15 October 2026)',
            url: 'https://www.formula1.com/en/latest/article/ferrari-junior-rafael-camara-promoted-to-f1-with-haas-for-2027.1RSxvnFaLu8Hd3JD2ppFsz',
          },
          {
            label: 'RacingNews365: Haas chooses Câmara (11 October 2026)',
            url: 'https://racingnews365.com/haas-finalise-new-f1-driver-line-up-with-esteban-ocon-replacement-chosen',
          },
          {
            label:
              'Grande Prêmio: Câmara races for Haas in Qatar and Abu Dhabi (22 November 2026)',
            url: 'https://grandepremio.com/en/f1/haas-confirms-rafael-camara-for-qatar-and-abu-dhabi-as-brazilian-sacrifices-f2-title-bid/',
          },
          {
            label:
              'RacingNews365: final 2026 Formula 2 standings (6 December 2026)',
            url: 'https://racingnews365.com/final-2026-fia-formula-2-championship-standings-after-abu-dhabi-title-decider',
          },
          {
            label:
              'McLaren: Fornaroli joins the McLaren Hypercar team (19 October 2026)',
            url: 'https://www.mclaren.com/racing/endurance/2026/leonardo-fornaroli-joins-mclaren-hypercar-team/',
          },
        ],
      },
      {
        heading: 'Why Bearman is not on the list',
        paragraphs: [
          'The five Komatsu named were competing for one seat. Bearman holds the other, and Komatsu left him out of the contest because his place in the team is secure.',
          'Haas’s July 2024 release says Bearman signed a multi-year contract beginning with the 2025 season. On 26 November 2026 Haas confirmed he stays for 2027, his third season with the team.',
        ],
        sources: [
          {
            label:
              'Haas: Bearman signed on a multi-year contract from 2025 (4 July 2024)',
            url: 'https://www.haasf1team.com/news/moneygram-haas-f1-team-signs-oliver-bearman',
          },
          {
            label:
              'Grandprix.com: Bearman is outside the five because his place is secure (4 September 2026)',
            url: 'https://www.grandprix.com/news/komatsu-confirms-five-driver-fight-for-ocons-haas-seat.html',
          },
          {
            label: 'Haas: Bearman confirmed for 2027 (26 November 2026)',
            url: 'https://www.haasf1team.com/news/tgr-haas-f1-team-confirms-ollie-bearman-2027-fia-formula-1-world-championship',
          },
        ],
      },
      {
        heading: 'Esteban Ocon',
        card: true,
        image: {
          src: '/images/guides/esteban-ocon.jpg',
          width: 383,
          height: 480,
          alt: 'Esteban Ocon at Suzuka in 2024',
          focus: 'center 6%',
          credit: 'Rrtb505050',
          sourceUrl:
            'https://commons.wikimedia.org/wiki/File:Esteban_Ocon_2024_Suzuka_(cropped).jpg',
          license: 'CC0',
          licenseUrl:
            'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
        },
        paragraphs: [
          'Ocon joined Haas in 2025 and finished fifth in China in his second race for the team. He won the 2021 Hungarian Grand Prix with Alpine. Haas dropped him during the 2026 Mexico City Grand Prix weekend and then confirmed he would not race for the team again that season. Rafael Câmara, already signed for 2027, took the seat from São Paulo. Ocon has not announced his next team.',
        ],
        sources: [
          {
            label:
              'Sky Sports: Ocon will not race for Haas again this season (3 November 2026)',
            url: 'https://www.skysports.com/f1/news/13607256/esteban-ocon-will-not-race-for-haas-again-this-season-as-rafael-camara-replaces-him-at-sao-paulo-grand-prix',
          },
          {
            label:
              'Haas: Ocon replaced by Câmara from São Paulo (November 2026)',
            url: 'https://www.haasf1team.com/news/team-statement-driver-update-0',
          },
          {
            label: 'Haas: Esteban Ocon’s career and results',
            url: 'https://www.haasf1team.com/season/team/esteban-ocon',
          },
          {
            label:
              'Formula 1: Ocon confirms he will leave Haas (30 September 2026)',
            url: 'https://www.formula1.com/en/latest/article/ocon-confirms-he-will-leave-haas-at-end-of-2026-season.cJjg9W9Om5ZW6Mn9GZ75v',
          },
        ],
        storeLink: {
          page: 'esteban-ocon',
          text: 'Ocon’s Haas merch is on the F1 Store while stock lasts.',
          label: 'Shop Ocon’s Haas kit',
        },
      },
      {
        heading: 'Jack Doohan',
        card: true,
        image: {
          src: '/images/guides/jack-doohan.jpg',
          width: 288,
          height: 480,
          alt: 'Jack Doohan in the paddock in 2023',
          focus: 'center 20%',
          credit: 'Byxelized',
          sourceUrl:
            'https://commons.wikimedia.org/wiki/File:Jack_Doohan_2023.jpg',
          license: 'CC0',
          licenseUrl:
            'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
        },
        paragraphs: [
          'Doohan joined Haas as a reserve driver in February 2026. He finished third in Formula 2 in 2023, made his F1 debut with Alpine at Abu Dhabi in 2024, and raced the opening six Grands Prix of 2025. RacingNews365 reported that he and Câmara were the final two candidates.',
        ],
        sources: [
          {
            label: 'Haas: Jack Doohan’s reserve role and junior record',
            url: 'https://www.haasf1team.com/season/team/jack-doohan',
          },
          {
            label: 'RacingNews365: Haas chooses Câmara (11 October 2026)',
            url: 'https://racingnews365.com/haas-finalise-new-f1-driver-line-up-with-esteban-ocon-replacement-chosen',
          },
        ],
      },
      {
        heading: 'Ryo Hirakawa',
        card: true,
        image: {
          src: '/images/guides/ryo-hirakawa.jpg',
          width: 320,
          height: 480,
          alt: 'Ryo Hirakawa in Toyota Gazoo Racing kit at Fuji in 2024',
          focus: 'center 18%',
          credit: 'Morio',
          sourceUrl:
            'https://commons.wikimedia.org/wiki/File:Ryo_Hirakawa_2024_WEC_Fuji_3.jpg',
          license: 'CC BY-SA 4.0',
          licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        },
        paragraphs: [
          'Hirakawa became a Haas reserve in April 2025 after testing the VF-24 in Abu Dhabi. He ran four Haas FP1 sessions in 2025: Bahrain, Spain, Mexico City and Abu Dhabi. In 2026 he drove FP1 in Austria and Hungary, then made his race debut in Ocon’s place at the Mexico City Grand Prix and finished 10th. He also races Toyota’s endurance programme, and Toyota is a Haas partner. Diario Motor reported on 16 October 2026 that he stays in that programme for 2027.',
        ],
        sources: [
          {
            label: 'Haas: Ryo Hirakawa’s testing and practice record',
            url: 'https://www.haasf1team.com/season/team/ryo-hirakawa',
          },
          {
            label: 'Haas: Hirakawa’s first 2026 FP1, in Austria',
            url: 'https://haasf1team.com/news/austrian-grand-prix-practice-recap-1',
          },
          {
            label: 'Formula 1: Hirakawa’s second 2026 FP1, in Hungary',
            url: 'https://www.formula1.com/en/latest/article/which-rookie-drivers-are-getting-fp1-outings-at-the-hungarian-grand-prix.1kS8Yo1hscVdKb4AS3J4eX',
          },
          {
            label:
              'Sky Sports: Ocon will not race for Haas again this season (3 November 2026)',
            url: 'https://www.skysports.com/f1/news/13607256/esteban-ocon-will-not-race-for-haas-again-this-season-as-rafael-camara-replaces-him-at-sao-paulo-grand-prix',
          },
          {
            label: 'Diario Motor: Hirakawa stays in WEC (16 October 2026)',
            url: 'https://www.diariomotor.com/competicion/noticia/ryo-hirakawa-aferra-asiento-wec/',
          },
        ],
      },
      {
        heading: 'Rafael Câmara',
        card: true,
        image: {
          src: '/images/guides/rafael-camara.jpg',
          width: 425,
          height: 480,
          alt: 'Rafael Câmara in 2022',
          focus: 'center 25%',
          credit: 'KVYTICAL',
          sourceUrl:
            'https://commons.wikimedia.org/wiki/File:Rafael_C%C3%A2mara_in_2022.jpg',
          license: 'CC BY-SA 4.0',
          licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        },
        paragraphs: [
          'Câmara won the 2025 FIA Formula 3 title as a rookie with Trident, with four wins and five pole positions. He is a Ferrari Driver Academy member, moved to Formula 2 with Invicta for 2026 and finished third, after missing the last two rounds to race for Haas. Haas ran him in a TPC test at Portimão in August and announced his multi-year deal for 2027 on 14 October 2026.',
        ],
        sources: [
          {
            label: 'Haas: Câmara confirmed for 2027 (14 October 2026)',
            url: 'https://www.haasf1team.com/news/rafael-camara-confirmed-tgr-haas-f1-team-2027',
          },
          {
            label:
              'Formula 1: Ferrari junior Câmara promoted to F1 with Haas (15 October 2026)',
            url: 'https://www.formula1.com/en/latest/article/ferrari-junior-rafael-camara-promoted-to-f1-with-haas-for-2027.1RSxvnFaLu8Hd3JD2ppFsz',
          },
          {
            label: 'Formula 3: Câmara’s 2025 title-winning season',
            url: 'https://www.fiaformula3.com/en/information/rafael-camara-2025-champion.6Xzppi1iWCn1PUraUFD0ws',
          },
          {
            label:
              'RacingNews365: final 2026 Formula 2 standings (6 December 2026)',
            url: 'https://racingnews365.com/final-2026-fia-formula-2-championship-standings-after-abu-dhabi-title-decider',
          },
        ],
      },
      {
        heading: 'Leonardo Fornaroli',
        card: true,
        image: {
          src: '/images/guides/leonardo-fornaroli.jpg',
          width: 480,
          height: 270,
          alt: 'Leonardo Fornaroli driving his Invicta Formula 2 car in Austria in 2025',
          credit: 'Lukas Raich',
          sourceUrl:
            'https://commons.wikimedia.org/wiki/File:FIA_F2_Austria_2025_Nr._1_Fornaroli.jpg',
          license: 'CC BY-SA 4.0',
          licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        },
        paragraphs: [
          'Fornaroli won the 2024 FIA Formula 3 championship, then the 2025 Formula 2 title with Invicta in his rookie season. Haas ran him in its private testing. McLaren announced on 19 October 2026 that he races its WEC Hypercar in 2027 and stays its Formula 1 reserve.',
        ],
        sources: [
          {
            label: 'Formula 2: Fornaroli’s 2025 championship',
            url: 'https://www.fiaformula2.com/en/information/leonardo-fornaroli-2025-champion.58mcDM3UGmtXFSBwj3qPHn',
          },
          {
            label:
              'McLaren: Fornaroli joins the McLaren Hypercar team (19 October 2026)',
            url: 'https://www.mclaren.com/racing/endurance/2026/leonardo-fornaroli-joins-mclaren-hypercar-team/',
          },
          {
            label: 'Grandprix.com: Haas’s candidate testing',
            url: 'https://www.grandprix.com/news/komatsu-confirms-five-driver-fight-for-ocons-haas-seat.html',
          },
        ],
      },
      {
        heading: 'The shortlist Haas considered',
        paragraphs: [
          'The five driver profiles above record the original shortlist Komatsu named in September. Haas announced Câmara on 14 October 2026, on a multi-year deal, and he made his Formula 1 debut at the 2026 São Paulo Grand Prix.',
        ],
        sources: [
          {
            label: 'Haas: Câmara confirmed for 2027 (14 October 2026)',
            url: 'https://www.haasf1team.com/news/rafael-camara-confirmed-tgr-haas-f1-team-2027',
          },
          {
            label:
              'Haas: Ocon replaced by Câmara from São Paulo (November 2026)',
            url: 'https://www.haasf1team.com/news/team-statement-driver-update-0',
          },
          {
            label:
              'Formula 1: Ferrari junior Câmara promoted to F1 with Haas (15 October 2026)',
            url: 'https://www.formula1.com/en/latest/article/ferrari-junior-rafael-camara-promoted-to-f1-with-haas-for-2027.1RSxvnFaLu8Hd3JD2ppFsz',
          },
        ],
      },
    ],
    liveLinks: [
      {
        to: '/f1-2027-driver-line-up',
        label: 'The 2027 F1 driver line-up',
        detail: 'Every 2027 seat, team by team, and how firm each one is.',
      },
      {
        to: '/f1-team-mate-battles',
        label: 'F1 teammate head-to-head results',
        detail:
          'Compare the 2026 driver pairings, including Bearman against Ocon, Hirakawa and Câmara.',
      },
    ],
  },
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
  'f1-race-weekend-format': {
    sections: [
      {
        heading: 'Practice',
        paragraphs: [
          'A Grand Prix weekend opens with three practice sessions, two on Friday and one on Saturday morning. Nothing that happens in them affects the grid, and no points are on offer.',
          'Teams spend the time working through a programme: aerodynamic measurement runs, setup changes compared back to back, and a long run on heavy fuel to see how the tyres hold up over a stint. Final practice, on the morning of qualifying, is usually the closest thing to a qualifying simulation.',
          'Fuel loads and engine modes vary from car to car and from run to run, so the practice timing screen rarely shows the real order. The lap times within a single long stint are the part that holds up, because they show how quickly a car is wearing its tyres.',
        ],
      },
      {
        heading: 'Sprint weekends',
        paragraphs: [
          'Six rounds of the 2026 season ran a sprint, and a sprint weekend has only one practice session. Sprint qualifying on Friday sets the grid for a short race on Saturday, and the weekend then picks up its usual shape with qualifying and the Grand Prix.',
          'That gives a sprint weekend four sessions worth predicting instead of two, in the order sprint qualifying, sprint, qualifying, race. The sprint itself pays points to the top eight finishers.',
        ],
      },
      {
        heading: 'Qualifying',
        paragraphs: [
          'Qualifying is one session in three parts, each shorter than the last, with the slowest cars knocked out at the end of each. Whoever survives to the final part contests pole, and the order set there becomes the front of the grid.',
          'Track conditions usually improve as rubber goes down, so the last laps of a part are normally the quickest. That leaves a driver near the cut line choosing between a clear track early and a faster surface late, and running too late can mean the flag falls before they start the lap.',
        ],
        list: [
          {
            term: 'Q1',
            detail:
              'The full field runs. The slowest cars are eliminated and fill the back of the grid in the order they set.',
          },
          {
            term: 'Q2',
            detail:
              'The remaining cars run again, and the slowest of those are eliminated to fill the middle of the grid.',
          },
          {
            term: 'Q3',
            detail:
              'The fastest cars contest pole position and the front of the grid.',
          },
        ],
      },
      {
        heading: 'Grid penalties',
        paragraphs: [
          'The starting grid is not always the qualifying order. Drivers take grid penalties for going beyond their season allocation of power unit parts, for gearbox changes, or as a sanction for an incident at a previous race, and those are applied after qualifying has run.',
          'A grid penalty never changes the qualifying classification. A driver can be third in qualifying and start the race tenth, and both of those are the official result of their session.',
        ],
      },
      {
        heading: 'Race day',
        paragraphs: [
          'The race begins with a formation lap, after which the cars line up again and the start comes when five red lights go out. The field is never closer together than it is at the first corner, and places won or lost there often shape the rest of the afternoon.',
          'After that the race is a balance of pace against tyre wear. A dry race has to be run on more than one compound, so every driver stops at least once, and when they stop is the strategy.',
          'Safety cars are the main disruption. The field bunches up behind one and a pit stop costs far less time than usual, so a driver who has not stopped yet can come out ahead of cars that spent a full stop to pass them.',
          'The Grand Prix does not always fall on Sunday. Azerbaijan raced on Saturday 26 September 2026, and the Las Vegas night race starts so late that its date depends on which time zone you are watching from. Session times on Grand Prix Picks are the real ones for each round, and picks for a session lock the moment that session starts.',
        ],
      },
      {
        heading: 'After the flag',
        paragraphs: [
          'The result is not final at the chequered flag. Stewards review incidents from the race and can add time penalties afterwards, which sometimes changes the classification, including the podium.',
          'Grand Prix Picks scores the official classification rather than the order the cars crossed the line, so a penalty applied hours later can still move your score. The official result is the one the championship counts.',
        ],
      },
    ],
    liveLinks: [
      {
        to: '/races',
        label: 'Race calendar',
        detail: 'Every round of the season, with session times for each one.',
      },
      {
        to: '/f1-team-mate-battles',
        label: 'Team-mate head to heads',
        detail:
          'Who is beating whom across qualifying and races, session by session.',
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
