import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2026/japan';
const WIKIPEDIA =
  'https://en.wikipedia.org/wiki/Suzuka_International_Racing_Course';

export const suzuka: RaceContentPiece = {
  body: `Soichiro Honda wanted a test track for his company, and in 1962 the Dutch designer John Hugenholtz drew him one. It is a figure of eight, with the back straight crossing an earlier part of the lap on a bridge. No other FIA Grade 1 track is laid out that way. The [original drawings](${F1_GUIDE}) had the track passing over and under itself three times.

Formula 1 first raced there in 1987. Nigel Mansell crashed in qualifying and was ruled out of the race, and the championship went to Nelson Piquet. As one of the last races of the season, Suzuka then decided the next four titles too: Ayrton Senna's in 1988, Alain Prost's controversial title in 1989, and Senna's again in 1990 and 1991.

## The lap

The highlights are the snaking S Curves, the two Degner corners and 130R. Degner is named after Ernst Degner, who crashed his Suzuki 50 there at the circuit's first race meeting in 1962. 130R, which leads into the final chicane, was rebuilt with two apexes after Allan McNish crashed through the fence there in 2002. The Hairpin sees overtakes and incidents.

## Since 2007

Formula 1 left for Fuji in 2007 and 2008, and Suzuka closed for a year of work before the Grand Prix returned in 2009.

In 2014 Jules Bianchi hit a recovery vehicle during the race and died of his injuries nine months later. The Dunlop curve was changed afterwards, and the organisers replaced the tractor he hit with a large crane.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
