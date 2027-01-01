import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2025/saudi-arabia';
const PIRELLI = 'https://press.pirelli.com/a-softer-approach-for-jeddah/';
const THE_RACE =
  'https://www.the-race.com/formula-1/further-jeddah-f1-changes-unveiled-after-driver-criticism/';
const F1_CHANGES =
  'https://www.formula1.com/en/latest/article/jeddah-corniche-circuit-announce-track-changes-ahead-of-2023-saudi-arabian.4iSwb5mSelxb07fA5W706f';

export const jeddah: RaceContentPiece = {
  body: `The Jeddah Corniche Circuit runs along the Corniche, a 30km resort strip on the Red Sea coast. It is a temporary street circuit with some permanent sections, designed by the Tilke company with Formula 1's own motorsport team, who began by looking for layouts on Google Earth. Like Bahrain and Abu Dhabi, it races under floodlights.

## Fast and twisty

[Formula 1's circuit guide](${F1_GUIDE}) puts average speeds at around 250km/h, quicker than Silverstone and second only to Monza, and calls it the fastest street circuit Formula 1 has raced on. The 6.174km lap also has 27 corners, more than any other track on the calendar, many of them quick sweeps along the waterfront. Drivers spend around 80% of it at full throttle.

It is not an easy place to pass, because there are no heavy braking zones, [Pirelli](${PIRELLI}) says. The surface is not very abrasive, but the corners put a lot of load through the tyres. One stop was the usual strategy in each of the first four races. The track is rarely used, so it starts the weekend dirty and graining can show up in early practice before the support races clean it up.

## Changes since the first race

The first Saudi Arabian Grand Prix was in December 2021, and the second came less than four months later. Some sightlines through the fast sweeps were opened up in between, but there was little time to do more, and drivers complained. Sergio Perez called it "the most dangerous place in the calendar". [Bigger changes](${F1_CHANGES}) followed for 2023. The wall on the inside of Turn 14 moved back 7.5 metres and the one at Turn 20 moved back 5 metres, steel kerbs were swapped for bevelled ones at six corners, and the Turn 22-23 esses were tightened to slow the cars by about 50km/h.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Pirelli 2025 preview', href: PIRELLI },
    { label: 'The Race', href: THE_RACE },
    { label: 'Formula 1 on the 2023 changes', href: F1_CHANGES },
  ],
  reviewedAt: '2026-12-07',
};
