import type { RaceContentPiece } from '../types';

const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Hungaroring';
const F1_RACE_PAGE = 'https://www.formula1.com/en/racing/2026/hungary';
const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-hungarian-grand-prix-special-and-why-you-should-see-it.1wNTj6pnNraoYJdzZSZXSv';
const F1_MAGYAR_MOMENTS =
  'https://www.formula1.com/en/latest/article/top-10-magic-magyar-moments-40-years-of-the-hungarian-grand-prix.67hEfrq2cqrUcIlJm7chch';
const F1_NEED_TO_KNOW_2026 =
  'https://www.formula1.com/en/latest/article/need-to-know-the-most-important-facts-stats-and-trivia-ahead-of-the-2026-hungarian-grand-prix.5Zhle8vMBDwzt2OSoCgk4d.5Zhle8vMBDwzt2OSoCgk4d';
const F1_TYRES_2026 =
  'https://www.formula1.com/en/latest/article/what-tyres-will-the-teams-and-drivers-have-for-the-2026-hungarian-grand-prix.RikSxOCPXMkPloK0RRmqQ';
const F1_REDEVELOPMENT =
  'https://www.formula1.com/en/latest/article/hungarorings-redevelopment-continues-with-amazing-transformation-ahead-of.2BSWRWfuboKed0dTkwRXdW';
const THE_RACE =
  'https://www.the-race.com/formula-1/why-i-love-the-hungaroring/';
const AUTOSPORT_RENOVATION =
  'https://www.autosport.com/f1/news/f1-hungarian-gp-set-to-take-place-at-renovated-hungaroring/10734745/';

export const hungaroring: RaceContentPiece = {
  body: `The Hungaroring hosted its first Grand Prix in 1986, the first Formula 1 event held behind the Iron Curtain. The Hungarian government considered reviving the old Népliget park circuit in Budapest before deciding to build a new one. Work began in 1985, and the track was ready to race nine months later.

Nelson Piquet won that first race in a Williams. He took the lead by passing Ayrton Senna's Lotus around the outside into Turn 1, catching a big slide in the corner.

## The lap

[Pirelli](${F1_TYRES_2026}) says the Hungaroring is often compared to a kart track because it is short and twisty. The 4.381km lap has 14 corners, some of them 180 degrees, and only one real straight, the start-finish straight. [Formula 1](${F1_SPECIAL}) says it has been dubbed Monaco without the walls. Former Renault driver Jolyon Palmer says the exit of the final corner, Turn 14, is the one chance to set up a pass into Turn 1, or failing that into Turn 2.

Pirelli says grip is among the lowest of the season and the older sections of asphalt are rough. It says track temperatures there are typically the highest of the year. The track is rarely used outside the Grand Prix and sits on sandy soil, so it is usually dusty, and it does not always get faster over the weekend the way most tracks do.

Passing is hard, and some of the passes that did happen are famous. In 1989 Nigel Mansell started his Ferrari 12th. Senna, leading in a McLaren, hesitated while lapping Stefan Johansson's Onyx at Turn 3, and Mansell passed both cars in one move to take the lead and win. Several drivers won their first Grand Prix here: Damon Hill in 1993, Fernando Alonso in 2003, Jenson Button in 2006, Esteban Ocon in 2021 and Oscar Piastri in 2024.

## The rebuild

The paddock building, media centre and main grandstand have been rebuilt. [Autosport](${AUTOSPORT_RENOVATION}) reported that the new paddock has 40 garages, 36 for teams and four for technical services. Two tunnels link the paddock to a covered grandstand for 10,000 spectators. The building's exterior was finished for the 40th Hungarian Grand Prix in 2025. For 2026, Pirelli says Turns 1 and 12 were resurfaced, after work on the pit lane and starting grid the year before.`,
  sources: [
    { label: 'Formula 1 Hungarian Grand Prix page', href: F1_RACE_PAGE },
    { label: 'Formula 1 on what makes Hungary special', href: F1_SPECIAL },
    { label: 'Formula 1 top 10 Hungarian moments', href: F1_MAGYAR_MOMENTS },
    { label: 'Formula 1 2026 need to know', href: F1_NEED_TO_KNOW_2026 },
    { label: 'Formula 1 2026 tyre preview', href: F1_TYRES_2026 },
    { label: 'Formula 1 on the redevelopment', href: F1_REDEVELOPMENT },
    { label: 'The Race on the Hungaroring', href: THE_RACE },
    { label: 'Autosport on the renovation', href: AUTOSPORT_RENOVATION },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
