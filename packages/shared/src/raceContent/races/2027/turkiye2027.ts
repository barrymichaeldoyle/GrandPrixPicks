import type { RaceContentPiece } from '../../types';

const F1_RETURN =
  'https://www.formula1.com/en/latest/article/formula-1-returns-to-turkeys-istanbul-park-from-2027-as-part-of-new-five-year-agreement.1I7OZGeDPoC6Vysv3iqadY';
const THE_RACE =
  'https://www.the-race.com/formula-1/lost-f1-gem-back-on-the-calendar-from-2027/';

export const turkiye2027: RaceContentPiece = {
  body: `## Back after six years

Formula 1 last raced at Istanbul Park in 2021. It [returns on a five-year deal](${F1_RETURN}) with Türkiye's Ministry of Youth and Sports that runs to 2031. The space on the calendar came from [two European changes](${THE_RACE}): Zandvoort held its last race in 2026, and Barcelona now rotates with Spa.`,
  sources: [
    { label: 'Formula 1 return announcement', href: F1_RETURN },
    { label: 'The Race on the return', href: THE_RACE },
  ],
  reviewedAt: '2026-12-07',
};
