import type { RaceContentPiece } from '../../types';

const F1_CALENDAR =
  'https://www.formula1.com/en/latest/article/formula-1-reveals-calendar-for-2027-season-with-10-sprint-events.5J8ePLyjRuMyWEIDNUKgY4';

export const abuDhabi2027: RaceContentPiece = {
  body: `## A first Sprint

The season finale [has a Sprint for the first time](${F1_CALENDAR}).`,
  sources: [
    { label: 'Formula 1 2027 calendar announcement', href: F1_CALENDAR },
  ],
  reviewedAt: '2026-12-07',
};
