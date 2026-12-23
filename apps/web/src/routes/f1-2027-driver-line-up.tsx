import { createFileRoute, Link } from '@tanstack/react-router';
import type { CSSProperties } from 'react';
import { CalendarClock, ChevronRight, Flag as FlagIcon } from 'lucide-react';

import { displayTeamName } from '@/lib/display';
import {
  lineUpByFinish2026,
  type TeamLineUp,
  totalSeats,
} from '@/lib/lineUp2027';
import {
  LINE_UP_2027_REVIEWED_AT,
  LINE_UP_2027_REVIEWED_LABEL,
} from '@/lib/reviewedDates';
import { setStaticContentCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { breadcrumbSchema, pageMeta, siteConfig } from '@/lib/site';
import {
  FALLBACK_TEAM_COLOR,
  TEAM_COLORS,
  teamFillStyle,
} from '@/lib/teamColors';
import { Flag } from '@/components/Flag';
import { PicksCallToAction } from '@/components/PicksCallToAction/PicksCallToAction';
import { RaceWriteupStoreCard } from '@/components/race-writeups/RaceWriteupStoreLink';

/**
 * Who is driving what in 2027.
 *
 * The sibling of `/f1-2027-calendar`. Through 2026 this page tracked which
 * seats were still open, with a status on every one. Haas settled the last on
 * 26 November 2026, so from December it leads with the grid itself, which is
 * what "f1 2027 drivers" searches ask for, and keeps each driver's deal in a
 * table below it. The status still lives in the data, for the day a 2028 page
 * needs it again.
 *
 * All the facts live in `@/lib/lineUp2027`, which is where a re-check happens.
 * This file only decides how they are shown.
 */

// The title says what the page answers: it took 0 clicks from 266 impressions
// at position 10.8 in October 2026 under a bare "F1 2027 Driver Line-Up".
//
// December 2026: still 0 clicks from about 590 impressions at 11.6 over 28
// days. The searches spell it "lineup" (the biggest query, "f1 2027 driver
// lineup", 47 at position 12), and the "f1 seats 2027" / "confirmed seats"
// family ranks best, 6 to 9. So the title spells it their way and says
// "confirmed seats", and drops the brand suffix to fit, as the write-ups do.
// The URL and the heading keep "line-up". The description names the deals
// section in the page's own words: not every note there has a date (Gasly's
// says only that he is under contract to the end of 2028).
const PAGE_TITLE = 'F1 2027 Driver Lineup: All 22 Confirmed Seats by Team';
const PAGE_DESCRIPTION =
  'All 22 confirmed F1 drivers for 2027, team by team, with each driver’s deal. Rafael Câmara replaces Esteban Ocon at Haas, the only change from 2026.';

const FAQS = [
  {
    question: 'Is the 2027 F1 driver line-up confirmed?',
    answer:
      'Yes. Racing Bulls confirmed Liam Lawson and Arvid Lindblad on 12 November 2026, and Haas confirmed Oliver Bearman on 26 November, the last seat outstanding.',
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

/**
 * Each team's logo, straight on its colour block: formula1.com's own files
 * (96px webp from its media host, downloaded 9 December 2026), in whichever of
 * its three versions reads on that livery. Full colour for Ferrari, Red Bull,
 * Racing Bulls and Haas; the black or white version, matching the card's text,
 * for the rest, whose full-colour logos vanish on their own colour (Alpine's
 * blue, McLaren's papaya, Williams's blue). Re-download the same version.
 */
const TEAM_LOGOS: Record<string, string> = {
  Alpine: '/team-logos/alpine.webp',
  'Aston Martin': '/team-logos/aston-martin.webp',
  Audi: '/team-logos/audi.webp',
  Cadillac: '/team-logos/cadillac.webp',
  Ferrari: '/team-logos/ferrari.webp',
  Haas: '/team-logos/haas.webp',
  McLaren: '/team-logos/mclaren.webp',
  Mercedes: '/team-logos/mercedes.webp',
  'Racing Bulls': '/team-logos/racing-bulls.webp',
  'Red Bull Racing': '/team-logos/red-bull-racing.webp',
  Williams: '/team-logos/williams.webp',
};

/**
 * The same logos for the deals list, which sits on the dark page: full colour
 * where it reads on dark, the white version for the five that are black or
 * navy (Mercedes, Audi, Aston Martin, Cadillac, Racing Bulls). Same filenames,
 * under `on-dark/`.
 */
function logoSrc(team: string, background: 'fill' | 'dark') {
  const src = TEAM_LOGOS[team];
  if (!src || background === 'fill') {
    return src;
  }
  return src.replace('/team-logos/', '/team-logos/on-dark/');
}

function TeamLogo({
  team,
  background = 'fill',
  className = 'size-10',
}: {
  team: string;
  background?: 'fill' | 'dark';
  className?: string;
}) {
  const src = logoSrc(team, background);
  if (!src) {
    return null;
  }
  return (
    <img
      src={src}
      alt=""
      width={40}
      height={40}
      className={`shrink-0 ${className}`}
    />
  );
}

/** The grid and the deals table, in the 2026 constructors' order. */
const TEAMS = lineUpByFinish2026();

function teamColor(team: string): string {
  return TEAM_COLORS[team] ?? FALLBACK_TEAM_COLOR;
}

/** What the Haas paragraph rests on, listed under it rather than inside it. */
const HAAS_SOURCES = [
  {
    label: 'Haas confirms Câmara for 2027',
    href: 'https://www.haasf1team.com/news/rafael-camara-confirmed-tgr-haas-f1-team-2027',
  },
  {
    label: 'Ocon confirms he will leave Haas',
    href: 'https://www.formula1.com/en/latest/article/ocon-confirms-he-will-leave-haas-at-end-of-2026-season.cJjg9W9Om5ZW6Mn9GZ75v',
  },
  {
    label: 'Haas replaces Ocon with Câmara from São Paulo',
    href: 'https://www.haasf1team.com/news/team-statement-driver-update-0',
  },
  {
    label: 'Final 2026 Formula 2 standings',
    href: 'https://racingnews365.com/final-2026-fia-formula-2-championship-standings-after-abu-dhabi-title-decider',
  },
] as const;

/** Section headings in the display face, like the title and the grid. */
const SECTION_HEADING = 'gpp-display-h2 text-text';

const SOURCE_LINK_CLASS =
  'text-link underline decoration-border underline-offset-4 hover:decoration-current';

/**
 * One team in the grid: a block in the team's colour, both drivers' timing
 * codes in black display type, and the name and flag under each.
 *
 * The code is the thing a fan reads off a timing screen, so it is the
 * biggest text on the card. `readableTeamFill` darkens the liveries that
 * would not carry white text (Ferrari, Audi), as it does for a picked
 * driver's cell.
 */
function TeamCard({ entry }: { entry: TeamLineUp }) {
  return (
    <li
      className="gpp-team-fill flex flex-col rounded-sm p-4 sm:p-5"
      style={teamFillStyle(entry.team) as CSSProperties}
    >
      <div className="flex items-center gap-3">
        <TeamLogo team={entry.team} />
        <h3 className="text-xl leading-none font-extrabold tracking-[-0.02em] sm:text-2xl">
          {displayTeamName(entry.team)}
        </h3>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-4">
        {entry.seats.map((seat) => (
          <li key={seat.code} className="min-w-0">
            <span className="block text-5xl leading-[0.85] font-black tracking-[-0.04em] sm:text-6xl">
              {seat.code}
            </span>
            <span className="mt-2.5 flex min-w-0 items-start gap-2 text-sm font-medium">
              <Flag code={seat.nationality} size="sm" />
              <span className="min-w-0 wrap-anywhere">{seat.driver}</span>
            </span>
          </li>
        ))}
      </ul>
    </li>
  );
}

function F1LineUp2027Page() {
  return (
    <div className="min-h-full bg-page">
      <div className="mx-auto max-w-(--page-max) px-4 py-6 sm:py-8">
        <header>
          {/* The reviewed date takes the top corner from `sm` up, where the
              two-line heading leaves the right side empty; on a phone it
              stays under the heading. */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
            {/* The same heavy display type as the codes in the grid below, in
                the two-line form `/how-to-play` uses. */}
            <h1 className="broadcast-field broadcast-title px-4 py-5 text-white sm:px-6 sm:py-6">
              <span className="block">The 2027 F1</span>
              <span className="mt-[0.12em] block text-accent">
                driver line-up
              </span>
            </h1>
            <p className="gpp-label shrink-0 text-text-muted sm:mt-2 sm:text-right">
              Last reviewed {LINE_UP_2027_REVIEWED_LABEL}
            </p>
          </div>
          <p className="gpp-reading-copy mt-5 max-w-4xl text-text-muted">
            All {totalSeats()} seats are confirmed. Rafael Câmara replaced
            Esteban Ocon at Haas, and the other ten teams keep their 2026
            pairings.
          </p>
        </header>

        {/*
          Teams in their 2026 constructors' order. Eleven leave the last row one
          short at two and three columns; the store sits under the grid rather
          than in that cell, because its card is taller than a team's and
          stretched the whole row with it.
        */}
        <section aria-labelledby="the-grid" className="mt-8 sm:mt-10">
          <h2 id="the-grid" className="sr-only">
            Drivers by team
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {TEAMS.map((entry) => (
              <TeamCard key={entry.team} entry={entry} />
            ))}
          </ul>
          {/*
            The picks panel sits straight under the grid, not at the foot of
            the page with the other reference pages. The grid is the answer
            a searcher came for, so most of them read it and leave: of seven
            visits PostHog saw leave in the 30 days to 19 December 2026, five
            never scrolled and none got past 57%. At the foot, between
            seasons, its "picks open" form had no one to show to.
          */}
          <PicksCallToAction className="mt-4" placement="f1_line_up_2027" />
          <div className="mt-4 grid">
            <RaceWriteupStoreCard wide placement="line_up" />
          </div>
        </section>

        <section aria-labelledby="haas-change" className="mt-12 sm:mt-16">
          <h2 id="haas-change" className={SECTION_HEADING}>
            Câmara replaces Ocon at Haas
          </h2>
          <p className="gpp-reading-copy mt-4 max-w-3xl text-text-muted">
            Haas announced on 14 October 2026 that Rafael Câmara has signed a
            multi-year deal for 2027, alongside Oliver Bearman. Câmara is 21 and
            comes through the Ferrari Driver Academy, the same pathway Bearman
            took to this team. Esteban Ocon had announced on 30 September that
            he would leave at the end of the season, and Haas dropped him during
            the Mexico City Grand Prix weekend. Câmara raced the last four
            rounds of 2026 in his place, from São Paulo, and finished third in
            Formula 2 after giving up its last two rounds.
          </p>
          <p className="gpp-reading-meta mt-3 max-w-3xl text-text-muted">
            Sources:{' '}
            {HAAS_SOURCES.map((source, index) => (
              <span key={source.href}>
                {index > 0 ? ' · ' : null}
                <a
                  className={SOURCE_LINK_CLASS}
                  href={source.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  {source.label}
                </a>
              </span>
            ))}
          </p>
          <p className="gpp-reading-meta mt-4 text-text-muted">
            <Link
              to="/guides/$guideSlug"
              params={{ guideSlug: 'f1-2027-haas-second-seat' }}
              className="font-medium text-accent underline-offset-2 hover:underline"
            >
              The 2027 Haas seat guide
            </Link>{' '}
            covers the other drivers Haas considered.
          </p>
        </section>

        <section aria-labelledby="contracts" className="mt-12 sm:mt-16">
          <h2 id="contracts" className={SECTION_HEADING}>
            Each driver&rsquo;s deal
          </h2>
          {/*
            One block per team rather than a 33-row table: two columns of
            teams on a wide screen halve the length, and on a phone the note
            runs under the name at full width instead of beside it in a
            squeezed column.
          */}
          <div className="mt-7 grid gap-x-10 gap-y-8 lg:grid-cols-2">
            {TEAMS.map((entry) => (
              <div
                key={entry.team}
                className="gpp-team-bar pl-5"
                style={
                  {
                    '--team-colour': teamColor(entry.team),
                    '--team-bar-width': '6px',
                  } as CSSProperties
                }
              >
                <h3 className="flex items-center gap-2.5 text-lg leading-none font-extrabold tracking-[-0.02em] text-text">
                  <TeamLogo
                    team={entry.team}
                    background="dark"
                    className="size-8"
                  />
                  {displayTeamName(entry.team)}
                </h3>
                <dl className="mt-3 space-y-3">
                  {entry.seats.map((seat) => (
                    <div key={seat.code}>
                      <dt className="flex items-center gap-2 font-semibold text-text">
                        <Flag code={seat.nationality} size="sm" />
                        {seat.driver}
                      </dt>
                      <dd className="gpp-reading-meta mt-0.5 text-text-muted">
                        {seat.note}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="questions" className="mt-12 sm:mt-16">
          <h2 id="questions" className={SECTION_HEADING}>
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
                  <FlagIcon className="h-4 w-4 text-accent" aria-hidden />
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
      </div>
    </div>
  );
}
