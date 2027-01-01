import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2025/bahrain';
const PIRELLI = 'https://press.pirelli.com/in-bahrain-with-prior-knowledge/';
const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Bahrain_International_Circuit';

export const sakhir: RaceContentPiece = {
  body: `Work began at Sakhir in December 2002, and Hermann Tilke designed the lap on what [Formula 1's circuit guide](${F1_GUIDE}) calls a blank, sandy canvas. To keep the sand off the track, the organisers sprayed an adhesive on the ground around it. Some still blows on, and Pirelli calls it a nuisance.

The first Bahrain Grand Prix, on 4 April 2004, was the first Formula 1 race held in the Middle East. Michael Schumacher won it for Ferrari, with his team-mate Rubens Barrichello second. In 2014 the first corner was named after Schumacher.

## The surface

The track is laid with graywacke aggregate shipped from the Bayston Hill quarry in Shropshire, England, the same stone used at Yas Marina. It gives plenty of grip, and [Pirelli](${PIRELLI}) says it is still very abrasive despite its age. Braking and acceleration work the tyres hard. They rarely wear out, but they do overheat, especially at the rear, and the grip they lose does not come back. In 2024 every driver stopped at least twice.

The race has run at night under floodlights since 2014. Wind and big temperature swings between sessions make the setup hard to get right.

## The lap

The current layout is 5.412km with 15 corners. Most passing happens under heavy braking into Turns 1, 4 and 11. The hardest corner is Turn 10, a tight downhill left-hander where the track slopes towards the outside.

Formula 1 has also raced on two of the circuit's other layouts. In 2010 it used the longer Endurance Circuit to mark Formula 1's 60th anniversary. In 2020 Bahrain held two races on consecutive weekends, and the second, the Sakhir Grand Prix, ran on the 3.534km Outer Circuit with just 11 corners.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Pirelli 2025 preview', href: PIRELLI },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
