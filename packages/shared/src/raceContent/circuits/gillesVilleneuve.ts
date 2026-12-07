import type { RaceContentPiece } from '../types';

const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Circuit_Gilles_Villeneuve';
const F1_GUIDE =
  'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-circuit-gilles-villeneuve.5RUqO9YE80jmCiuODWNX9g';
const F1_FEATURE =
  'https://www.formula1.com/en/latest/article/what-makes-the-canadian-grand-prix-special-and-why-you-should-see-it.2UUd1w4v0JrhufeZtpxyHg';
const F1_NEED_TO_KNOW =
  'https://www.formula1.com/en/latest/article/need-to-know-the-most-important-facts-stats-and-trivia-ahead-of-2026-canadian-grand-prix.5mxhs5HB0dFrvjaz7sbBGR';
const PIRELLI =
  'https://press.pirelli.com/formula-1-heads-for-montreal-with-its-overtaking-and-changeable-weather/';

export const gillesVilleneuve: RaceContentPiece = {
  body: `The circuit runs on Notre Dame Island, a man-made island in the St Lawrence River that was built for the Expo 67 World's Fair. Once the Expo and the 1976 Summer Olympics had gone, the island's roads were turned into a race track. The Canadian Grand Prix had alternated between Mosport Park in Ontario and Mont-Tremblant in Quebec since 1967, and it moved to the Circuit Île Notre-Dame in 1978. Gilles Villeneuve won that first race, his first Formula 1 win. He was killed in qualifying for the 1982 Belgian Grand Prix at Zolder, and the track was renamed after him later that year.

The track runs through parkland under overhanging trees, and groundhogs from the island have been known to wander onto it during the race weekend.

## The lap

[Formula 1's circuit guide](${F1_GUIDE}) describes a low-downforce lap of flat-out straights, tight chicanes and a heavy stop for the hairpin. The lap is 4.361km with 14 corners, and [Pirelli](${PIRELLI}) calls it a stop and go track that needs stability under braking and good traction. Pirelli says the best chance to pass has always been the braking zone at the end of the straight back to the start. The wall on the outside of the final chicane is known as the Wall of Champions, because three world champions, Damon Hill, Michael Schumacher and Jacques Villeneuve, all crashed into it during the 1999 race.

The track is used for racing only on the Grand Prix weekend. It was completely resurfaced in 2024, and Pirelli says the new surface kept the low abrasiveness and low grip the track has always had. Lap times come down quickly, from one day to the next and within each session.

## Rain

Pirelli counts Montreal among the races most often affected by rain. In 2011 a long red flag for torrential rain helped make the race the longest Grand Prix ever by time, at four hours, four minutes and 39 seconds. Jenson Button was last on lap 37 and won it for McLaren.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 Canadian Grand Prix feature', href: F1_FEATURE },
    { label: 'Formula 1 2026 Need to Know', href: F1_NEED_TO_KNOW },
    { label: 'Pirelli 2025 preview', href: PIRELLI },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
