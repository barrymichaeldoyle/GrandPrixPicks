import type { RaceContentPiece } from '../../types';

const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-monaco-grand-prix-special-and-why-you-should-see-it.2oXLTe7OTB8EUf0VWSi5qQ';

export const monaco2027: RaceContentPiece = {
  body: `## A first Sprint in Monaco

For the first time, the Monaco weekend [includes a Sprint](${F1_SPECIAL}). That means two qualifying sessions on these streets instead of one: Sprint Qualifying, then qualifying for the Grand Prix.`,
  sources: [{ label: 'Formula 1 on the 2027 race', href: F1_SPECIAL }],
  reviewedAt: '2026-12-07',
};
