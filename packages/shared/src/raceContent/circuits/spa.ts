import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2026/belgium';
const F1_1950_RESULT =
  'https://www.formula1.com/en/results/1950/races/98/belgium/race-result';
const F1_NEED_TO_KNOW =
  'https://www.formula1.com/en/latest/article/need-to-know-the-most-important-facts-stats-and-trivia-ahead-of-the-2026-belgian-grand-prix.79EYKMXkm1MLXnciMgrPyY';
const PIRELLI = 'https://press.pirelli.com/two-races-for-spa-this-year/';
const THE_RACE =
  'https://www.the-race.com/formula-1/f1-drivers-told-eau-rouge-changes-will-address-safety-fears/';
const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Circuit_de_Spa-Francorchamps';

export const spa: RaceContentPiece = {
  body: `The first Spa-Francorchamps circuit was built in 1921, a triangle of public roads between Francorchamps, Malmedy and Stavelot in the Ardennes. Spa was one of seven circuits on the first Formula 1 World Championship calendar in 1950. Juan Manuel Fangio won that race, with his Alfa Romeo team-mate Luigi Fagioli second.

The old road course had a reputation for being dangerous and very fast. Formula 1 drivers boycotted the 1969 Belgian Grand Prix over safety. In 1979 the track was rebuilt at half its original length, and Formula 1 came back in 1983. At 7.004km it is still the longest lap on the calendar, according to [Formula 1's circuit guide](${F1_GUIDE}).

## Eau Rouge and Raidillon

After the La Source hairpin, the cars run down to the Eau Rouge stream and climb steeply through a left, right and left with a blind summit. Strictly, Eau Rouge is only the left-hander at the bottom. Raidillon is the sweep up the hill, cut in 1939 to bypass a slow hairpin. [Pirelli](${PIRELLI}) says the compression at the bottom and the climb are the hardest part of the lap for tyres, and the car goes light at the top before the Kemmel Straight.

In 2019 the Formula 2 driver Anthoine Hubert died in a crash just after Raidillon, on the Kemmel Straight, and Juan Manuel Correa was seriously injured. After more heavy crashes there in 2021, [The Race](${THE_RACE}) reported that the main concern was the lack of run-off on the left at the top of the hill. Extra run-off at Raidillon and more gravel traps around the lap were in place by March 2022.

## Weather and the lap

Formula 1's circuit guide says the size of the track and the Belgian weather mean it can be raining on one part of the lap and dry on another, so grip can change from one corner to the next. Pirelli says the three sectors have always made the car hard to set up. Former Renault driver Jolyon Palmer says teams have to choose between low downforce for the first and third sectors and more downforce for the middle of the lap.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 1950 race result', href: F1_1950_RESULT },
    { label: 'Formula 1 2026 Need to Know', href: F1_NEED_TO_KNOW },
    { label: 'Pirelli 2023 preview', href: PIRELLI },
    { label: 'The Race', href: THE_RACE },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
