import type { RaceContentPiece } from '../types';

const F1_RACE_PAGE_2025 = 'https://www.formula1.com/en/racing/2025/qatar';
const F1_RACE_PAGE = 'https://www.formula1.com/en/racing/2026/qatar';
const F1_GUIDE =
  'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-lusail-international-circuit.5QWk6JkgFRrObe3OR2mROI';
const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-qatar-grand-prix-special-and-why-you-should-see-it.2zZj0wc7e1CHMuZNMnvBX4';
const F1_HUB =
  'https://www.formula1.com/en/latest/article/qatars-motorsport-evolution-the-sports-hub-with-an-f1-showpiece.3FdUaq1rMWCpNXmXvbAHHl';
const PIRELLI_PREVIEW =
  'https://press.pirelli.com/another-desert-this-time-in-doha/';
const PIRELLI_LIMIT =
  'https://press.pirelli.com/a-maximum-of-25-laps-per-tyre-set-in-qatar/';
const AUTOSPORT_LIMIT =
  'https://www.autosport.com/f1/news/pirelli-reintroduces-stint-limit-for-f1-qatar-gp/10875958/';
const AUTOSPORT_HEAT =
  'https://www.autosport.com/f1/news/fia-promises-driver-action-in-wake-of-extreme-qatar-gp/10531093/';

export const lusail: RaceContentPiece = {
  body: `The Lusail International Circuit was built on the outskirts of Doha for Qatar's first MotoGP race in 2004, and it was finished in just over a year. In 2008 it held MotoGP's first full night race. Formula 1 arrived in 2021, and Lewis Hamilton won the first Qatar Grand Prix for Mercedes after starting on pole, with Max Verstappen second and Fernando Alonso third for Alpine. There was no race in 2022, while Qatar hosted the FIFA World Cup. Formula 1 returned in 2023 at the start of a 10-year deal.

## The lap

The lap is 5.419km with 16 corners, and the main straight is more than a kilometre long. The circuit was designed for motorcycles, so medium and high speed corners dominate. The best chance to pass is under braking into Turn 1. [Formula 1](${F1_SPECIAL}) singles out Turns 12 to 14, three right-hand apexes taken almost flat out, and compares them to Turn 8 at Istanbul Park run in reverse. Sand blows onto the track from the desert, and Pirelli says patches of artificial grass around the circuit are there to stop it.

## Tyres and heat

[Pirelli](${PIRELLI_LIMIT}) calls Lusail very demanding on tyres for energy, thermal stress and wear. In 2023, running over some of the kerbs again and again cut small tears in the tyre sidewalls, and Autosport says stints were limited to 18 laps. The pyramid kerbs were then modified and strips of gravel added around them, and the problem did not return in 2024. That year several tyres, especially the left front, reached their maximum wear, so for 2025 each set was limited to 25 laps.

The 2023 race was also run in extreme heat and humidity. [Autosport](${AUTOSPORT_HEAT}) reported that Logan Sargeant retired with heatstroke and Esteban Ocon was sick in his helmet. Lance Stroll said he passed out several times. From 2024 the race moved to late November, when it is cooler, but Pirelli says the humidity and the heat left over from the day still make the cockpit very demanding at night.`,
  sources: [
    { label: 'Formula 1 2025 Qatar Grand Prix page', href: F1_RACE_PAGE_2025 },
    { label: 'Formula 1 2026 Qatar Grand Prix page', href: F1_RACE_PAGE },
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 on what makes Qatar special', href: F1_SPECIAL },
    { label: 'Formula 1 on Qatar as a motorsport hub', href: F1_HUB },
    { label: 'Pirelli 2025 preview', href: PIRELLI_PREVIEW },
    { label: 'Pirelli on the 2025 stint limit', href: PIRELLI_LIMIT },
    { label: 'Autosport on the 2026 stint limit', href: AUTOSPORT_LIMIT },
    { label: 'Autosport on the 2023 heat', href: AUTOSPORT_HEAT },
  ],
  reviewedAt: '2026-12-07',
};
