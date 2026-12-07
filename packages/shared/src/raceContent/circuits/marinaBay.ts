import type { RaceContentPiece } from '../types';

const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Marina_Bay_Street_Circuit';
const F1_GUIDE = 'https://www.formula1.com/en/racing/2025/singapore';
const F1_NIGHT_RACE =
  'https://www.formula1.com/en/latest/article/fireworks-special-helmets-and-superstar-concerts-how-singapore-changed-f1-as-the-sports-first-night-race.3dXFoedtzO5KQTREFXccop';
const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-singapore-grand-prix-special-and-why-you-should-see-it.f9it2DEDEjL9ZEjvQIMRq';
const AUTOSPORT_CRASHGATE =
  'https://www.autosport.com/f1/news/crashgate-revisited-f1s-tainted-800th-race-5112111/5112111/';
const AUTOSPORT_TOUGHEST =
  'https://www.autosport.com/f1/news/why-the-singapore-grand-prix-is-f1s-toughest-race/10617249/';
const PIRELLI =
  'https://press.pirelli.com/managing-the-heat-under-the-lights-in-singapore/';

export const marinaBay: RaceContentPiece = {
  body: `Singapore joined the calendar in 2008 and held the first night race in Formula 1 history. Hermann Tilke drew the first plan for the street circuit around Marina Bay, and KBR Inc refined it. The FIA tested and approved the floodlights, and [Formula 1](${F1_NIGHT_RACE}) puts them at an average of around 3,000 lux, about four times brighter than most stadiums. Pirelli says the hard part is light reflecting off the track onto visors, which makes braking points difficult to pinpoint.

## The 2008 race

Fernando Alonso won the first race for Renault after starting 15th, with Nico Rosberg second and Lewis Hamilton third. Alonso made his first stop early, on lap 12 of 61. A lap later his team-mate Nelson Piquet Jr crashed at Turn 17 and brought out the safety car, and Alonso was up to fifth by the restart. It took nearly a year for the truth to come out: Piquet told the FIA the crash had been deliberate. [Autosport](${AUTOSPORT_CRASHGATE}) reports that Renault boss Flavio Briatore and engineering chief Pat Symonds asked Piquet to crash, and that Turn 17 was chosen because there were no cranes there to lift a car away. Briatore was banned from Formula 1 indefinitely and Symonds for five years. The result stood.

## The lap

The lap has 19 corners on public roads, and only Monaco has a slower average speed, according to [Formula 1](${F1_SPECIAL}). The surface is bumpy and many kerbs are high, so cars run a higher ride height than normal, which hurts the aerodynamics. Humidity is usually above 70%, and Pirelli notes the temperature barely drops after dark this close to the equator.

The lap had 23 corners until 2023. That year a straight of almost 400m replaced four of them to make room for redevelopment beside the bay.

In 2017 rain made Singapore the first night race run in the wet, and Sebastian Vettel, Kimi Räikkönen and Max Verstappen collided at the start and all three were out on the opening lap. Vettel is the most successful driver here, with five wins. Every Grand Prix here had at least one safety car until the 2024 race.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 on the first night race', href: F1_NIGHT_RACE },
    { label: 'Formula 1 Singapore guide', href: F1_SPECIAL },
    { label: 'Autosport on the 2008 race', href: AUTOSPORT_CRASHGATE },
    { label: 'Autosport on the toughest race', href: AUTOSPORT_TOUGHEST },
    { label: 'Pirelli 2025 preview', href: PIRELLI },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
