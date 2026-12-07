import type { RaceContentPiece } from '../../types';

const AUTOSPORT_DEAL =
  'https://www.autosport.com/f1/news/belgian-gp-signs-new-f1-deal-until-2031-on-rotational-basis/10687109/';

export const belgium2027: RaceContentPiece = {
  body: `## Off the calendar in 2028

Spa has joined Formula 1's rotation of European races. [Its current deal](${AUTOSPORT_DEAL}) covers 2026, 2027, 2029 and 2031, so after this weekend Formula 1 does not race here in 2028, and it misses 2030 as well.`,
  sources: [{ label: 'Autosport on the rotation deal', href: AUTOSPORT_DEAL }],
  reviewedAt: '2026-12-07',
};
