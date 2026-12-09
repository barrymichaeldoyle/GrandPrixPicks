/**
 * The 2027 Formula 1 driver line-up, seat by seat.
 *
 * Hand-maintained reference data, in the same spirit as `/f1-2027-calendar`:
 * nothing here comes from the game's own tables, because a seat for next
 * season is not a fact this backend holds. Every row therefore has to survive
 * being read months later, which is why a seat carries a `status` the reader
 * can act on rather than a yes/no, and why `note` says what the status is
 * based on instead of asserting an outcome.
 *
 * When a seat is announced: move it to `signed`, rewrite the note to name the
 * announcement and its date, and
 * bump `LINE_UP_2027_REVIEWED_AT` in `reviewedDates.ts`. The reviewed date is the page's
 * honesty stamp and the sitemap's `lastmod`; a data edit without it tells a
 * crawler nothing changed.
 */

/**
 * How firm a seat is.
 *
 * Three states, because that is how many distinctions a reader can act on:
 * the team has said so, a deal is expected from reporting or contract terms, or
 * there is no 2027 paperwork at all. "Out of contract" is deliberately not
 * called "open": a driver without a deal can still be kept, as Alonso was by
 * Aston Martin, so the label says what is missing rather than who is out.
 */
type SeatStatus = 'signed' | 'expected' | 'out-of-contract';

type Seat = {
  /** The driver holding or contesting the seat, as they are billed on a grid. */
  driver: string;
  /** The three-letter code the timing screens use, matching `TEAMMATE_PAIRINGS_2027`. */
  code: string;
  /** ISO 3166-1 alpha-2, for the flag beside the name. */
  nationality: string;
  status: SeatStatus;
  /** What the status rests on. One sentence, dated where a date exists. */
  note: string;
};

export type TeamLineUp = {
  /** Matches a key in `TEAM_COLORS`, so the colour bar needs no second list. */
  team: string;
  /**
   * Final 2026 constructors' position (`/f1-standings`, 7 December 2026). The
   * page orders the teams by it; it is not shown.
   */
  finish2026: number;
  seats: [Seat, Seat];
};

/**
 * Stored alphabetically by team, so a seat edit is easy to find. The page shows
 * the teams in their 2026 constructors' order ({@link lineUpByFinish2026}),
 * which no longer moves: in-season a championship order went stale every
 * Sunday, but 2026 is finished.
 */
export const LINE_UP_2027: TeamLineUp[] = [
  {
    team: 'Alpine',
    finish2026: 6,
    seats: [
      {
        driver: 'Pierre Gasly',
        code: 'GAS',
        nationality: 'FR',
        status: 'signed',
        note: 'Under contract to the end of 2028.',
      },
      {
        driver: 'Franco Colapinto',
        code: 'COL',
        nationality: 'AR',
        status: 'signed',
        note: 'Extended on 27 August 2026, which made Alpine the first team with both 2027 seats announced.',
      },
    ],
  },
  {
    team: 'Aston Martin',
    finish2026: 10,
    seats: [
      {
        driver: 'Lance Stroll',
        code: 'STR',
        nationality: 'CA',
        status: 'signed',
        note: 'Extended his contract on 29 September 2026, the Tuesday of the Bahrain Grand Prix week.',
      },
      {
        driver: 'Fernando Alonso',
        code: 'ALO',
        nationality: 'ES',
        status: 'signed',
        note: 'Confirmed in the same announcement, having extended his contract on 29 September 2026.',
      },
    ],
  },
  {
    team: 'Audi',
    finish2026: 8,
    seats: [
      {
        driver: 'Nico Hulkenberg',
        code: 'HUL',
        nationality: 'DE',
        status: 'signed',
        note: 'Audi team principal Mattia Binotto said on 24 September 2026 that he is contracted for 2027, under the multi-year deal he signed in 2024.',
      },
      {
        driver: 'Gabriel Bortoleto',
        code: 'BOR',
        nationality: 'BR',
        status: 'signed',
        note: 'Says his contract covers 2027 and the years after it, with no performance clauses in it.',
      },
    ],
  },
  {
    team: 'Cadillac',
    finish2026: 11,
    seats: [
      {
        driver: 'Sergio Perez',
        code: 'PER',
        nationality: 'MX',
        status: 'signed',
        note: "Signed a multi-year deal for the team's first season, covering 2027.",
      },
      {
        driver: 'Valtteri Bottas',
        code: 'BOT',
        nationality: 'FI',
        status: 'signed',
        note: 'Signed alongside Perez on the same multi-year terms.',
      },
    ],
  },
  {
    team: 'Ferrari',
    finish2026: 2,
    seats: [
      {
        driver: 'Charles Leclerc',
        code: 'LEC',
        nationality: 'MC',
        status: 'signed',
        note: 'Under contract well beyond 2027.',
      },
      {
        driver: 'Lewis Hamilton',
        code: 'HAM',
        nationality: 'GB',
        status: 'signed',
        note: 'Said in Canada in June 2026 that his deal runs to at least the end of 2027.',
      },
    ],
  },
  {
    team: 'Haas',
    finish2026: 7,
    seats: [
      {
        driver: 'Oliver Bearman',
        code: 'BEA',
        nationality: 'GB',
        status: 'signed',
        note: 'Haas announced on 26 November 2026, the Thursday of the Qatar Grand Prix, that he stays for a third season.',
      },
      {
        driver: 'Rafael Câmara',
        code: 'CAM',
        nationality: 'BR',
        status: 'signed',
        note: 'Haas announced a multi-year deal on 14 October 2026, replacing Esteban Ocon. He raced the last four rounds of 2026 in Ocon’s place.',
      },
    ],
  },
  {
    team: 'McLaren',
    finish2026: 4,
    seats: [
      {
        driver: 'Lando Norris',
        code: 'NOR',
        nationality: 'GB',
        status: 'signed',
        note: 'Extended on 29 August 2026 to at least the end of 2030, with an option beyond that.',
      },
      {
        driver: 'Oscar Piastri',
        code: 'PIA',
        nationality: 'AU',
        status: 'signed',
        note: 'Under contract to the end of 2028.',
      },
    ],
  },
  {
    team: 'Mercedes',
    finish2026: 1,
    seats: [
      {
        driver: 'George Russell',
        code: 'RUS',
        nationality: 'GB',
        status: 'signed',
        note: 'Said in June 2026 that he will "100%" race for Mercedes in 2027. Toto Wolff said at the Austrian Grand Prix that the team does not want to change its line-up.',
      },
      {
        driver: 'Kimi Antonelli',
        code: 'ANT',
        nationality: 'IT',
        status: 'signed',
        note: 'Wolff said in Austria that he is "very happy with the two of them", and Mercedes has told PlanetF1 its line-up stays for 2027. The team has issued no press release.',
      },
    ],
  },
  {
    team: 'Racing Bulls',
    finish2026: 5,
    seats: [
      {
        driver: 'Liam Lawson',
        code: 'LAW',
        nationality: 'NZ',
        status: 'signed',
        note: 'Extended his contract on 12 November 2026, when Racing Bulls confirmed an unchanged line-up.',
      },
      {
        driver: 'Arvid Lindblad',
        code: 'LIN',
        nationality: 'GB',
        status: 'signed',
        note: 'Confirmed in the same announcement, having extended his contract on 12 November 2026.',
      },
    ],
  },
  {
    team: 'Red Bull Racing',
    finish2026: 3,
    seats: [
      {
        driver: 'Max Verstappen',
        code: 'VER',
        nationality: 'NL',
        status: 'signed',
        note: 'Extended to the end of 2030 on 20 August 2026, four days before his home race.',
      },
      {
        driver: 'Isack Hadjar',
        code: 'HAD',
        nationality: 'FR',
        status: 'signed',
        note: 'Extended on 23 September 2026, the week he returned from his wrist injury in Baku.',
      },
    ],
  },
  {
    team: 'Williams',
    finish2026: 9,
    seats: [
      {
        driver: 'Alex Albon',
        code: 'ALB',
        nationality: 'TH',
        status: 'signed',
        note: 'Confirmed for 2027 on the eve of the Dutch Grand Prix.',
      },
      {
        driver: 'Carlos Sainz',
        code: 'SAI',
        nationality: 'ES',
        status: 'signed',
        note: 'Confirmed in the same announcement, ending the Audi rumours around him.',
      },
    ],
  },
];

export type SeatCounts = Record<SeatStatus, number>;

/** How many of the 22 seats sit in each state. Derived, never written down. */
export function countSeats(lineUp: TeamLineUp[] = LINE_UP_2027): SeatCounts {
  const counts: SeatCounts = { signed: 0, expected: 0, 'out-of-contract': 0 };
  for (const { seats } of lineUp) {
    for (const seat of seats) {
      counts[seat.status] += 1;
    }
  }
  return counts;
}

/** Total seats on the grid, from the data rather than from the number 22. */
export function totalSeats(lineUp: TeamLineUp[] = LINE_UP_2027): number {
  return lineUp.length * 2;
}

/** The teams in their final 2026 constructors' order, champions first. */
export function lineUpByFinish2026(
  lineUp: TeamLineUp[] = LINE_UP_2027,
): TeamLineUp[] {
  return [...lineUp].sort((a, b) => a.finish2026 - b.finish2026);
}
