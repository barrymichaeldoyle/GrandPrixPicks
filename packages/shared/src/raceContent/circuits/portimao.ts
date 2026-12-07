import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2021/portugal';
const F1_RETURN =
  'https://www.formula1.com/en/latest/article/formula-1-to-return-to-portugal-in-2027-and-2028.6kRRgAnvEoGiOkJMkzp1Cr';
const F1_STATS_2020 =
  'https://www.formula1.com/en/latest/article/portuguese-gp-facts-and-stats-hamiltons-win-tally-matches-prost-and-sennas.527sO8DzcWWqoAcGa1enT6';
const FIA_2020 =
  'https://www.fia.com/news/f1-hamilton-wins-portugal-make-history-92nd-career-victory';
const PIRELLI_2020 =
  'https://press.pirelli.com/2020-portugal-grand-prix---preview/';
const PIRELLI_2021 =
  'https://press.pirelli.com/2021-portugal-grand-prix--preview/';

export const portimao: RaceContentPiece = {
  body: `The Algarve International Circuit sits half an hour outside the port city of Portimão. It was built in seven months, cost €195 million and opened in the autumn of 2008. Formula 1 teams tested there that winter. Portugal had held Grands Prix at Porto, Monsanto and Estoril, but none since 1996. Portimão brought the race back at short notice in 2020, when Covid-19 forced Formula 1 to rewrite its calendar.

## Two races

Lewis Hamilton won the 2020 race, with Valtteri Bottas second and Max Verstappen third. It was Hamilton's 92nd win, which took him past Michael Schumacher's all-time record. [Formula 1's race stats](${F1_STATS_2020}) noted it was the second time the wins record had been broken in Portugal: Alain Prost passed Jackie Stewart's 27 wins at Estoril in 1987. Hamilton won again in 2021, with Verstappen second and Bottas third.

## The lap

The 4.653km lap has 15 corners and a long straight. [Formula 1's circuit guide](${F1_GUIDE}) compares its elevation changes with Austin, and the lap ends with a plunge down to Galp, the long final right-hander onto the pit straight. Pirelli says most of the corners are blind. Portimão corner is a double-apex right-hander that Pirelli likens to Acque Minerali at Imola. The track is up to 14 metres wide, which allows different lines and helps overtaking, and the circuit guide calls Turn 1 an overtaking hotspot.

The whole track was resurfaced a few weeks before the 2020 race, and the new asphalt gave surprisingly little grip. The race ran in cool, windy conditions with occasional light rain, and [Pirelli](${PIRELLI_2021}) says getting the harder compounds into their working windows was an important theme. On the slippery opening laps Carlos Sainz passed both Mercedes to lead for McLaren.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 2027 return announcement', href: F1_RETURN },
    { label: 'Formula 1 2020 facts and stats', href: F1_STATS_2020 },
    { label: 'FIA 2020 race report', href: FIA_2020 },
    { label: 'Pirelli 2020 preview', href: PIRELLI_2020 },
    { label: 'Pirelli 2021 preview', href: PIRELLI_2021 },
  ],
  reviewedAt: '2026-12-07',
};
