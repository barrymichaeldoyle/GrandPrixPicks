import type { RaceContentPiece } from '../types';

const F1_RACE_PAGE = 'https://www.formula1.com/en/racing/2026/las-vegas';
const F1_GUIDE =
  'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-las-vegas-strip-circuit.1W9ULMy0aEkvfsJ9tRzItg';
const F1_LOGISTICS =
  'https://www.formula1.com/en/latest/article/were-creating-a-new-legacy-the-mind-boggling-logistics-behind-the-las-vegas.GhNlNJbDR3wB8mwkgxZo8';
const F1_NUMBERS =
  'https://www.formula1.com/en/latest/article/in-numbers-the-incredible-statistics-behind-the-las-vegas-grand-prix-so-far.2m4dpEWvQHHxVEtNRY4MCR';
const FIA_FP1 =
  'https://www.fia.com/news/f1-first-practice-session-las-vegas-stopped-circuit-repairs-following-sainz-incident';
const PIRELLI_2024 =
  'https://press.pirelli.com/formula-1s-fourth-visit-to-las-vegas/';
const PIRELLI_2025 = 'https://press.pirelli.com/roulette-in-las-vegas/';
const WIKIPEDIA_CAESARS =
  'https://en.wikipedia.org/wiki/Caesars_Palace_Grand_Prix';

export const lasVegas: RaceContentPiece = {
  body: `Formula 1 first raced in Las Vegas in 1981 and 1982, at the Caesars Palace Grand Prix. The track was laid out in the hotel's car park and ran anticlockwise. Both races ended the season. Alan Jones won in 1981 for Williams, and Nelson Piquet took his first title by finishing fifth. Michele Alboreto won in 1982 for Tyrrell, his first Formula 1 victory, and Keke Rosberg's fifth place made him champion. Crowds were tiny and the 1981 race lost the hotel a lot of money, so Formula 1 left.

## The Strip

Formula 1 came back in 2023 after 41 years away. According to [Formula 1](${F1_LOGISTICS}), 23 layouts were mapped across the city, and every one ran down the Strip. The chosen route is 6.201km with 17 corners, the second longest lap on the calendar after Spa-Francorchamps. Liberty Media, which owns Formula 1, is also the promoter. It bought the land at the start and finish, once a nightclub site, and built a permanent pit building there.

The first weekend started badly. Less than 10 minutes into first practice, Carlos Sainz's Ferrari stopped on the Strip. The [FIA](${FIA_FP1}) said a concrete frame around a manhole cover had failed. The session was not resumed.

## The lap

Average speeds are similar to Monza's. Drivers are flat out for almost 80% of the lap, according to Pirelli. The long straight from Turn 12 ends in a big stop for Turn 14, where a lot of the passing happens. The 2023 race had 181 overtakes, the most of any round that season.

The race runs on a November Saturday night in the Mojave desert. [Pirelli](${PIRELLI_2024}) says no other night race has such a big drop in temperature between day and night, and it was expecting about 10 °C in the air for the 2024 race. Warming the tyres is the main challenge, especially in qualifying, and low temperatures cut grip and can cause graining. These are everyday roads, and oil from normal traffic and the road furniture both take grip away, so Pirelli expects the track to get much faster as the weekend goes on.`,
  sources: [
    { label: 'Formula 1 Las Vegas Grand Prix page', href: F1_RACE_PAGE },
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 on building the circuit', href: F1_LOGISTICS },
    { label: 'Formula 1 Las Vegas in numbers', href: F1_NUMBERS },
    { label: 'FIA 2023 first practice report', href: FIA_FP1 },
    { label: 'Pirelli 2024 preview', href: PIRELLI_2024 },
    { label: 'Pirelli 2025 preview', href: PIRELLI_2025 },
    {
      label: 'Wikipedia on the Caesars Palace Grand Prix',
      href: WIKIPEDIA_CAESARS,
    },
  ],
  reviewedAt: '2026-12-07',
};
