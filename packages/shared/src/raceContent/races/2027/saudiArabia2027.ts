import type { RaceContentPiece } from '../../types';

const CRASH =
  'https://www.crash.net/f1/news/1091388/1/official-iran-war-forces-f1-bahrain-saudi-arabian-gps-be-cancelled';
const F1_SEPANG =
  'https://www.formula1.com/en/latest/article/formula-1-and-fia-confirm-that-malaysia-will-join-the-2026-calendar-as-host-venue-for-the-bahrain-grand-prix.6lL7vjFEM2VVynRHvg1TCf';

const F1_2025 = 'https://www.formula1.com/en/racing/2025/saudi-arabia';

export const saudiArabia2027: RaceContentPiece = {
  body: `## Back after a missed year

Jeddah had no Grand Prix in 2026. The race was due on 17-19 April, when war broke out with Iran after joint US-Israeli strikes on 28 February. [Formula 1 cancelled](${CRASH}) it along with the Bahrain race the weekend before, and did not replace either at short notice.

Bahrain's race was later [moved to Sepang](${F1_SEPANG}), but the rest of the 2026 calendar stayed as it was. This weekend is Formula 1's first visit to Jeddah since 2025.`,
  sources: [
    { label: 'Crash.net on the cancellation', href: CRASH },
    { label: 'Formula 1 on the move to Sepang', href: F1_SEPANG },
    { label: 'Formula 1 2025 race in Jeddah', href: F1_2025 },
  ],
  reviewedAt: '2026-12-07',
};
