import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2026/great-britain';
const PIRELLI =
  'https://www.formula1.com/en/latest/article/what-tyres-will-the-teams-and-drivers-have-for-the-2026-british-grand-prix.3qD9d5o8X4x3se0F7Zg5i1';
const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Silverstone_Circuit';

export const silverstone: RaceContentPiece = {
  body: `Silverstone sits on the site of RAF Silverstone, a bomber station that was in use from 1943 to 1946. In September 1947 Maurice Geoghegan and eleven other drivers held an impromptu race on the deserted airfield. Geoghegan ran over a sheep, and the race became known as the Mutton Grand Prix. The Royal Automobile Club leased the airfield in 1948 and held its first races on the runways, then moved to the perimeter road in 1949.

On 13 May 1950 Silverstone hosted the first round of the new Formula 1 World Championship. Giuseppe Farina won it in an Alfa Romeo 158 and took that year's title. King George VI and Queen Elizabeth attended, the first and only time a reigning monarch has been at a motor race in Britain.

## The lap

[Formula 1's circuit guide](${F1_GUIDE}) calls Silverstone one of the fastest tracks on the calendar, and in 2018 Lewis Hamilton compared a flat-out lap to flying a fighter jet. Maggotts and Becketts switch left and right so quickly that the car takes more than 5g of lateral force. The Hangar Straight leads into Stowe, one of the best overtaking spots.

The lap has 18 corners, 10 of them right-handers. [Pirelli](${PIRELLI}) says the left-front tyre wears most because of those right-handers, and it chose its three hardest compounds for 2026 because the track is so severe on tyres. The surface is not abrasive, and the cars and motorcycles that race there all year keep it grippy.

## How it changed

From 1952 the layout stayed largely the same for 38 years. Between the 1990 and 1991 races most of the track was redesigned to make it more technical. Maggotts, Becketts and Chapel became fast esses, and an infield section called Luffield was built. Nigel Mansell won the first race on the new layout. Ayrton Senna's McLaren ran out of fuel on the final lap, so Mansell gave him a lift back to the pits on his sidepod.

In December 2020 the pit straight was named after Lewis Hamilton, the first part of the track named after a person.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 2026 tyre preview', href: PIRELLI },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
