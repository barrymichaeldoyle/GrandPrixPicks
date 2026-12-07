import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2026/monaco';
const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-monaco-grand-prix-special-and-why-you-should-see-it.2oXLTe7OTB8EUf0VWSi5qQ';
const F1_NEED_TO_KNOW =
  'https://www.formula1.com/en/latest/article/need-to-know-the-most-important-facts-stats-and-trivia-ahead-of-the-2026-monaco-grand-prix.1dphiN7qz6fiI4sm4MaC4V';
const F1_TYRES =
  'https://www.formula1.com/en/latest/article/what-tyres-will-the-teams-and-drivers-have-for-the-2026-monaco-grand-prix.6RNlF5Skp9niWsEz6urQMr';
const F1_90_YEARS =
  'https://www.formula1.com/en/latest/article/90-years-on-why-monaco-still-retains-the-magic.OUHMG1RZHuF7lWv3m3Gpy';
const PIRELLI = 'https://press.pirelli.com/2023-monaco-grand-prix--preview/';

export const monaco: RaceContentPiece = {
  body: `The first race through the streets of Monaco was held in 1929. [Formula 1's circuit guide](${F1_GUIDE}) credits Antony Noghes, a cigarette manufacturer, who organised it with friends from the Automobile Club de Monaco. The last corner of the lap is named after him. Monaco was one of seven venues on the first World Championship calendar in 1950.

In 1955 Alberto Ascari crashed into the harbour. In 1969 Graham Hill, already known as Mr Monaco, took a record fifth win there. Ayrton Senna went on to win six times, more than anyone. He won every Monaco Grand Prix from 1987 to 1993 except 1988, when he retired from the lead on lap 66.

Sainte Devote, the first corner, takes its name from Monaco's patron saint and the chapel beside its run-off. Massenet is named after the composer Jules Massenet, whose statue stands outside the barriers, and La Rascasse after the bar at the edge of the track.

## The lap

The lap is 3.337km with 19 corners. The road is essentially the two lanes of normal traffic, with almost no run-off, and Nelson Piquet described driving it as "like riding a bicycle around your living room". [Pirelli](${F1_TYRES}) says the average speed is the lowest of the championship, with the cars slowing to around 50km/h in places.

The track opens to normal traffic every evening, so rubber struggles to build up on the racing line and the surface stays slippery. The asphalt is very smooth, so Pirelli always brings its softest tyres, and degradation is low enough that the race is traditionally a one-stop.

Overtaking is so hard that the 2003 race had no passes at all, and Pirelli says grid position counts for a great deal. Safety car periods and red flags are frequent, because contact with the barriers is likely and cars are hard to recover without interrupting the race.

Over the years some barriers have been pushed back and some corners opened up for safety. The Nouvelle Chicane after the tunnel was once marked out with straw bales.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1: what makes Monaco special', href: F1_SPECIAL },
    { label: 'Formula 1 Need to Know, 2026', href: F1_NEED_TO_KNOW },
    { label: 'Formula 1 tyre preview, quoting Pirelli, 2026', href: F1_TYRES },
    { label: 'Formula 1: 90 years on', href: F1_90_YEARS },
    { label: 'Pirelli 2023 preview', href: PIRELLI },
  ],
  reviewedAt: '2026-12-07',
};
