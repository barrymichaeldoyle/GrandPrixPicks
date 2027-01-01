import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2026/australia';
const F1_CHANGES =
  'https://www.formula1.com/en/latest/article/ive-very-confident-its-going-to-be-good-ricciardo-pleased-to-play-part-in.4Tania0kIFczLPxio4VVPq';
const F1_CANCELLED =
  'https://www.formula1.com/en/latest/article/australian-grand-prix-off-in-2021.395AJGygKsmWueNXHiZRUU';
const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Albert_Park_Circuit';

export const albertPark: RaceContentPiece = {
  body: `The lap uses public roads around Albert Park Lake, mainly Aughtie Drive and Lakeside Drive, and cuts through the Lakeside Stadium car park. The fences, bridges and grandstands go up about three months before the race and are gone within nine weeks of it.

Melbourne signed its deal in 1993 and held its first Grand Prix at the start of 1996, four months after Adelaide's last. In that first Melbourne race, Martin Brundle's Jordan launched off the back of Johnny Herbert's Sauber at Turn 3.

## The lap

As a temporary track it is bumpy, and often slippery early in the weekend until rubber goes down. [Formula 1's circuit guide](${F1_GUIDE}) says drivers need a car that responds quickly when they turn in, because they have to throw it into several of the corners. It is also one of the faster tracks on the calendar: Lando Norris's pole lap in 2025 averaged well over 250km/h.

## The 2022 layout

Before the race planned for November 2021, the circuit was resurfaced for the first time, seven corners were changed and the Turn 9-10 chicane was removed. Daniel Ricciardo was one of the drivers consulted. He said the narrow sections and fast fourth- and fifth-gear corners made it hard to follow another car, and that [the changes](${F1_CHANGES}) would widen some corners at the apex and give cars a long slipstream out of Turn 6. The 2021 race was then cancelled, so the new layout had to wait until 2022.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 on the layout changes', href: F1_CHANGES },
    { label: 'Formula 1 on the 2021 cancellation', href: F1_CANCELLED },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
