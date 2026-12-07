import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2026/miami';
const F1_LAYOUT_2020 =
  'https://www.formula1.com/en/latest/article/changes-made-to-proposed-miami-grand-prix-track-layout.2IX538kRBvwvfPFucYwTwQ';
const F1_RESULT_2022 =
  'https://www.formula1.com/en/results/2022/races/1110/miami/race-result';
const F1_NEED_TO_KNOW =
  'https://www.formula1.com/en/latest/article/need-to-know-the-most-important-facts-stats-and-trivia-ahead-of-the-2026-miami-grand-prix.6CaXXUBmgXIxzTWv26Qc6b';
const PIRELLI_2022 =
  'https://press.pirelli.com/2022-miami-grand-prix---preview/';
const PIRELLI_2023 =
  'https://press.pirelli.com/2023-miami-grand-prix---preview-0/';
const AUTOSPORT_SURFACE =
  'https://www.autosport.com/f1/news/the-science-behind-miami-gps-innovative-f1-track-surface/10069629/';
const AUTOSPORT_RESURFACING =
  'https://www.autosport.com/f1/news/miami-plans-f1-track-resurfacing-and-new-paddock-but-no-layout-changes/10422160/';

export const miami: RaceContentPiece = {
  body: `The Miami International Autodrome runs around the Hard Rock Stadium in Miami Gardens, home of the NFL's Miami Dolphins. It is a temporary circuit, but [Formula 1's circuit guide](${F1_GUIDE}) says it was designed to have a permanent feel, and 36 layouts were simulated before the 19-corner lap was chosen. An earlier plan used Northwest 199th Street. Local residents worried about traffic, so the track was redrawn to leave that road out.

Max Verstappen won the first Miami Grand Prix in 2022, with Charles Leclerc second and Carlos Sainz third. Miami was the 11th American venue to hold a round of the world championship, and the race brought Formula 1 back to Florida for the first time since the 1959 United States Grand Prix at Sebring. Lando Norris took his first Formula 1 win here in 2024. He had extended his first stint when a mid-race Safety Car came out, and he pitted and rejoined in the lead.

## The surface

The original asphalt mixed local limerock with granite brought by train from Georgia, and [before the first race](${AUTOSPORT_SURFACE}) it was treated with high-pressure water jets to strip the surface bitumen. After problems with that surface, the organisers had Tilke lay fresh asphalt for 2023. Pirelli says the new surface has a low level of roughness and gains grip over the weekend. Tyre degradation has always been limited, so drivers usually stop once.

## The lap

The 5.412km lap has three long straights and top speeds over 350km/h. The main places to pass are under braking into Turns 11 and 17, both at the end of long straights. The triple-apex left-hander at Turns 6 to 8 is tough on the front-right tyre. Between Turns 13 and 16 the track climbs over an exit ramp and runs under flyovers, and the Turn 14-15 chicane has an uphill approach with a crest before it drops away on exit. Some drivers disliked the chicane after the first race. Tom Garfinkel, the race's managing partner, said it was built that way for safety reasons.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Formula 1 on the 2020 layout changes', href: F1_LAYOUT_2020 },
    { label: 'Formula 1 2022 race result', href: F1_RESULT_2022 },
    { label: 'Formula 1 Need to Know 2026', href: F1_NEED_TO_KNOW },
    { label: 'Pirelli 2022 preview', href: PIRELLI_2022 },
    { label: 'Pirelli 2023 preview', href: PIRELLI_2023 },
    { label: 'Autosport on the original surface', href: AUTOSPORT_SURFACE },
    { label: 'Autosport on the 2023 resurfacing', href: AUTOSPORT_RESURFACING },
  ],
  reviewedAt: '2026-12-07',
};
