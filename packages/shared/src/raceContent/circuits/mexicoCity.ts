import type { RaceContentPiece } from '../types';

const F1_RACE_PAGE = 'https://www.formula1.com/en/racing/2026/mexico';
const F1_GUIDE =
  'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-autodromo-hermanos-rodriguez.4D4Jzu2UDBia3HHmFa50zv';
const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-mexico-city-grand-prix-special-and-why-you-should-see-it.6iNeVi1UmeeUQuA0a6yvEI';
const F1_FIESTA =
  'https://www.formula1.com/en/latest/article/how-the-mexico-city-grand-prix-became-formula-1s-ultimate-fiesta.6pheuHLRusNVvyXOPOD63S';
const F1_RISK =
  'https://www.formula1.com/en/latest/article/the-risk-perspective-how-f1-drivers-engineers-and-strategists-tackle-the-mexico-city-grand-prix.B8P8xr5i1sPDgQOmL7hzs';
const PIRELLI =
  'https://press.pirelli.com/once-again-a-skip-in-compounds-for-the-mexico-city-weekend/';

export const mexicoCity: RaceContentPiece = {
  body: `The Autódromo Hermanos Rodríguez was built in 1959 on the internal roads of the Magdalena Mixiuhca sports park, just east of central Mexico City. The father of the racing brothers Ricardo and Pedro Rodríguez urged Mexico's president to build it. Formula 1 cars first raced there in 1962, in a non-championship event. The Mexican Grand Prix became a championship race in 1963, and Jim Clark won it.

The circuit was later renamed after the brothers. In 1961 Ricardo became the youngest driver to race for Ferrari, at 19, a record that stood for more than 60 years. He died in a crash at home in 1962. Pedro won the 1967 South African Grand Prix, Mexico's first Formula 1 Grand Prix win, and died in an accident during a race in West Germany in 1971. The Grand Prix later dropped off the calendar over safety concerns. It returned in 2015.

## Thin air

The circuit sits more than 2km above sea level, and [Formula 1](${F1_FIESTA}) calls it the highest track on the calendar. The thin air cuts the downforce a car can make, so teams run their highest-downforce settings and the cars still feel short of grip. The brakes and power unit cool less well, and the turbo has to work harder to feed the engine. More cooling means more drag, so teams open the bodywork only as far as they need to.

The thin air also helps top speed. Oscar Piastri reached 363km/h in 2025 on the main straight, which [Pirelli](${PIRELLI}) says is over 1.2km long. From pole it is 830m to the braking point for Turn 1.

## The stadium

The original lap ended with the Peraltada, a fast, banked 180 degree corner onto the main straight. In the early 1990s the Foro Sol baseball stadium was built in its path. Since 2015 the lap has turned off before the Peraltada and run through the stadium, from Turn 12 to Turn 16, across what is usually the baseball diamond. It then rejoins half of the old corner at Turn 17, which is named after Nigel Mansell. The podium ceremony is held in the stadium.`,
  sources: [
    { label: 'Formula 1 Mexico City Grand Prix page', href: F1_RACE_PAGE },
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 on what makes the race special', href: F1_SPECIAL },
    { label: 'Formula 1 on the Mexico City fiesta', href: F1_FIESTA },
    { label: 'Formula 1 Risk Perspective', href: F1_RISK },
    { label: 'Pirelli 2025 preview', href: PIRELLI },
  ],
  reviewedAt: '2026-12-07',
};
