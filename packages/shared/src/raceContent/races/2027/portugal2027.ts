import type { RaceContentPiece } from '../../types';

const F1_RETURN =
  'https://www.formula1.com/en/latest/article/formula-1-to-return-to-portugal-in-2027-and-2028.6kRRgAnvEoGiOkJMkzp1Cr';

export const portugal2027: RaceContentPiece = {
  body: `## Back after five years

Formula 1 last raced at Portimão in 2021. It [returns](${F1_RETURN}) on a two-year deal, for 2027 and 2028, agreed with the Portuguese government, Turismo de Portugal and the promoter Parkalgar.`,
  sources: [{ label: 'Formula 1 return announcement', href: F1_RETURN }],
  reviewedAt: '2026-12-07',
};
