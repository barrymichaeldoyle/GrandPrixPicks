import { createFileRoute, Link } from '@tanstack/react-router';
import { CalendarClock, ChevronRight, Flag } from 'lucide-react';

import { displayTeamName } from '@/lib/display';
import {
  HAAS_2027_CONTENDERS,
  LINE_UP_2027,
  type Seat,
  SEAT_STATUS_LABELS,
  type SeatStatus,
  countSeats,
  totalSeats,
} from '@/lib/lineUp2027';
import {
  LINE_UP_2027_REVIEWED_AT,
  LINE_UP_2027_REVIEWED_LABEL,
} from '@/lib/reviewedDates';
import { setStaticContentCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { breadcrumbSchema, pageMeta, siteConfig } from '@/lib/site';
import { FALLBACK_TEAM_COLOR, TEAM_COLORS } from '@/lib/teamColors';
import { PicksCallToAction } from '@/components/PicksCallToAction/PicksCallToAction';

/**
 * Who is driving what in 2027, with a status on every seat.
 *
 * The sibling of `/f1-2027-calendar`, which became a round list when the FIA
 * ratified the dates on 16 September 2026. This page earns its place by being
 * honest about what is settled and what is not, rather than filling 22 rows
 * with plausible names. Every seat therefore carries a status and the reason
 * for it, and any seat still out of contract is given space at the top rather
 * than buried in alphabetical order.
 *
 * All the facts live in `@/lib/lineUp2027`, which is where a re-check happens.
 * This file only decides how they are shown.
 */

// "Confirmed seats" because the page took 0 clicks from 266 impressions at
// position 10.8 in October 2026: the bare title did not say what it answers.
const PAGE_TITLE = 'F1 2027 Driver Line-Up: Confirmed Seats | Grand Prix Picks';
const PAGE_DESCRIPTION =
  'Every 2027 F1 seat, team by team. Haas confirmed Oliver Bearman on 26 November 2026, the last of the 22 seats to be settled.';

const FAQS = [
  {
    question: 'Is the 2027 F1 driver line-up confirmed?',
    answer:
      'Yes. Racing Bulls confirmed Liam Lawson and Arvid Lindblad on 12 November 2026, and Haas confirmed Oliver Bearman on 26 November, the last seat outstanding.',
  },
  {
    question: 'Which 2027 F1 seats are still unconfirmed?',
    answer:
      'None. Mercedes is the only team without a press release, but Toto Wolff has said George Russell and Kimi Antonelli stay.',
  },
  {
    question: 'Who replaced Esteban Ocon at Haas?',
    answer:
      'Rafael Câmara. Haas announced a multi-year deal for 2027 on 14 October 2026, then gave him Ocon’s seat early, from the 2026 São Paulo Grand Prix. He partners Oliver Bearman.',
  },
  {
    question: 'Is Rafael Câmara driving in F1 in 2027?',
    answer:
      'Yes. Haas signed him on a multi-year deal on 14 October 2026, replacing Esteban Ocon alongside Oliver Bearman.',
  },
  {
    question: 'When will Haas announce its 2027 driver line-up?',
    answer:
      'It has. Haas announced Rafael Câmara on 14 October 2026, on a multi-year deal, and a new deal for Oliver Bearman on 26 November.',
  },
  {
    question: 'Is Fernando Alonso racing in 2027?',
    answer:
      'Yes. Aston Martin confirmed on 29 September 2026 that he and Lance Stroll have both extended their contracts.',
  },
  {
    question: 'Who is Max Verstappen driving for in 2027?',
    answer:
      'Red Bull. He signed an extension to the end of 2030 on 20 August 2026.',
  },
  {
    question: 'Are Mercedes keeping George Russell and Kimi Antonelli?',
    answer:
      'Yes. Toto Wolff said at the Austrian Grand Prix in June 2026 that the team does not want to change its line-up, and Mercedes has told PlanetF1 it stays for 2027. The team has issued no press release.',
  },
  {
    question: 'How many teams are on the 2027 grid?',
    answer: 'Eleven, the same as 2026, when Cadillac joined.',
  },
] as const;

export const Route = createFileRoute('/f1-2027-driver-line-up')({
  loader: setStaticContentCacheHeaders,
  component: F1LineUp2027Page,
  head: () => {
    const meta = pageMeta({
      title: PAGE_TITLE,
      description: PAGE_DESCRIPTION,
      path: '/f1-2027-driver-line-up',
      image: `${siteConfig.url}/og/2027-line-up`,
      imageAlt: 'F1 2027 driver line-up, seat by seat',
    });
    return {
      ...meta,
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'WebPage',
                '@id': `${siteConfig.url}/f1-2027-driver-line-up#page`,
                url: `${siteConfig.url}/f1-2027-driver-line-up`,
                name: 'F1 2027 Driver Line-Up',
                description: PAGE_DESCRIPTION,
                inLanguage: 'en',
                // The reviewed stamp the reader sees, in the form a crawler
                // reads. Both come from the data file, so a seat edit without
                // a date bump cannot quietly claim freshness here either.
                dateModified: LINE_UP_2027_REVIEWED_AT,
                isPartOf: { '@id': `${siteConfig.url}/#app` },
              },
              {
                '@type': 'FAQPage',
                '@id': `${siteConfig.url}/f1-2027-driver-line-up#faq`,
                mainEntity: FAQS.map((faq) => ({
                  '@type': 'Question',
                  name: faq.question,
                  acceptedAnswer: { '@type': 'Answer', text: faq.answer },
                })),
              },
              breadcrumbSchema('/f1-2027-driver-line-up', [
                {
                  name: '2027 driver line-up',
                  path: '/f1-2027-driver-line-up',
                },
              ]),
            ],
          }),
        },
      ],
    };
  },
});

function teamColor(team: string): string {
  return TEAM_COLORS[team] ?? FALLBACK_TEAM_COLOR;
}

/**
 * The status pill.
 *
 * Colour is never the only signal: each pill says its status in words, so the
 * three states survive a greyscale print, a colourblind reader and a screen
 * reader without a second mechanism.
 */
const STATUS_CLASSES: Record<SeatStatus, string> = {
  signed: 'border-accent/40 bg-accent/10 text-accent',
  expected: 'border-border bg-surface-muted/50 text-text-muted',
  'out-of-contract': 'border-warning/35 bg-warning-muted/40 text-warning',
};

function StatusPill({ status }: { status: SeatStatus }) {
  return (
    <span
      className={`inline-flex w-fit shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_CLASSES[status]}`}
    >
      {SEAT_STATUS_LABELS[status]}
    </span>
  );
}

/**
 * One seat.
 *
 * No colour bar of its own: the team heading directly above already carries
 * the livery, and repeating it twice per team turns a 3px accent into a
 * pattern.
 */
function SeatRow({ seat }: { seat: Seat }) {
  return (
    <tr className="border-t border-border/70">
      <th
        scope="row"
        className="px-3 py-3 text-left align-top font-medium text-text sm:px-4"
      >
        {seat.driver}
        {/* The status folds under the name on phones, where a third column
            would squeeze the note to two words a line. */}
        <span className="mt-1.5 block sm:hidden">
          <StatusPill status={seat.status} />
        </span>
      </th>
      <td className="hidden px-4 py-3 align-top sm:table-cell">
        <StatusPill status={seat.status} />
      </td>
      <td className="gpp-reading-meta px-3 py-3 align-top text-text-muted sm:px-4">
        {seat.note}
      </td>
    </tr>
  );
}

function F1LineUp2027Page() {
  const counts = countSeats();
  const total = totalSeats();
  const unsettled = LINE_UP_2027.flatMap((entry) =>
    entry.seats
      .filter((seat) => seat.status === 'out-of-contract')
      .map((seat) => ({ ...seat, team: entry.team })),
  );

  return (
    <div className="min-h-full bg-page">
      <div className="mx-auto max-w-(--page-max) px-4 py-6 sm:py-8">
        <header className="max-w-4xl">
          <h1 className="font-title text-3xl font-semibold text-text sm:text-4xl">
            The 2027 F1 driver line-up
          </h1>
          <p className="gpp-label mt-3 text-text-muted">
            Last reviewed {LINE_UP_2027_REVIEWED_LABEL}
          </p>
          <p className="gpp-reading-copy mt-4 text-text-muted">
            {counts.signed === total
              ? `All ${total} seats are settled for 2027.`
              : `${counts.signed} of the ${total} seats have been announced for 2027. Another ${counts.expected} are expected from reported agreements or contract terms, with formal announcements still pending.`}
          </p>
        </header>

        {unsettled.length > 0 && (
          <section aria-labelledby="still-open" className="mt-10 sm:mt-12">
            <h2
              id="still-open"
              className="font-title text-2xl font-semibold text-text sm:text-3xl"
            >
              The seats still to be decided
            </h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2">
              {unsettled.map((seat) => (
                <li
                  key={seat.driver}
                  className="rounded-xl border border-border bg-surface p-5"
                >
                  <p className="gpp-label text-text-muted">
                    {displayTeamName(seat.team)}
                  </p>
                  <p className="font-title mt-1.5 text-xl font-semibold text-text">
                    {seat.driver}
                  </p>
                  <p className="gpp-reading-meta mt-3 text-text-muted">
                    {seat.note}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="haas-fight" className="mt-12 sm:mt-16">
          <h2
            id="haas-fight"
            className="font-title text-2xl font-semibold text-text sm:text-3xl"
          >
            Câmara replaces Ocon at Haas
          </h2>
          <p className="gpp-reading-copy mt-3 max-w-3xl text-text-muted">
            Haas announced on 14 October 2026 that Rafael Câmara has signed a
            multi-year deal for 2027, replacing Esteban Ocon alongside Oliver
            Bearman. Câmara is 21 and comes through the Ferrari Driver Academy,
            the same pathway Bearman took to this team. He was leading Formula 2
            when he gave up its last two rounds to race for Haas in Qatar and
            Abu Dhabi, and finished the championship third.{' '}
            <a
              className="text-link underline decoration-border underline-offset-4 hover:decoration-current"
              href="https://www.haasf1team.com/news/rafael-camara-confirmed-tgr-haas-f1-team-2027"
              target="_blank"
              rel="noreferrer"
            >
              Haas confirms Câmara for 2027
            </a>
            .{' '}
            <a
              className="text-link underline decoration-border underline-offset-4 hover:decoration-current"
              href="https://www.formula1.com/en/latest/article/ferrari-junior-rafael-camara-promoted-to-f1-with-haas-for-2027.1RSxvnFaLu8Hd3JD2ppFsz"
              target="_blank"
              rel="noreferrer"
            >
              Formula 1 on Câmara’s Haas deal
            </a>
            .{' '}
            <a
              className="text-link underline decoration-border underline-offset-4 hover:decoration-current"
              href="https://grandepremio.com/en/f1/haas-confirms-rafael-camara-for-qatar-and-abu-dhabi-as-brazilian-sacrifices-f2-title-bid/"
              target="_blank"
              rel="noreferrer"
            >
              Câmara races for Haas in Qatar and Abu Dhabi
            </a>
            .{' '}
            <a
              className="text-link underline decoration-border underline-offset-4 hover:decoration-current"
              href="https://racingnews365.com/final-2026-fia-formula-2-championship-standings-after-abu-dhabi-title-decider"
              target="_blank"
              rel="noreferrer"
            >
              Final 2026 Formula 2 standings
            </a>
            .
          </p>
          <p className="gpp-reading-copy mt-4 max-w-3xl text-text-muted">
            Esteban Ocon announced on 30 September 2026 that he would leave Haas
            at the end of the season, and Haas confirmed it. Ayao Komatsu had
            put the contest on the record on 4 September: five drivers, Ocon
            among them, and a choice he said would be settled on speed rather
            than on what a driver brings with him. Haas then dropped Ocon during
            the Mexico City Grand Prix weekend, and Câmara raced the last four
            rounds of 2026 in his place, from São Paulo.{' '}
            <a
              className="text-link underline decoration-border underline-offset-4 hover:decoration-current"
              href="https://www.formula1.com/en/latest/article/ocon-confirms-he-will-leave-haas-at-end-of-2026-season.cJjg9W9Om5ZW6Mn9GZ75v"
              target="_blank"
              rel="noreferrer"
            >
              Ocon confirms he will leave Haas
            </a>
            .{' '}
            <a
              className="text-link underline decoration-border underline-offset-4 hover:decoration-current"
              href="https://www.haasf1team.com/news/team-statement-driver-update-0"
              target="_blank"
              rel="noreferrer"
            >
              Haas replaces Ocon with Câmara from São Paulo
            </a>
            .
          </p>
          <p className="gpp-reading-copy mt-4 max-w-3xl text-text-muted">
            RacingNews365 reported on 11 October that Câmara and Jack Doohan
            were the final two after testing. McLaren announced on 19 October
            that Leonardo Fornaroli races its WEC Hypercar in 2027 and stays its
            Formula 1 reserve. The names below are the other drivers Haas
            considered.{' '}
            <a
              className="text-link underline decoration-border underline-offset-4 hover:decoration-current"
              href="https://racingnews365.com/haas-finalise-new-f1-driver-line-up-with-esteban-ocon-replacement-chosen"
              target="_blank"
              rel="noreferrer"
            >
              RacingNews365 on the Haas shortlist
            </a>
            .{' '}
            <a
              className="text-link underline decoration-border underline-offset-4 hover:decoration-current"
              href="https://www.mclaren.com/racing/endurance/2026/leonardo-fornaroli-joins-mclaren-hypercar-team/"
              target="_blank"
              rel="noreferrer"
            >
              McLaren confirms Fornaroli for its Hypercar team
            </a>
            .
          </p>
          <ol className="mt-6 border-t border-border">
            {HAAS_2027_CONTENDERS.map((contender, index) => (
              <li
                key={contender.driver}
                className="flex gap-4 border-b border-border py-4 sm:py-5"
              >
                <span
                  aria-hidden
                  className="gpp-mono shrink-0 pt-0.5 text-sm font-semibold text-text-muted"
                >
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-text">
                    {contender.driver}
                  </span>
                  <span className="gpp-reading-meta mt-1 block text-text-muted">
                    {contender.claim}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <p className="gpp-reading-meta mt-4 text-text-muted">
            <Link
              to="/f1-team-mate-battles"
              className="font-medium text-accent underline-offset-2 hover:underline"
            >
              Ocon and Bearman's season head to head
            </Link>{' '}
            covers their last year together.{' '}
            <Link
              to="/guides/$guideSlug"
              params={{ guideSlug: 'f1-2027-haas-second-seat' }}
              className="font-medium text-accent underline-offset-2 hover:underline"
            >
              The 2027 Haas seat guide
            </Link>{' '}
            has each driver&rsquo;s record from the original shortlist.
          </p>
        </section>

        <section aria-labelledby="team-by-team" className="mt-12 sm:mt-16">
          <h2
            id="team-by-team"
            className="font-title text-2xl font-semibold text-text sm:text-3xl"
          >
            Every team, seat by seat
          </h2>
          {/*
            One table for all 22 seats rather than eleven cards. The teams are
            row groups, which is what they are: a reader comparing Haas with
            Aston Martin should be reading down one set of columns, and eleven
            bordered boxes each holding two rows turns the border into the
            loudest thing on the page.
          */}
          <div className="mt-6 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[20rem] border-collapse text-sm sm:min-w-[40rem]">
              <caption className="sr-only">
                Every 2027 Formula 1 seat by team, with how firm each one is and
                what that rests on.
              </caption>
              <thead>
                <tr className="bg-surface-muted/50 text-left text-xs font-semibold text-text-muted">
                  <th scope="col" className="px-3 py-2.5 sm:px-4">
                    Driver
                  </th>
                  <th scope="col" className="hidden px-4 py-2.5 sm:table-cell">
                    2027
                  </th>
                  <th scope="col" className="px-3 py-2.5 sm:px-4">
                    Where it stands
                  </th>
                </tr>
              </thead>
              {LINE_UP_2027.map((entry) => (
                <tbody key={entry.team}>
                  <tr>
                    <th
                      scope="colgroup"
                      colSpan={3}
                      className="relative border-t border-border bg-surface-muted/20 px-3 py-2.5 text-left font-semibold text-text sm:px-4"
                    >
                      {/* Flush to the table's own edge rather than indented
                          beside the name: the livery is the group's marker,
                          and at 3px it has to be somewhere the eye can run
                          down. */}
                      <span
                        aria-hidden
                        className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2"
                        style={{ backgroundColor: teamColor(entry.team) }}
                      />
                      {displayTeamName(entry.team)}
                    </th>
                  </tr>
                  {entry.seats.map((seat) => (
                    <SeatRow key={seat.driver} seat={seat} />
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </section>

        <section
          aria-labelledby="what-the-labels-mean"
          className="mt-10 rounded-lg border border-border/60 bg-surface-muted/20 p-5 sm:mt-12 sm:p-6"
        >
          <h2
            id="what-the-labels-mean"
            className="text-base font-semibold text-text-muted"
          >
            What the labels mean
          </h2>
          <dl className="mt-4 space-y-3">
            <div className="sm:flex sm:gap-4">
              <dt className="sm:w-40 sm:shrink-0">
                <StatusPill status="signed" />
              </dt>
              <dd className="gpp-reading-meta mt-1.5 text-text-muted sm:mt-0.5">
                The team or the driver has said publicly that the seat is his
                for 2027.
              </dd>
            </div>
            <div className="sm:flex sm:gap-4">
              <dt className="sm:w-40 sm:shrink-0">
                <StatusPill status="expected" />
              </dt>
              <dd className="gpp-reading-meta mt-1.5 text-text-muted sm:mt-0.5">
                Reporting or contract terms point to this driver taking the
                seat. A formal announcement is still pending.
              </dd>
            </div>
            <div className="sm:flex sm:gap-4">
              <dt className="sm:w-40 sm:shrink-0">
                <StatusPill status="out-of-contract" />
              </dt>
              <dd className="gpp-reading-meta mt-1.5 text-text-muted sm:mt-0.5">
                The driver has no deal for 2027 and the seat is genuinely in
                play.
              </dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="questions" className="mt-12 sm:mt-16">
          <h2
            id="questions"
            className="font-title text-2xl font-semibold text-text"
          >
            Questions
          </h2>
          <dl className="mt-7 border-t border-border">
            {FAQS.map((faq) => (
              <div
                key={faq.question}
                className="border-b border-border py-5 sm:grid sm:grid-cols-[minmax(0,1fr)_1.35fr] sm:items-start sm:gap-8 sm:py-6"
              >
                <dt className="font-semibold text-text">{faq.question}</dt>
                <dd className="gpp-reading-copy mt-2 text-text-muted sm:mt-0">
                  {faq.answer}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <aside
          aria-labelledby="this-season"
          className="mt-10 rounded-xl border border-border bg-surface p-5 sm:mt-12 sm:p-6"
        >
          <h2
            id="this-season"
            className="font-title text-lg font-semibold text-text"
          >
            Standings and calendar
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            <li>
              <Link
                to="/f1-standings"
                className="group flex h-full flex-col rounded-lg border border-border p-4 transition-colors hover:border-accent/40 hover:bg-surface-muted/30"
              >
                <span className="inline-flex items-center gap-2 font-semibold text-text group-hover:text-accent">
                  <Flag className="h-4 w-4 text-accent" aria-hidden />
                  F1 championship standings
                  <ChevronRight
                    className="h-4 w-4 text-text-muted group-hover:text-accent"
                    aria-hidden
                  />
                </span>
                <span className="gpp-reading-meta mt-2 text-text-muted">
                  Drivers&rsquo; and constructors&rsquo; tables.
                </span>
              </Link>
            </li>
            <li>
              <Link
                to="/f1-2027-calendar"
                className="group flex h-full flex-col rounded-lg border border-border p-4 transition-colors hover:border-accent/40 hover:bg-surface-muted/30"
              >
                <span className="inline-flex items-center gap-2 font-semibold text-text group-hover:text-accent">
                  <CalendarClock className="h-4 w-4 text-accent" aria-hidden />
                  The 2027 F1 calendar
                  <ChevronRight
                    className="h-4 w-4 text-text-muted group-hover:text-accent"
                    aria-hidden
                  />
                </span>
                <span className="gpp-reading-meta mt-2 text-text-muted">
                  All 24 rounds and their dates.
                </span>
              </Link>
            </li>
          </ul>
        </aside>

        <PicksCallToAction className="mt-10" placement="f1_line_up_2027" />
      </div>
    </div>
  );
}
