import type { RaceContentPiece } from '../types';

const F1_GUIDE =
  'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-baku-city-circuit.320UGBNQu2ALdgAtax1gRn';
const F1_RACE_PAGE = 'https://www.formula1.com/en/racing/2026/azerbaijan';
const F1_MODERN_CLASSIC =
  'https://www.formula1.com/en/latest/article/how-the-azerbaijan-grand-prix-became-a-modern-classic.5aL5RCVlpraaMF26WzGnPs';
const F1_2016_RESULT =
  'https://www.formula1.com/en/results/2016/races/958/europe/race-result';
const PIRELLI_2026 =
  'https://press.pirelli.com/appointment-on-saturday-for-the-azerbaijan-grand-prix/';
const PIRELLI_2022 =
  'https://press.pirelli.com/2022-azerbaijan-grand-prix--preview/';
const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Baku_City_Circuit';

export const baku: RaceContentPiece = {
  body: `Formula 1 first raced in Baku in June 2016, at the European Grand Prix. [Formula 1's circuit guide](${F1_GUIDE}) says it was the 23rd and last race held under that title. Nico Rosberg won it for Mercedes, with Sebastian Vettel second and Sergio Perez third. The next year it became the Azerbaijan Grand Prix, and it has run every year since except 2020.

## The lap

Hermann Tilke designed the 6.003km anti-clockwise street circuit, which has 20 corners. It starts beside Azadliq Square, loops around Government House and heads west to the Maiden Tower, where it climbs past the walls of the Old City. At Turns 8 and 9 it is 7.6 metres wide, its narrowest point. Former Renault driver Jolyon Palmer calls this the notorious castle section and says accidents can easily happen there.

The lap then opens onto a 2.2km run along Neftchilar Avenue back to the start line. The circuit guide says it is the longest straight on the calendar, and cars can go three wide along it. In 2016 qualifying, Williams said its data showed Valtteri Bottas reaching 378km/h, an unofficial Formula 1 record.

[Pirelli](${PIRELLI_2026}) says the asphalt is relatively smooth and not very abrasive. The long full-throttle run cools the tyres, which raises the risk of front lock-ups under heavy braking.

## Bolts, drain covers and late drama

At the first race, Pirelli found that 90% of the rear tyres used in practice had been cut by kerb bolts that had not been drilled in deeply enough. In 2019 first practice was cancelled when George Russell hit a loose drain cover.

In 2017 Lewis Hamilton and Vettel clashed behind the Safety Car, and Daniel Ricciardo won, with Bottas second and Lance Stroll third. In 2018 Red Bull team-mates Ricciardo and Max Verstappen collided on the main straight and both retired. In 2021 a tyre failure put Verstappen into the barriers five laps from victory, and Perez won the [two-lap restart](${F1_MODERN_CLASSIC}) that followed. Qualifying in 2025 set a record with six red flags.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 Azerbaijan Grand Prix page', href: F1_RACE_PAGE },
    { label: 'Formula 1 on Baku as a modern classic', href: F1_MODERN_CLASSIC },
    {
      label: 'Formula 1 2016 European Grand Prix result',
      href: F1_2016_RESULT,
    },
    { label: 'Pirelli 2026 preview', href: PIRELLI_2026 },
    { label: 'Pirelli 2022 preview', href: PIRELLI_2022 },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
