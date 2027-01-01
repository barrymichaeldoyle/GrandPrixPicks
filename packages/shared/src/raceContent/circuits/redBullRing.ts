import type { RaceContentPiece } from '../types';

const F1_GUIDE =
  'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-red-bull-ring.76j6twpa7Be26Prj6fO90F';
const F1_RACE_PAGE = 'https://www.formula1.com/en/racing/2026/austria';
const F1_TRACK_LIMITS =
  'https://www.formula1.com/en/latest/article/explained-how-key-changes-to-the-red-bull-ring-look-to-avoid-last-years.2ubjMYkbT3HHpwuEJ7PoHw';
const F1_TYRES_2026 =
  'https://www.formula1.com/en/latest/article/what-tyres-will-the-teams-and-drivers-have-for-the-2026-austrian-grand-prix.2bhUStvp9xxGLpN2gvTeib';
const PIRELLI = 'https://press.pirelli.com/no-rest-for-the-tyres-at-spielberg/';
const THE_RACE_GRAVEL =
  'https://www.the-race.com/formula-1/fia-calls-for-red-bull-ring-change-as-it-reviews-race-result/';
const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Red_Bull_Ring';

export const redBullRing: RaceContentPiece = {
  body: `The Österreichring replaced the Zeltweg airfield circuit in 1969 and hosted the Austrian Grand Prix from 1970 to 1987. Its Bosch Kurve was a banked, downhill right-hander of 180 degrees with almost no run-off. Niki Lauda won there in 1984. He is still the only Austrian driver to win his home Grand Prix.

Hermann Tilke rebuilt the circuit on the same site in 1995 and 1996. The lap shrank from 5.942km to 4.326km, and three tight right-handers replaced fast sweeping corners to create overtaking chances. The mobile phone company A1 paid for much of the work, so the track became the A1-Ring. Jacques Villeneuve won its first Grand Prix in 1997. In the same race Jean Alesi crashed when his Benetton rode up over Eddie Irvine's Ferrari.

Red Bull co-founder Dietrich Mateschitz bought the circuit in 2004, and its grandstands and pit buildings were demolished. It reopened as the Red Bull Ring in May 2011, and Formula 1 returned in 2014.

## The lap

[Formula 1's circuit guide](${F1_GUIDE}) says the first half suits a powerful car, with three straights linked by two uphill right-handers. The second half runs downhill through quick corners, including the Rindt right-hander, named after Jochen Rindt, Austria's first world champion. In 2023 [Pirelli](${PIRELLI}) said the Red Bull Ring had the shortest lap time on the calendar, at just over a minute, and that only Spa-Francorchamps had a bigger change in elevation. Pirelli says the asphalt is several years old and rough enough to heat the tyres, and that heat is the main reason they lose grip.

## Track limits

Turns 9 and 10 used to have an asphalt verge behind the exit kerbs, with almost the same grip as the track. At the 2023 race the FIA had more than 1,200 potential track limits violations to review, and hours after the finish it handed eight drivers 12 more penalties. The FIA had recommended gravel there, but MotoGP also races at the Red Bull Ring, and tracks that host bikes tend to avoid gravel traps. For 2024 a [2.5 metre gravel strip](${F1_TRACK_LIMITS}) went in behind the kerbs at both exits.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 Austrian Grand Prix page', href: F1_RACE_PAGE },
    { label: 'Formula 1 track limits explainer', href: F1_TRACK_LIMITS },
    { label: 'Formula 1 2026 tyre preview', href: F1_TYRES_2026 },
    { label: 'Pirelli 2023 preview', href: PIRELLI },
    { label: 'The Race on the gravel trap', href: THE_RACE_GRAVEL },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
