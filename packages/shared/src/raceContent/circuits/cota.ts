import type { RaceContentPiece } from '../types';

const F1_RACE_PAGE = 'https://www.formula1.com/en/racing/2026/united-states';
const F1_GUIDE =
  'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-node-to-know-about-the-circuit-of-the-americas.3OjhBbugiQRmN4FnlpBtBc';
const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-united-states-grand-prix-special-and-why-you-should-see-it.4dK0sR3U2UxSvUVEf7JAaA';
const PIRELLI =
  'https://press.pirelli.com/a-texas-rodeo-with-a-jump-in-compounds/';
const MOTORSPORT_2019 =
  'https://www.motorsport.com/f1/news/cota-austin-winter-repairs-bumps/4591945/';
const THE_RACE_2022 =
  'https://www.the-race.com/formula-1/cota-fixing-bumps-after-f1-and-motogp-controversy/';
const AUTOSPORT_2023 =
  'https://www.autosport.com/f1/news/fia-tweaks-track-limits-ahead-of-f1-us-gp-after-teams-and-driver-complaints/10535870/';
const MOTORSPORT_2024 =
  'https://www.motorsport.com/f1/news/resurfaced-austin-adds-fake-gravel-grass-and-more-cameras-to-help-with-track-limits/10661196/';

export const cota: RaceContentPiece = {
  body: `Mario Andretti, the 1978 World Champion, opened the Circuit of the Americas in October 2012. Hermann Tilke designed it with the American firm HKS, and Formula 1's circuit guide calls it the first purpose-built F1 venue in the United States. Its first race was the first United States Grand Prix since 2007 at Indianapolis. Lewis Hamilton won it for McLaren, with Sebastian Vettel second for Red Bull, 0.675s behind. Hamilton has won five times in Austin, and he clinched his 2015 and 2019 titles there.

## The lap

The lap runs anticlockwise over 5.513km and 20 corners. From pole it is 250m to the braking point for Turn 1, at the top of a steep climb with a blind apex. The corner is wide enough to give drivers a choice of lines at the start. [Pirelli](${PIRELLI}) says the circuit has a 41 metre change in elevation, most noticeable on that climb.

Several corners echo other circuits. Turns 3 to 6 resemble Silverstone's Maggotts and Becketts, and Turns 12 to 15 take their cue from the stadium section at Hockenheim. [Formula 1](${F1_SPECIAL}) says the two sections ask opposite things of a car: the esses need rhythm, while the stadium section needs heavy braking and a clean exit from slow corners. Pirelli says tyre wear is mainly thermal and depends on the air temperature, which can still be high in Texas in October.

## Bumps and track limits

In 2019 circuit boss Bobby Epstein said a flood in 2015 had washed out the ground around pipes under the track, causing it to heave. Ahead of 2022 the circuit repaved Turns 2 to 10 and 12 to 16. Pirelli says a partial resurface in 2024 made the track smoother and less bumpy.

At the 2023 race weekend, Max Verstappen had his fastest Q3 time deleted for running wide at Turn 19. Overnight the FIA widened the white line at Turns 9, 12 and 19. For 2024 the asphalt verges inside Turns 6, 13, 14 and 15 were [narrowed and turfed](${MOTORSPORT_2024}), and resin-bound gravel replaced the asphalt run-off at the exit of Turn 11.`,
  sources: [
    { label: 'Formula 1 United States Grand Prix page', href: F1_RACE_PAGE },
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 on what makes the race special', href: F1_SPECIAL },
    { label: 'Pirelli 2025 preview', href: PIRELLI },
    { label: 'Motorsport.com on the 2019 repairs', href: MOTORSPORT_2019 },
    { label: 'The Race on the 2022 resurfacing', href: THE_RACE_2022 },
    { label: 'Autosport on the 2023 track limits', href: AUTOSPORT_2023 },
    { label: 'Motorsport.com on the 2024 changes', href: MOTORSPORT_2024 },
  ],
  reviewedAt: '2026-12-07',
};
