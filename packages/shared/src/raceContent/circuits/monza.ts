import type { RaceContentPiece } from '../types';

const F1_GUIDE =
  'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-autodromo-nazionale-monza.51PKqBRlxNs0fzLWQzsnd0';
const F1_RACE_PAGE = 'https://www.formula1.com/en/racing/2026/italy';
const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-italian-grand-prix-special-and-why-you-should-see-it.iAdwIYmBJXcxJQlnKgGfw';
const F1_DID_YOU_KNOW =
  'https://www.formula1.com/en/latest/article/the-italian-grand-prix-did-you-know-.12zbRsRdzLygIjM41RNBh0';
const PIRELLI =
  'https://press.pirelli.com/pirelli-headlines-italian-grand-prix-weekend-at-monza/';
const MONZA_HISTORY = 'https://www.monzanet.it/en/history/';

const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Wolfgang_von_Trips';

export const monza: RaceContentPiece = {
  body: `Monza was built in 110 days in 1922. [Formula 1's circuit guide](${F1_GUIDE}) says it was the world's third purpose-built race track, after Brooklands and Indianapolis. Vincenzo Lancia and Felice Nazzaro laid the first stone in February, but work was stopped almost at once to protect the landscape, and the plan for 14km of track was cut back to 10km. The circuit opened on 3 September 1922. A week later Pietro Bordino won the Italian Grand Prix there in a Fiat 804.

Formula 1 has raced at Monza every year since 1950 except 1980, when the Italian Grand Prix moved to Imola. Ferrari has won the race 20 times, more than any other team. After the race, fans fill the main straight beneath the podium.

## The banking

The [circuit's own history](${MONZA_HISTORY}) says the original layout joined a 5.5km road course to a 4.5km high-speed oval with two banked curves. In 1955 a new oval was built on reinforced concrete, with banking that reached a gradient of 80 per cent at the top, and joined to the road course for a 10km lap. The same works built the Parabolica, now called the Curva Alboreto after Michele Alboreto.

The Italian Grand Prix used the full layout in 1955, 1956, 1960 and 1961. The 1961 race, in which the Ferrari driver Wolfgang von Trips and eleven spectators were killed, ended the banking's use for Grand Prix cars. The banking still stands. On the way to the Variante Ascari the cars pass under it, where it crosses the track on a bridge.

## The lap

Cars are on full throttle for 80% of the lap and reach top speed on the 1.1km start and finish straight. At the Variante del Rettifilo chicane they brake from around 350km/h to 70km/h, and the chicane is one of the best places to overtake. [Pirelli](${PIRELLI}) says teams usually run a low-downforce setup that favours top speed. In 2025 qualifying Max Verstappen averaged 264.682km/h, which the circuit guide calls the fastest average speed lap in Formula 1 history. The track was completely resurfaced in 2024 with a relatively smooth asphalt.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 Italian Grand Prix page', href: F1_RACE_PAGE },
    { label: 'Formula 1 on the Italian Grand Prix', href: F1_SPECIAL },
    { label: 'Formula 1 Italian Grand Prix facts', href: F1_DID_YOU_KNOW },
    { label: 'Pirelli 2026 preview', href: PIRELLI },
    { label: 'Autodromo Nazionale Monza history', href: MONZA_HISTORY },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
