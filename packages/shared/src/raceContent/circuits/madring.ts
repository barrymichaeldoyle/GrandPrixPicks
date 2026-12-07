import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2026/spain';
const F1_RESULT =
  'https://www.formula1.com/en/results/2026/races/1294/spain/race-result';
const F1_REPORT =
  'https://www.formula1.com/en/latest/article/antonelli-clinches-victory-over-verstappen-and-norris-in-spanish-gp.644ZZfPzRPEaUh2JBHcB9';
const PIRELLI =
  'https://press.pirelli.com/the-madring-makes-its-world-championship-debut-with-the-challenge-of-the-monumental/';
const THE_RACE_MONUMENTAL =
  'https://www.the-race.com/formula-1/madrid-f1-track-spanish-gp-standout-corner-la-monumental-our-verdict/';
const THE_RACE_OVERTAKING =
  'https://www.the-race.com/formula-1/madring-f1-spanish-gp-circuit-three-changes-planned-2027/';
const PLANETF1_F3 =
  'https://www.planetf1.com/news/madring-spanish-grand-prix-2026-red-flags';
const MOTOR_SPORT =
  'https://www.motorsportmagazine.com/articles/single-seaters/f1/the-worst-f1-race-of-2026-why-madring-got-it-so-wrong/';
const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Madring';

export const madring: RaceContentPiece = {
  body: `Formula 1 last raced in Madrid at Jarama, which held nine Spanish Grands Prix between 1968 and 1981. In January 2024 Formula 1 announced that the Spanish Grand Prix would move to the IFEMA exhibition centre in Madrid from 2026 to 2035. Jarno Zaffelli designed the new track, and in March 2025 the organisers named it the Madring, from "Madrid" and "ring".

## The lap

[Formula 1's circuit guide](${F1_GUIDE}) compares the Madring's mix of public roads and private land to Miami. The lap has 22 corners and passes through two tunnels under an elevated motorway. A very fast first sector leads into medium and low-speed corners, and Pirelli compares the 90-degree corners near the end of the lap to Baku. The highest point is Turn 7, about 700 metres above sea level, reached by an 8% climb from Turn 6. Turn 2, the lowest point, is 26 metres below it.

## La Monumental

Turn 12, La Monumental, is banked at 24%, roughly 13.5 degrees. [The Race](${THE_RACE_MONUMENTAL}) says that was the steepest the circuit was allowed. Formula 1's circuit guide calls it the longest banked turn on the calendar, and [Pirelli](${PIRELLI}) says the corner generates the highest vertical load of the season. The first design ran cars downhill from Turns 8 and 9 straight into the banking. The entry speeds would have been too high, so the Turn 10 and 11 chicane was added to slow them. The exit is blind: a dip leaves drivers facing a wall of asphalt before they drop to Turn 13, a sharp 90-degree left.

## The first race

Kimi Antonelli won the first Grand Prix at the Madring for Mercedes on 13 September 2026, with Max Verstappen second and Lando Norris third. Overtaking proved very hard. The Turn 5 and 6 chicane was the likeliest passing place, but its entry is curved and tight, a shape chosen for safety because a tunnel follows the exit. Motor Sport called the race possibly the worst of the 2026 season. Before Formula 1 arrived, two days of Formula 3 testing had brought 19 red flags, 11 of them for cars hitting the barriers.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 2026 race result', href: F1_RESULT },
    { label: 'Formula 1 2026 race report', href: F1_REPORT },
    { label: 'Pirelli 2026 preview', href: PIRELLI },
    { label: 'The Race on La Monumental', href: THE_RACE_MONUMENTAL },
    { label: 'The Race on overtaking', href: THE_RACE_OVERTAKING },
    { label: 'PlanetF1 on Formula 3 testing', href: PLANETF1_F3 },
    { label: 'Motor Sport on the first race', href: MOTOR_SPORT },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
