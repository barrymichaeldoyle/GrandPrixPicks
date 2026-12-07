import type { RaceContentPiece } from '../types';

const F1_RACE_PAGE = 'https://www.formula1.com/en/racing/2020/turkey';
const F1_RACE_PAGE_2021 = 'https://www.formula1.com/en/racing/2021/turkey';
const F1_RACE_PAGE_2027 = 'https://www.formula1.com/en/racing/2027/turkey';
const F1_RETURN =
  'https://www.formula1.com/en/latest/article/formula-1-returns-to-turkeys-istanbul-park-from-2027-as-part-of-new-five-year-agreement.1I7OZGeDPoC6Vysv3iqadY';
const F1_TURN_8 =
  'https://www.formula1.com/en/latest/article/turkeys-turn-8-taking-on-one-of-the-most-challenging-corners-in-f1.N4iqF6KjTuWPCfpDBJgEu';
const F1_FP1_2020 =
  'https://www.formula1.com/en/latest/article/fp1-verstappen-quickest-as-drivers-struggle-with-slippery-track-in-first.7D7yuLOI7uh3Hz51GdItIo';
const F1_FRIDAY_2020 =
  'https://www.formula1.com/en/latest/article/friday-pace-analysis-why-a-two-week-old-track-surface-is-spicing-things-up.6xtHfTulrobUmrwGl4XmuL';
const F1_RACE_2020 =
  'https://www.formula1.com/en/latest/article/hamilton-seals-historic-7th-title-with-peerless-wet-weather-victory-in.4wK1atemiXDvWXQxOknL4J';
const PIRELLI_2020_PREVIEW =
  'https://press.pirelli.com/2020-turkish-grand-prix--preview/';
const PIRELLI_2020_RACE =
  'https://press.pirelli.com/2020-turkish-grand-prix--race/';
const PIRELLI_2021_PREVIEW =
  'https://press.pirelli.com/2021-turkish-grand-prix---preview/';
const THE_RACE =
  'https://www.the-race.com/formula-1/lost-f1-gem-back-on-the-calendar-from-2027/';

const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Istanbul_Park';

export const istanbulPark: RaceContentPiece = {
  body: `Work on Istanbul Park began in 2003 at Akfirat, about an hour's drive east of Istanbul. The Hermann Tilke design cost $40 million and was ready in August 2005. The first Turkish Grand Prix followed on 21 August 2005, and Kimi Raikkonen won it for McLaren. Felipe Massa won the next three for Ferrari, from 2006 to 2008, and no driver has won more races at Istanbul Park. The circuit held seven Grands Prix between 2005 and 2011, then left the calendar after running into financial difficulties.

## The lap

[Pirelli](${PIRELLI_2020_PREVIEW}) calls Istanbul Park one of Tilke's finest designs. The approach to Turn 1 drops steeply before the track climbs again, and the back straight has an uphill kink nicknamed Faux Rouge, after Eau Rouge at Spa.

The best-known corner is Turn 8, a fast, bumpy left-hander that runs downhill over three apexes. The lap runs anticlockwise, so Turn 8 loads the drivers' necks on the opposite side to most circuits. It is 640 metres long, about 12 percent of the lap, and cars enter it at over 260km/h. In 2011 cars took about 8.5 seconds to get through it, with g-force peaking at 5G. [Formula 1's feature on Turn 8](${F1_TURN_8}) says that missing an early apex is likely to compromise the rest of the lap.

## The 2020 return

Formula 1 came back in 2020, when Covid forced changes to the calendar. The track had been re-laid only a few weeks earlier. With no support races to put rubber down, the new surface had almost no grip. Max Verstappen said it was like driving on ice.

Lance Stroll took his first pole position. Every car except the two Williams started the race on full wet tyres. Lewis Hamilton won after starting sixth, with Sergio Perez second and Sebastian Vettel third. Hamilton stopped only once and ran the last 50 laps on one set of intermediates. The win sealed his seventh drivers' title, equalling Michael Schumacher's record.

Before the 2021 race the surface was cleaned with a [high-pressure water jet](${PIRELLI_2021_PREVIEW}) to give it more grip. Valtteri Bottas won that race for Mercedes, with Max Verstappen second and Sergio Perez third.`,
  sources: [
    { label: 'Formula 1 Turkish Grand Prix 2020 page', href: F1_RACE_PAGE },
    {
      label: 'Formula 1 Turkish Grand Prix 2021 page',
      href: F1_RACE_PAGE_2021,
    },
    {
      label: 'Formula 1 Turkish Grand Prix 2027 page',
      href: F1_RACE_PAGE_2027,
    },
    { label: 'Formula 1 on the 2027 return', href: F1_RETURN },
    { label: 'Formula 1 feature on Turn 8', href: F1_TURN_8 },
    { label: 'Formula 1 2020 first practice report', href: F1_FP1_2020 },
    { label: 'Formula 1 2020 Friday analysis', href: F1_FRIDAY_2020 },
    { label: 'Formula 1 2020 race report', href: F1_RACE_2020 },
    { label: 'Pirelli 2020 preview', href: PIRELLI_2020_PREVIEW },
    { label: 'Pirelli 2020 race report', href: PIRELLI_2020_RACE },
    { label: 'Pirelli 2021 preview', href: PIRELLI_2021_PREVIEW },
    { label: 'The Race on Istanbul Park', href: THE_RACE },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
