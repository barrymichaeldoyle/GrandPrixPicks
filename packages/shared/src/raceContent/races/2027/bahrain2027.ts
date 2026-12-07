import type { RaceContentPiece } from '../../types';

const CRASH =
  'https://www.crash.net/f1/news/1091388/1/official-iran-war-forces-f1-bahrain-saudi-arabian-gps-be-cancelled';
const F1_SEPANG =
  'https://www.formula1.com/en/latest/article/formula-1-and-fia-confirm-that-malaysia-will-join-the-2026-calendar-as-host-venue-for-the-bahrain-grand-prix.6lL7vjFEM2VVynRHvg1TCf';
const F1_2026 = 'https://www.formula1.com/en/racing/2026/bahrain';
const F1_CALENDAR =
  'https://www.formula1.com/en/latest/article/formula-1-reveals-calendar-for-2027-season-with-10-sprint-events.5J8ePLyjRuMyWEIDNUKgY4';
const F1_2025 = 'https://www.formula1.com/en/racing/2025/bahrain';

export const bahrain2027: RaceContentPiece = {
  body: `## Back at Sakhir

The 2026 Bahrain Grand Prix was not held in Bahrain. War broke out with Iran after joint US-Israeli strikes on 28 February 2026, and [Formula 1 cancelled](${CRASH}) its April races in Bahrain and Saudi Arabia.

The race was saved later in the year. Bahrain and Malaysia struck a deal with Formula 1 and the FIA to run it at [Sepang](${F1_SEPANG}) on 2-4 October, as the Bahrain Grand Prix in Malaysia. Max Verstappen won, with Kimi Antonelli second and Lewis Hamilton third. This weekend is the first Grand Prix at Sakhir since 2025.

## A first Sprint

Sakhir also [hosts a Sprint for the first time](${F1_CALENDAR}).`,
  sources: [
    { label: 'Formula 1 2027 calendar announcement', href: F1_CALENDAR },
    { label: 'Crash.net on the cancellation', href: CRASH },
    { label: 'Formula 1 on the move to Sepang', href: F1_SEPANG },
    { label: 'Formula 1 2026 result', href: F1_2026 },
    { label: 'Formula 1 2025 race at Sakhir', href: F1_2025 },
  ],
  reviewedAt: '2026-12-07',
};
