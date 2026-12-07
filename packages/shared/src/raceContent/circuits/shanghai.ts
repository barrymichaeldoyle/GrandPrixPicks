import type { RaceContentPiece } from '../types';

const F1_GUIDE = 'https://www.formula1.com/en/racing/2026/china';
const F1_CIRCUIT_ARTICLE =
  'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-shanghai-international.1b0f0ghbsPMRsHJoHTt6eB';
const F1_SPECIAL =
  'https://www.formula1.com/en/latest/article/what-makes-the-chinese-grand-prix-special-and-why-you-should-see-it.2ZtmBEq7he6mhkKB1L8HOu';
const TREMAYNE =
  'https://www.formula1.com/en/latest/article/tremayne-remembering-the-first-chinese-grand-prix-20-years-on-from-f1s-first.6zoWnky5lh3l3ONiDEQVMH';
const PIRELLI_2025 =
  'https://press.pirelli.com/a-chinese-weekend-that-presents-many-challenges-as-well-as-something-new/';
const PIRELLI_2026 =
  'https://press.pirelli.com/the-first-sprint-of-the-season-in-shanghai/';

const WIKIPEDIA =
  'https://en.wikipedia.org/wiki/Shanghai_International_Circuit';

export const shanghai: RaceContentPiece = {
  body: `The Shanghai International Circuit was built on marshland in the Jiading District of Shanghai, on a site chosen in April 2003, to a design by Hermann Tilke. From the air, the layout is meant to look like the Chinese character shang, which [Formula 1's circuit guide](${F1_GUIDE}) translates as upwards.

The first Chinese Grand Prix, in 2004, was one of two new races that season, alongside Bahrain. Rubens Barrichello won for Ferrari, with Jenson Button second and Kimi Raikkonen third. [David Tremayne](${TREMAYNE}) recalls that the three raced each other for all 56 laps and finished 1.469 seconds apart.

Shanghai held the 2005 season finale. In 2006 Michael Schumacher started sixth there in damp conditions and won, the 91st and final victory of his career. The race stayed near the end of the calendar until 2009, when it moved forward to become one of the opening rounds. It hosted Formula 1's 1000th Grand Prix in 2019. The Covid-19 pandemic then kept the race off the calendar from 2020 to 2023, and it returned in 2024.

## The lap

The lap opens with the ever-tightening Turns 1 and 2, an almost 360 degree turn that Jolyon Palmer says feels never-ending from the cockpit. The fast S formed by Turns 7 and 8 pulls high g-forces and is a favourite with drivers. Another long right-hander leads onto the back straight, and Palmer names it as one reason the circuit is so hard on the left-front tyre.

That back straight runs 1.2km from Turn 13 to Turn 14, one of the longest on the calendar, and ends in a big braking zone for a tight hairpin. It is the best place to overtake. The other is Turn 6, where Daniel Ricciardo passed Valtteri Bottas on his way to winning in 2018.

## The surface

The track and pit lane were resurfaced in August 2024. [Pirelli](${PIRELLI_2026}) says the new asphalt added a lot of grip and cut lap times, but the smoother surface caused graining in 2025, mostly on the front tyres.`,
  sources: [
    { label: 'Formula 1 circuit guide', href: F1_GUIDE },
    {
      label: 'Formula 1 Shanghai circuit guide article',
      href: F1_CIRCUIT_ARTICLE,
    },
    {
      label: 'Formula 1, what makes the Chinese Grand Prix special',
      href: F1_SPECIAL,
    },
    {
      label: 'Formula 1, David Tremayne on the first Chinese Grand Prix',
      href: TREMAYNE,
    },
    { label: 'Pirelli 2025 preview', href: PIRELLI_2025 },
    { label: 'Pirelli 2026 preview', href: PIRELLI_2026 },
    { label: 'Wikipedia', href: WIKIPEDIA },
  ],
  reviewedAt: '2026-12-07',
};
