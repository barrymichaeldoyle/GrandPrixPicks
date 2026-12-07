import type { RaceContentPiece } from '../types';

const F1_RACE_PAGE = 'https://www.formula1.com/en/racing/2026/brazil';
const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-sao-paulo-grand-prix-special-and-why-you-should-see-it.2mLPl7nTaeXh0H0Dhs03VU';
const MERCEDES_CORNERS =
  'https://www.mercedesamgf1.com/news/how-the-interlagos-corners-got-their-names';
const F1_HISTORY =
  'https://www.formulaonehistory.com/circuits/autodromo-jose-carlos-pace/';
const GRANDPRIX_1995 =
  'https://www.grandprix.com/news/what-you-may-not-know-about-interlagos.html';
const PIRELLI_LEGENDARY =
  'https://www.pirelli.com/global/en-ww/race/racingspot/formula-1/f1-gp-a-legendary-brazil-54041/';
const PIRELLI_2025 =
  'https://press.pirelli.com/harder-compounds-for-the-sao-paulo-sprint-weekend/';
const F1TECHNICAL_2025 = 'https://www.f1technical.net/news/27985';

export const interlagos: RaceContentPiece = {
  body: `Interlagos means "between lakes" in Portuguese. The circuit takes the name of its São Paulo neighbourhood, which sits between two artificial lakes, Guarapiranga and Billings. The track opened on 12 May 1940.

Formula 1 held its first world championship race there in 1973. Brazilian drivers won the first three: Emerson Fittipaldi in 1973 and 1974, then Carlos Pace in 1975. Pace died in a plane crash in 1977, and in 1985 the circuit was renamed Autódromo José Carlos Pace in his honour.

The Brazilian Grand Prix spent most of the 1980s in Rio de Janeiro. Interlagos was renovated and shortened, and Formula 1 came back in 1990. Ayrton Senna, who was born in São Paulo, won at home in 1991 and again in 1993.

## The lap

The lap runs anticlockwise and opens on a banked half oval. Between 1957 and 1990 the track could be run as a giant oval. Drivers brake for Turn 1 and the [Senna S](${MERCEDES_CORNERS}), then drop to Turn 4 and a twisting infield with tricky changes of camber. The lap ends with a climb through the banked final turn.

[Pirelli](${PIRELLI_2025}) says the track is bumpy because it was built on relatively unstable ground. The whole circuit was resurfaced for 2024, and for 2025 the organisers redid large parts of the first and third sectors. They also cut extra drainage channels into the track after several drivers aquaplaned in the wet 2024 race.

## Rain and title deciders

Pirelli says the weather here can be very variable, with a risk of frequent rain. The race moved to the end of the season in 2004, and several championships have been decided at Interlagos since. In 2008 Felipe Massa won his home race for Ferrari. Then, in late rain on the final lap, Lewis Hamilton passed Timo Glock's Toyota at Junção to take the fifth place he needed and win the title by a single point. In 2012 Sebastian Vettel dropped to last on the opening lap and [recovered to sixth](${F1_SPECIAL}), enough to take the title ahead of Fernando Alonso.`,
  sources: [
    { label: 'Formula 1 São Paulo Grand Prix page', href: F1_RACE_PAGE },
    { label: 'Formula 1 on what makes the race special', href: F1_SPECIAL },
    {
      label: 'Mercedes on the Interlagos corner names',
      href: MERCEDES_CORNERS,
    },
    { label: 'Formula One History circuit profile', href: F1_HISTORY },
    { label: 'GrandPrix.com 1995 circuit history', href: GRANDPRIX_1995 },
    { label: 'Pirelli circuit feature', href: PIRELLI_LEGENDARY },
    { label: 'Pirelli 2025 preview', href: PIRELLI_2025 },
    { label: 'F1technical on the 2025 track changes', href: F1TECHNICAL_2025 },
  ],
  reviewedAt: '2026-12-07',
};
