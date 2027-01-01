import { createFileRoute, Link } from '@tanstack/react-router';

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
import { Flag } from '@/components/Flag';
import { CodePlate } from '@/components/night/CodePlate';
import { DriverHelmet } from '@/components/night/DriverHelmet';
import { plateStyle } from '@/components/night/plateStyle';
import { TeamCar } from '@/components/night/TeamCar';
import { PAGE_LINK, PageLinks } from '@/components/PageLinks';
import { QuestionList } from '@/components/reading/QuestionList';
import { READING_HEADING } from '@/components/reading/readingClasses';
import { ReadingSurface } from '@/components/reading/ReadingSurface';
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

function TeamLogo({ team, className }: { team: string; className: string }) {
  const src = TEAM_LOGOS[team];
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

/**
 * One team in the grid: a block in the team's colour, with each driver's helmet
 * and code, and the name and flag under it.
 *
 * The code is the thing a fan reads off a timing screen, so it is the
 * biggest text on the card. `readableTeamFill` darkens the liveries that
 * would not carry white text (Ferrari, Audi), as it does for a picked
 * driver's cell.
 */
function TeamCard({ entry }: { entry: TeamLineUp }) {
  return (
    <li
      className="rounded-2xl border-4 border-ink bg-(--plate-fill) p-3 text-(--plate-ink) shadow-[inset_0_-8px_0_rgb(0_0_0/0.18)] sm:p-4"
      style={plateStyle(entry.team)}
    >
      <div className="flex items-center gap-2.5">
        <TeamLogo team={entry.team} className="size-8" />
        <h3 className="text-lg leading-none font-black tracking-tight">
          {displayTeamName(entry.team)}
        </h3>
      </div>
      <div className="@container">
        <ul className="mt-3 grid grid-cols-2 gap-3 pb-2">
          {entry.seats.map((seat) => (
            <li key={seat.code} className="min-w-0">
              <span className="flex items-center gap-2">
                <DriverHelmet
                  code={seat.code}
                  team={entry.team}
                  blink={false}
                  className="max-w-9 shrink-0 @min-[17rem]:max-w-10 @min-[19rem]:max-w-12"
                />
                <span className="text-2xl leading-none font-black tracking-[-0.04em] @min-[17rem]:text-[1.75rem] @min-[19rem]:text-4xl">
                  {seat.code}
                </span>
              </span>
              <span className="mt-2.5 flex min-w-0 items-center gap-2 text-sm leading-tight font-bold">
                <Flag code={seat.nationality} size="md" />
                <span className="min-w-0 wrap-anywhere">{seat.driver}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

function F1LineUp2027Page() {
  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <header>
          <h1 className="night-title">The 2027 F1 driver line-up</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-text sm:text-lg">
            All {totalSeats()} seats are confirmed. Rafael Câmara replaced
            Esteban Ocon at Haas, and the other ten teams keep their 2026
            pairings.
          </p>
          <p className="mt-3 text-sm text-text-soft">
            Last reviewed {LINE_UP_2027_REVIEWED_LABEL}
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
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
          <PicksCallToAction className="mt-12" placement="f1_line_up_2027" />
          <div className="mt-12 grid">
            <RaceWriteupStoreCard wide placement="line_up" />
          </div>
        </section>
      </div>

      <ReadingSurface className="max-w-4xl">
        <section aria-labelledby="haas-change" className="mt-14 first:mt-0">
          <h2 id="haas-change" className={READING_HEADING}>
            Câmara replaces Ocon at Haas
          </h2>
          <p className="gpp-reading-copy mt-4">
            Haas announced on 14 October 2026 that Rafael Câmara has signed a
            multi-year deal for 2027, alongside Oliver Bearman. Câmara is 21 and
            comes through the Ferrari Driver Academy, the same pathway Bearman
            took to this team. Esteban Ocon had announced on 30 September that
            he would leave at the end of the season, and Haas dropped him during
            the Mexico City Grand Prix weekend. Câmara raced the last four
            rounds of 2026 in his place, from São Paulo, and finished third in
            Formula 2 after giving up its last two rounds.
          </p>
          <p className="gpp-reading-meta mt-4 text-rd-soft">
            Sources:{' '}
            {HAAS_SOURCES.map((source, index) => (
              <span key={source.href}>
                {index > 0 ? ' · ' : null}
                <a
                  className="underline underline-offset-4 hover:text-rd-head"
                  href={source.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  {source.label}
                </a>
              </span>
            ))}
          </p>
        </section>

        <section aria-labelledby="contracts" className="mt-14 first:mt-0">
          <h2 id="contracts" className={READING_HEADING}>
            Each driver&rsquo;s deal
          </h2>
          {/* One block per team rather than a 33-row table: on a phone the
              note runs under the name at full width instead of beside it in a
              squeezed column. */}
          <div className="mt-7 grid gap-x-10 gap-y-9 lg:grid-cols-2">
            {TEAMS.map((entry) => (
              <div key={entry.team}>
                <h3 className="flex items-center gap-3 text-xl leading-none font-black tracking-tight">
                  <TeamCar team={entry.team} className="max-w-16 shrink-0" />
                  {displayTeamName(entry.team)}
                </h3>
                <dl className="mt-3 space-y-3 border-t border-rd-rule pt-3">
                  {entry.seats.map((seat) => (
                    <div key={seat.code}>
                      <dt className="flex items-center gap-2 font-bold text-rd-head">
                        <CodePlate
                          code={seat.code}
                          team={entry.team}
                          size="sm"
                        />
                        <Flag code={seat.nationality} size="md" />
                        {seat.driver}
                      </dt>
                      <dd className="gpp-reading-copy mt-1">{seat.note}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>

        <QuestionList
          id="questions"
          heading="Questions"
          items={FAQS}
          className="mt-14"
        />
      </ReadingSurface>

      <PageLinks label="Standings and calendar" className="px-4 py-10">
        <Link to="/f1-standings" className={PAGE_LINK}>
          F1 championship standings
        </Link>
        <Link to="/f1-2027-calendar" className={PAGE_LINK}>
          The 2027 F1 calendar
        </Link>
      </PageLinks>
    </div>
  );
}
