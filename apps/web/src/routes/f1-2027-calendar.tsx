import { createFileRoute, Link } from '@tanstack/react-router';

import { setStaticContentCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { ChevronRight, Flag, Users } from 'lucide-react';

import { CALENDAR_2027, sprintRounds } from '@/lib/calendar2027';
import {
  CALENDAR_2027_ANNOUNCED_LABEL,
  CALENDAR_2027_REVIEWED_AT,
  CALENDAR_2027_REVIEWED_LABEL,
} from '@/lib/reviewedDates';
import { F1_RACES_2027 } from '@grandprixpicks/shared/raceCalendar2027';
import type { RaceSeed } from '@grandprixpicks/shared/raceCalendar2027';
import { getCountryCodeForRaceSlug } from '@grandprixpicks/shared/raceCountries';
import { getRaceTimeZoneFromSlug } from '@grandprixpicks/shared/raceTimezones';
import { breadcrumbSchema, pageMeta, siteConfig } from '@/lib/site';
import { RaceFlag } from '@/components/RaceFlag';
import { PicksCallToAction } from '@/components/PicksCallToAction/PicksCallToAction';
import { F1StorePageLink } from '@/components/race-writeups/RaceWriteupStoreLink';
import {
  SUPPORT_CALENDAR_2027,
  SUPPORT_CALENDAR_2027_SOURCES,
} from '@/lib/supportCalendar2027';

/**
 * The 2027 calendar, now that there is a 2027 calendar.
 *
 * This page spent a year answering "has it been confirmed yet", because a grid
 * of TBC rows is the placeholder shape that got the site turned down by AdSense
 * once already. The FIA ratified the list on 16 September 2026, so the holding
 * page became the round list it always said it would become, and the reporting
 * section went with it.
 *
 * The dates live in `@/lib/calendar2027`, which is where a re-check happens.
 * This file only decides how they are shown.
 */

const PAGE_TITLE = 'F1 2027 Calendar and Start Times | Grand Prix Picks';
const PAGE_DESCRIPTION =
  'The confirmed 2027 F1 calendar and start times: 24 races from Bahrain on 14 March to Abu Dhabi on 12 December, with ten sprint weekends.';

/**
 * A session's start as the FIA prints it: weekday and 24-hour clock in the
 * circuit's own time zone. The zone is explicit, so the server and the browser
 * print the same thing.
 */
function localStart(iso: string, slug: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: getRaceTimeZoneFromSlug(slug) ?? 'UTC',
  }).format(new Date(iso));
}

/** The race's name as the tables print it: "Saudi Arabian GP". */
function shortName(race: RaceSeed): string {
  return race.name.replace(/ Grand Prix$/, ' GP');
}

/**
 * The FAQ's answer on race start times, built from the same data as the
 * table so the two cannot disagree: the usual local start, then every race
 * off it ("Las Vegas GP Sat 20:00" when it is not a Sunday).
 */
function raceStartsAnswer(): string {
  const starts = F1_RACES_2027.map((race) => {
    const [day, clock] = localStart(race.raceDate, race.slug).split(' ');
    return { race, day, clock };
  });
  const counts = new Map<string, number>();
  for (const { clock } of starts) {
    counts.set(clock, (counts.get(clock) ?? 0) + 1);
  }
  const usual = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const others = starts
    .filter((start) => start.clock !== usual || start.day !== 'Sun')
    .map(
      ({ race, day, clock }) =>
        `${shortName(race)} ${day === 'Sun' ? '' : `${day} `}${clock}`,
    );
  const listed =
    others.length > 1
      ? `${others.slice(0, -1).join(', ')} and ${others.at(-1)}`
      : others.join('');
  return `${starts.length - others.length} of the ${starts.length} races start at ${usual} local time on Sunday. The others: ${listed}.`;
}

const FAQS = [
  {
    question: 'Has the 2027 F1 calendar been confirmed?',
    answer:
      'Yes. The FIA World Motor Sport Council approved it on 16 September 2026 and Formula 1 published it the same day. Rounds can still be amended, as they are most seasons.',
  },
  {
    question: 'When does the 2027 F1 season start?',
    answer:
      'The Bahrain Grand Prix at Sakhir on 12 to 14 March 2027, which is also a sprint weekend. Saudi Arabia follows a week later.',
  },
  {
    question: 'When does the 2027 F1 season finish?',
    answer:
      'The Abu Dhabi Grand Prix at Yas Marina on 10 to 12 December 2027, a sprint weekend and the second half of a December double header with Qatar.',
  },
  {
    question: 'How many races are in the 2027 F1 season?',
    answer: 'Twenty-four, one more than the 23 rounds of 2026.',
  },
  {
    question: 'How many sprint races are there in 2027?',
    answer:
      'Ten, up from six. Bahrain, Australia, Japan, Monaco and Abu Dhabi hold a sprint for the first time, Italy, Brazil and Qatar bring theirs back, and Canada and Great Britain keep theirs.',
  },
  {
    question: 'Which races are new on the 2027 F1 calendar?',
    answer:
      'Portugal returns at Portimão on 18 to 20 June and Türkiye returns at Istanbul Park on 1 to 3 October. Both last held a Grand Prix in 2021.',
  },
  {
    question: 'Which races are not on the 2027 F1 calendar?',
    answer:
      'Barcelona-Catalunya and the Dutch Grand Prix at Zandvoort. Barcelona shares a slot with Belgium and returns in 2028, 2030 and 2032. Zandvoort held its last Grand Prix in 2026. Madrid keeps the Spanish Grand Prix name on 10 to 12 September.',
  },
  {
    question: 'What time do 2027 F1 races start?',
    answer: raceStartsAnswer(),
  },
  {
    question: 'When is 2027 pre-season testing?',
    answer:
      'One four-day test at the Bahrain International Circuit, 24 to 27 February 2027.',
  },
] as const;

export const Route = createFileRoute('/f1-2027-calendar')({
  loader: setStaticContentCacheHeaders,
  component: F1Calendar2027Page,
  head: () => {
    const meta = pageMeta({
      title: PAGE_TITLE,
      description: PAGE_DESCRIPTION,
      path: '/f1-2027-calendar',
      imageAlt: 'The confirmed 2027 F1 calendar',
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
                '@id': `${siteConfig.url}/f1-2027-calendar#page`,
                url: `${siteConfig.url}/f1-2027-calendar`,
                name: 'F1 2027 Calendar',
                description: PAGE_DESCRIPTION,
                inLanguage: 'en',
                // The reviewed stamp the reader sees, in the form a crawler
                // reads. Both come from the data file, so a date edit without
                // a review bump cannot quietly claim freshness.
                dateModified: CALENDAR_2027_REVIEWED_AT,
                isPartOf: { '@id': `${siteConfig.url}/#app` },
              },
              {
                '@type': 'FAQPage',
                '@id': `${siteConfig.url}/f1-2027-calendar#faq`,
                mainEntity: FAQS.map((faq) => ({
                  '@type': 'Question',
                  name: faq.question,
                  acceptedAnswer: { '@type': 'Answer', text: faq.answer },
                })),
              },
              breadcrumbSchema('/f1-2027-calendar', [
                { name: '2027 calendar', path: '/f1-2027-calendar' },
              ]),
            ],
          }),
        },
      ],
    };
  },
});

/** Nothing on the 2027 list is missing a flag, but the map can return null. */
function RoundFlag({ slug }: { slug: string }) {
  const code = getCountryCodeForRaceSlug(slug);
  return code ? <RaceFlag countryCode={code} size="sm" /> : null;
}

function SprintPill() {
  return (
    <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-accent">
      Sprint
    </span>
  );
}

function F1Calendar2027Page() {
  const sprints = sprintRounds();
  const opener = CALENDAR_2027[0];
  const finale = CALENDAR_2027[CALENDAR_2027.length - 1];

  return (
    <div className="min-h-full bg-page">
      <div className="mx-auto max-w-(--page-max) px-4 py-6 sm:py-8">
        <header className="max-w-4xl">
          <h1 className="font-title text-3xl font-semibold text-text sm:text-4xl">
            The 2027 F1 calendar
          </h1>
          <p className="gpp-label mt-3 text-text-muted">
            Last reviewed {CALENDAR_2027_REVIEWED_LABEL}
          </p>
          <p className="gpp-reading-copy mt-4 text-text-muted">
            The FIA World Motor Sport Council approved the 2027 calendar on{' '}
            {CALENDAR_2027_ANNOUNCED_LABEL} and Formula 1 published it the same
            day. That is {CALENDAR_2027.length} rounds, from Bahrain on{' '}
            {opener.dates} to Abu Dhabi on {finale.dates}, with {sprints.length}{' '}
            sprint weekends.
          </p>
          <p className="gpp-reading-copy mt-4 text-text-muted">
            <a
              href="#support-series"
              className="font-medium text-accent underline-offset-2 hover:underline"
            >
              F2 and F3 weekend dates
            </a>{' '}
            are listed below alongside their F1 venues.
          </p>
          <p className="gpp-reading-copy mt-4 text-text-muted">
            <Link
              to="/f1-2027-driver-line-up"
              className="font-medium text-accent underline-offset-2 hover:underline"
            >
              The 2027 driver line-up
            </Link>{' '}
            is tracked on its own page, seat by seat.
          </p>
        </header>

        <section aria-labelledby="every-round" className="mt-10 sm:mt-12">
          <h2
            id="every-round"
            className="font-title text-2xl font-semibold text-text sm:text-3xl"
          >
            Every round
          </h2>
          <div
            role="region"
            aria-label="2027 calendar"
            tabIndex={0}
            className="mt-6 overflow-x-auto rounded-xl border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <table className="w-full min-w-[20rem] border-collapse text-sm sm:min-w-[40rem]">
              <caption className="sr-only">
                The 2027 Formula 1 calendar: every round with its venue, dates
                and whether it runs a sprint.
              </caption>
              <thead>
                <tr className="bg-surface-muted/40 text-left">
                  <th scope="col" className="gpp-label px-3 py-3 sm:px-4">
                    Rd
                  </th>
                  <th scope="col" className="gpp-label px-3 py-3 sm:px-4">
                    Grand Prix
                  </th>
                  <th scope="col" className="gpp-label px-3 py-3 sm:px-4">
                    Dates
                  </th>
                </tr>
              </thead>
              <tbody>
                {CALENDAR_2027.map((round) => (
                  <tr key={round.round} className="border-t border-border/70">
                    <td className="gpp-mono px-3 py-3 align-top text-text-muted sm:px-4">
                      {round.round}
                    </td>
                    <th
                      scope="row"
                      className="px-3 py-3 text-left align-top font-medium text-text sm:px-4"
                    >
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <RoundFlag slug={round.slug} />
                        {round.name}
                        {round.sprint ? <SprintPill /> : null}
                      </span>
                      {/* The venue sits under the name rather than in a
                          column of its own: a fourth column leaves the dates
                          two words a line on a phone, and rendering it in both
                          places put every venue into the page twice. */}
                      <span className="gpp-reading-meta mt-1 block text-text-muted">
                        {round.venue}
                      </span>
                    </th>
                    <td className="px-3 py-3 align-top whitespace-nowrap text-text-muted sm:px-4">
                      {round.dates}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="start-times" className="mt-12 sm:mt-16">
          <h2
            id="start-times"
            className="font-title text-2xl font-semibold text-text sm:text-3xl"
          >
            Start times
          </h2>
          <p className="gpp-reading-copy mt-3 max-w-3xl text-text-muted">
            The FIA published start times for every session on 9 December 2026.
            These are local times at each circuit. Practice times are on each
            round&rsquo;s page.
          </p>
          <div
            role="region"
            aria-label="2027 start times"
            tabIndex={0}
            className="mt-6 overflow-x-auto rounded-xl border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <table className="w-full min-w-[36rem] border-collapse text-sm">
              <caption className="sr-only">
                2027 Formula 1 start times in local time: sprint qualifying,
                sprint, qualifying and race for every round.
              </caption>
              <thead>
                <tr className="bg-surface-muted/40 text-left">
                  {[
                    'Grand Prix',
                    'Sprint qualifying',
                    'Sprint',
                    'Qualifying',
                    'Race',
                  ].map((label) => (
                    <th
                      key={label}
                      scope="col"
                      className="gpp-label px-3 py-3 sm:px-4"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {F1_RACES_2027.map((race) => (
                  <tr key={race.slug} className="border-t border-border/70">
                    <th
                      scope="row"
                      className="px-3 py-3 text-left align-top font-medium sm:px-4"
                    >
                      <Link
                        to="/races/$raceSlug"
                        params={{ raceSlug: race.slug }}
                        className="inline-flex items-center gap-2.5 text-text hover:text-accent"
                      >
                        <RoundFlag slug={race.slug} />
                        {shortName(race)}
                      </Link>
                    </th>
                    {[race.sprintQualiDate, race.sprintDate].map(
                      (iso, index) => (
                        <td
                          key={index}
                          className="gpp-mono px-3 py-3 align-top whitespace-nowrap text-text-muted sm:px-4"
                        >
                          {iso ? (
                            localStart(iso, race.slug)
                          ) : (
                            <span aria-label="No sprint">—</span>
                          )}
                        </td>
                      ),
                    )}
                    <td className="gpp-mono px-3 py-3 align-top whitespace-nowrap text-text-muted sm:px-4">
                      {localStart(race.qualiDate, race.slug)}
                    </td>
                    <td className="gpp-mono px-3 py-3 align-top whitespace-nowrap text-text sm:px-4">
                      {localStart(race.raceDate, race.slug)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="gpp-reading-meta mt-4 max-w-3xl text-text-muted">
            Las Vegas runs a day early, so its race is on Saturday night.
            Daylight saving ends in Australia overnight before the race. Dates
            and times can still be amended before the season starts, as they are
            most years.
          </p>
        </section>

        <section aria-labelledby="support-series" className="mt-12 sm:mt-16">
          <h2
            id="support-series"
            className="font-title text-2xl font-semibold text-text sm:text-3xl"
          >
            F2 and F3 in 2027
          </h2>
          <p className="gpp-reading-copy mt-3 max-w-3xl text-text-muted">
            Formula 2 and Formula 3 published their calendars on 5 October 2026.
            All 14 F2 rounds and ten F3 rounds share a weekend with F1. Both
            calendars list Thursday starts in Montréal and Monaco; F3 finishes
            in Istanbul, while F2 continues to Abu Dhabi.
          </p>
          <p className="gpp-reading-meta mt-3 text-text-muted">
            Official announcements:{' '}
            <a
              href={SUPPORT_CALENDAR_2027_SOURCES.f2}
              className="font-medium text-accent underline-offset-2 hover:underline"
            >
              2027 Formula 2 calendar
            </a>{' '}
            and{' '}
            <a
              href={SUPPORT_CALENDAR_2027_SOURCES.f3}
              className="font-medium text-accent underline-offset-2 hover:underline"
            >
              2027 Formula 3 calendar
            </a>
            .
          </p>
          <div
            role="region"
            aria-label="2027 support-series weekends"
            tabIndex={0}
            className="mt-6 overflow-x-auto rounded-xl border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <table className="w-full min-w-[28rem] border-collapse text-sm">
              <caption className="sr-only">
                2027 support-series weekends at F1 venues, with F2 and F3 round
                numbers.
              </caption>
              <thead>
                <tr className="bg-surface-muted/40 text-left">
                  {['Venue', 'Support dates', 'F2 round', 'F3 round'].map(
                    (label) => (
                      <th
                        key={label}
                        scope="col"
                        className="gpp-label px-3 py-3 sm:px-4"
                      >
                        {label}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {SUPPORT_CALENDAR_2027.map((support) => {
                  const round = CALENDAR_2027.find(
                    (round) => round.slug === support.slug,
                  )!;
                  return (
                    <tr
                      key={support.slug}
                      className="border-t border-border/70"
                    >
                      <th
                        scope="row"
                        className="px-3 py-3 text-left align-top font-medium text-text sm:px-4"
                      >
                        {round.venue}
                        {support.condition ? (
                          <span className="gpp-reading-meta mt-1 block text-text-muted">
                            {support.condition}
                          </span>
                        ) : null}
                      </th>
                      <td className="px-3 py-3 align-top whitespace-nowrap text-text-muted sm:px-4">
                        {support.dates}
                      </td>
                      <td className="gpp-mono px-3 py-3 align-top text-text-muted sm:px-4">
                        {support.f2Round}
                      </td>
                      <td className="gpp-mono px-3 py-3 align-top text-text-muted sm:px-4">
                        {support.f3Round ?? (
                          <span aria-label="No F3 round">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="gpp-reading-copy mt-4 max-w-3xl text-text-muted">
            F1 Academy published a seven-round{' '}
            <a
              href={SUPPORT_CALENDAR_2027_SOURCES.academy}
              className="font-medium text-accent underline-offset-2 hover:underline"
            >
              2027 calendar
            </a>{' '}
            on 10 November 2026. It starts in Jeddah on 19 to 21 March and
            finishes in Las Vegas on 18 to 20 November, with the Hungaroring as
            its new venue.
          </p>
        </section>

        <section aria-labelledby="what-changed" className="mt-12 sm:mt-16">
          <h2
            id="what-changed"
            className="font-title text-2xl font-semibold text-text sm:text-3xl"
          >
            What changed from 2026
          </h2>
          <p className="gpp-reading-copy mt-3 max-w-3xl text-text-muted">
            Portugal comes back at Portimão in mid-June and Türkiye comes back
            at Istanbul Park at the start of October, both for the first time
            since 2021. Formula 1 has signed Istanbul on a deal that runs to the
            end of 2031. The Dutch Grand Prix at Zandvoort has ended.
            Barcelona-Catalunya now alternates with Spa, so it sits out 2027 and
            returns in 2028. Madrid keeps the Spanish Grand Prix name.
          </p>
          <p className="gpp-reading-copy mt-4 max-w-3xl text-text-muted">
            The larger change is the sprint. There were six in 2026 and there
            are {sprints.length} in 2027. Bahrain, Australia, Japan, Monaco and
            Abu Dhabi run one for the first time, Italy, Brazil and Qatar bring
            theirs back, and Canada and Great Britain keep theirs. China, Miami
            and Singapore lose theirs. Monaco is the surprise of the ten, and
            the first and last rounds of a season have never both been sprints
            before. Pre-season testing shrinks to a single four-day run at
            Sakhir from 24 to 27 February.
          </p>
          <p className="gpp-reading-meta mt-4 max-w-3xl text-text-muted">
            A sprint weekend is four sessions to predict rather than two.{' '}
            <Link
              to="/guides/$guideSlug"
              params={{ guideSlug: 'f1-race-weekend-format' }}
              className="font-medium text-accent underline-offset-2 hover:underline"
            >
              What happens across a race weekend
            </Link>{' '}
            covers the order they run in.
          </p>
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

        <F1StorePageLink
          page="calendars-2027"
          text="The 2027 wall calendars from F1 and the teams are on the F1 Store."
          label="Shop the F1 Store"
          placement="calendar"
        />

        <aside
          aria-labelledby="this-season"
          className="mt-10 rounded-xl border border-border bg-surface p-5 sm:mt-12 sm:p-6"
        >
          <h2
            id="this-season"
            className="font-title text-lg font-semibold text-text"
          >
            The 2027 rounds and grid
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            <li>
              <Link
                to="/races"
                className="group flex h-full flex-col rounded-lg border border-border p-4 transition-colors hover:border-accent/40 hover:bg-surface-muted/30"
              >
                <span className="inline-flex items-center gap-2 font-semibold text-text group-hover:text-accent">
                  <Flag className="h-4 w-4 text-accent" aria-hidden />
                  The 2027 race pages
                  <ChevronRight
                    className="h-4 w-4 text-text-muted group-hover:text-accent"
                    aria-hidden
                  />
                </span>
                <span className="gpp-reading-meta mt-2 text-text-muted">
                  Every round with its session times. Picks open on 24 February.
                </span>
              </Link>
            </li>
            <li>
              <Link
                to="/f1-2027-driver-line-up"
                className="group flex h-full flex-col rounded-lg border border-border p-4 transition-colors hover:border-accent/40 hover:bg-surface-muted/30"
              >
                <span className="inline-flex items-center gap-2 font-semibold text-text group-hover:text-accent">
                  <Users className="h-4 w-4 text-accent" aria-hidden />
                  The 2027 driver line-up
                  <ChevronRight
                    className="h-4 w-4 text-text-muted group-hover:text-accent"
                    aria-hidden
                  />
                </span>
                <span className="gpp-reading-meta mt-2 text-text-muted">
                  Who drives for each team in 2027.
                </span>
              </Link>
            </li>
          </ul>
        </aside>

        <PicksCallToAction className="mt-10" placement="f1_calendar_2027" />
      </div>
    </div>
  );
}
