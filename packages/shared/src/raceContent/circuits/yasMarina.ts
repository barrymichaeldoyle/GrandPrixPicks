import type { RaceContentPiece } from '../types';

const F1_RACE_PAGE =
  'https://www.formula1.com/en/racing/2026/united-arab-emirates';
const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-abu-dhabi-grand-prix-special-and-why-you-should-see-it.2SPlcsPWUwX6RgS752fMKh';
const F1_FINALE =
  'https://www.formula1.com/en/latest/article/why-the-yas-marina-circuit-makes-for-a-great-season-finale.4z4Y9uuDhIo7V2Fl2xRFmY';
const PIRELLI = 'https://press.pirelli.com/to-abu-dhabi-for-the-grand-finale/';
const THE_RACE_CHANGES =
  'https://www.the-race.com/formula-1/full-set-of-abu-dhabi-f1-track-changes-revealed/';
const WIKIPEDIA_2025 =
  'https://en.wikipedia.org/wiki/2025_Abu_Dhabi_Grand_Prix';
const WIKIPEDIA = 'https://en.wikipedia.org/wiki/Yas_Marina_Circuit';

export const yasMarina: RaceContentPiece = {
  body: `Building began on Yas Island, just east of Abu Dhabi, in May 2007, and the Hermann Tilke design was finished by October 2009. The track passes under the W Abu Dhabi hotel.

The pit exit runs through a tunnel under the circuit before it rejoins the track. After practice for the first race, Giancarlo Fisichella said it was both very difficult and dangerous.

The track uses the same stone as Bahrain's, shipped from a quarry in Shropshire, England.

## Day into night

The first Abu Dhabi Grand Prix, in 2009, was Formula 1's first twilight race, starting as the sun began to dip. Sebastian Vettel won it for Red Bull, with Mark Webber second and Jenson Button, already champion, third. [Formula 1](${F1_SPECIAL}) says no other Grand Prix on the calendar sees the sun set while the race is running. [Pirelli](${PIRELLI}) says track conditions can change quickly as temperatures drop.

## Title deciders

Abu Dhabi closed the 2009 and 2010 seasons and every season since 2014. The drivers' championship was decided here in 2010, 2014, 2016, 2021 and 2025, and the constructors' championship in 2021 and 2024.

In 2010 four drivers arrived with a chance of the title. Vettel won after starting on pole and took his first title by four points. Fernando Alonso of Ferrari spent the race stuck behind Vitaly Petrov's Renault and finished seventh.

In 2021 Max Verstappen and Lewis Hamilton arrived level on points. Hamilton led until a crash brought out the Safety Car with five laps to go. Verstappen pitted for fresh soft tyres, racing resumed for the final lap, and Verstappen passed Hamilton into Turn 5 to win his first title.

## The 2021 layout

The circuit was reshaped for 2021 to help overtaking, after criticism that went back to its first race. [The slow chicane](${THE_RACE_CHANGES}) before the first hairpin was removed, and the hairpin, now Turn 5, was widened. Four tight corners later in the lap became one long, slightly banked corner, now Turn 9. The lap shrank from 5.554km to 5.281km, and from 21 corners to 16.`,
  sources: [
    { label: 'Formula 1 Abu Dhabi Grand Prix page', href: F1_RACE_PAGE },
    { label: 'Formula 1 on what makes the race special', href: F1_SPECIAL },
    { label: 'Formula 1 on the season finale', href: F1_FINALE },
    { label: 'Pirelli 2024 preview', href: PIRELLI },
    { label: 'The Race on the 2021 changes', href: THE_RACE_CHANGES },
    { label: 'Wikipedia on the 2025 race', href: WIKIPEDIA_2025 },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
