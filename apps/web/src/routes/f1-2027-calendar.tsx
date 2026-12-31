import { SprintBadge } from '@/components/SprintBadge';
import { createFileRoute, Link } from '@tanstack/react-router';

import { setStaticContentCacheHeaders } from '@/lib/publicPageCacheHeaders';

import { CALENDAR_2027, sprintRounds } from '@/lib/calendar2027';
import {
  CALENDAR_2027_ANNOUNCED_LABEL,
  CALENDAR_2027_REVIEWED_AT,
  CALENDAR_2027_REVIEWED_LABEL,
} from '@/lib/reviewedDates';
import { F1_RACES_2027 } from '@grandprixpicks/shared/raceCalendar2027';
import { getCountryCodeForRaceSlug } from '@grandprixpicks/shared/raceCountries';
import {
  loadRaceStartsAnswer,
  localStart,
  shortName,
} from '@/lib/calendar2027Starts';
import { breadcrumbSchema, pageMeta, siteConfig } from '@/lib/site';
import { PAGE_LINK, PageLinks } from '@/components/PageLinks';
import { RaceFlag } from '@/components/RaceFlag';
import { QuestionList } from '@/components/reading/QuestionList';
import { READING_HEADING } from '@/components/reading/readingClasses';
import { ReadingSurface } from '@/components/reading/ReadingSurface';
import { StandingsTableFrame } from '@/components/standings/StandingsTableFrame';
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

/** The start-times answer comes from the loader (`calendar2027Starts.ts`). */
function faqs(raceStartsAnswer: string) {
  return [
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
      answer: raceStartsAnswer,
    },
    {
      question: 'When is 2027 pre-season testing?',
      answer:
        'One four-day test at the Bahrain International Circuit, 24 to 27 February 2027.',
    },
  ] as const;
}

export const Route = createFileRoute('/f1-2027-calendar')({
  loader: async () => {
    const [raceStartsAnswer] = await Promise.all([
      loadRaceStartsAnswer(),
      setStaticContentCacheHeaders(),
    ]);
    return { raceStartsAnswer };
  },
  component: F1Calendar2027Page,
  head: ({ loaderData }) => {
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
                mainEntity: faqs(loaderData?.raceStartsAnswer ?? '').map(
                  (faq) => ({
                    '@type': 'Question',
                    name: faq.question,
                    acceptedAnswer: { '@type': 'Answer', text: faq.answer },
                  }),
                ),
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

function F1Calendar2027Page() {
  const { raceStartsAnswer } = Route.useLoaderData();
  const sprints = sprintRounds();
  const opener = CALENDAR_2027[0];
  const finale = CALENDAR_2027[CALENDAR_2027.length - 1];

  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <header>
          <h1 className="night-title">The 2027 F1 calendar</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-text sm:text-lg">
            The FIA World Motor Sport Council approved the 2027 calendar on{' '}
            {CALENDAR_2027_ANNOUNCED_LABEL} and Formula 1 published it the same
            day. That is {CALENDAR_2027.length} rounds, from Bahrain on{' '}
            {opener.dates} to Abu Dhabi on {finale.dates}, with {sprints.length}{' '}
            sprint weekends.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <a href="#start-times" className={PAGE_LINK}>
              Start times
            </a>
            <a href="#support-series" className={PAGE_LINK}>
              F2 and F3 weekend dates
            </a>
            <Link to="/f1-2027-driver-line-up" className={PAGE_LINK}>
              The 2027 driver line-up
            </Link>
          </div>
          <p className="mt-4 text-sm text-text-soft">
            Last reviewed {CALENDAR_2027_REVIEWED_LABEL}
          </p>
        </header>

        <section aria-labelledby="every-round" className="mt-10">
          <h2 id="every-round" className="gpp-display-h2 mb-5">
            Every round
          </h2>
          <StandingsTableFrame label="2027 calendar">
            <table className="night-table w-full min-w-[20rem] text-sm sm:min-w-[40rem]">
              <caption className="sr-only">
                The 2027 Formula 1 calendar: every round with its venue, dates
                and whether it runs a sprint.
              </caption>
              <thead>
                <tr className="text-left">
                  <th
                    scope="col"
                    className="px-2 py-2.5 text-xs font-bold text-text-muted sm:px-4"
                  >
                    Rd
                  </th>
                  <th
                    scope="col"
                    className="px-2 py-2.5 text-xs font-bold text-text-muted sm:px-4"
                  >
                    Grand Prix
                  </th>
                  <th
                    scope="col"
                    className="px-2 py-2.5 text-right text-xs font-bold text-text-muted sm:px-4"
                  >
                    Dates
                  </th>
                </tr>
              </thead>
              <tbody>
                {CALENDAR_2027.map((round) => (
                  <tr key={round.round}>
                    <td className="gpp-mono w-10 px-2 py-3 text-lg font-black text-text-soft sm:w-14 sm:px-4 sm:text-xl">
                      {round.round}
                    </td>
                    <th
                      scope="row"
                      className="px-2 py-3 text-left font-bold text-text sm:px-4"
                    >
                      <span className="flex items-center gap-3 sm:gap-4">
                        <RoundFlag slug={round.slug} />
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-base font-black sm:text-lg">
                            {round.name}
                            {round.sprint ? <SprintBadge /> : null}
                          </span>
                          {/* The venue sits under the name rather than in a
                              column of its own: a fourth column leaves the
                              dates two words a line on a phone, and rendering
                              it in both places put every venue into the page
                              twice. */}
                          <span className="mt-0.5 block text-xs text-text-muted sm:text-sm">
                            {round.venue}
                          </span>
                        </span>
                      </span>
                    </th>
                    <td className="px-2 py-3 text-right font-bold text-text sm:px-4 sm:text-base sm:whitespace-nowrap">
                      {round.dates}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </StandingsTableFrame>
        </section>

        <section
          aria-labelledby="start-times"
          className="mt-14 scroll-mt-20 sm:mt-20"
        >
          <h2 id="start-times" className="gpp-display-h2 mb-5">
            Start times
          </h2>
          <p className="gpp-reading-copy mb-5 max-w-3xl text-text-soft">
            The FIA published start times for every session on 9 December 2026.
            These are local times at each circuit. Practice times are on each
            round&rsquo;s page.
          </p>
          <StandingsTableFrame label="2027 start times">
            <table className="night-table w-full min-w-[36rem] text-sm">
              <caption className="sr-only">
                2027 Formula 1 start times in local time: sprint qualifying,
                sprint, qualifying and race for every round.
              </caption>
              <thead>
                <tr className="text-left">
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
                      className="px-2 py-2.5 text-xs font-bold text-text-muted sm:px-4"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {F1_RACES_2027.map((race) => (
                  <tr key={race.slug}>
                    <th
                      scope="row"
                      className="px-3 py-3 text-left font-bold sm:px-4"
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
                          className="gpp-mono px-3 py-3 whitespace-nowrap text-text-muted sm:px-4"
                        >
                          {iso ? (
                            localStart(iso, race.slug)
                          ) : (
                            <span aria-label="No sprint">—</span>
                          )}
                        </td>
                      ),
                    )}
                    <td className="gpp-mono px-3 py-3 whitespace-nowrap text-text-muted sm:px-4">
                      {localStart(race.qualiDate, race.slug)}
                    </td>
                    <td className="gpp-mono px-3 py-3 font-black whitespace-nowrap text-text sm:px-4">
                      {localStart(race.raceDate, race.slug)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </StandingsTableFrame>
          <p className="gpp-reading-meta mt-4 max-w-3xl text-text-muted">
            Las Vegas runs a day early, so its race is on Saturday night.
            Daylight saving ends in Australia overnight before the race. Dates
            and times can still be amended before the season starts, as they are
            most years.
          </p>
        </section>

        <section
          aria-labelledby="support-series"
          className="mt-14 scroll-mt-20 sm:mt-20"
        >
          <h2 id="support-series" className="gpp-display-h2 mb-5">
            F2 and F3 in 2027
          </h2>
          <p className="gpp-reading-copy mb-5 max-w-3xl text-text-soft">
            Formula 2 and Formula 3 published their calendars on 5 October 2026.
            All 14 F2 rounds and ten F3 rounds share a weekend with F1. Both
            calendars list Thursday starts in Montréal and Monaco; F3 finishes
            in Istanbul, while F2 continues to Abu Dhabi.
          </p>
          <p className="gpp-reading-meta mb-5 text-text-soft">
            Official announcements:{' '}
            <a
              href={SUPPORT_CALENDAR_2027_SOURCES.f2}
              className="night-link text-text"
            >
              2027 Formula 2 calendar
            </a>{' '}
            and{' '}
            <a
              href={SUPPORT_CALENDAR_2027_SOURCES.f3}
              className="night-link text-text"
            >
              2027 Formula 3 calendar
            </a>
            .
          </p>
          <StandingsTableFrame label="2027 support-series weekends">
            <table className="night-table w-full min-w-[28rem] text-sm">
              <caption className="sr-only">
                2027 support-series weekends at F1 venues, with F2 and F3 round
                numbers.
              </caption>
              <thead>
                <tr className="text-left">
                  {['Venue', 'Support dates', 'F2 round', 'F3 round'].map(
                    (label) => (
                      <th
                        key={label}
                        scope="col"
                        className="px-2 py-2.5 text-xs font-bold text-text-muted sm:px-4"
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
                    <tr key={support.slug}>
                      <th
                        scope="row"
                        className="px-2 py-3 text-left font-bold text-text sm:px-4"
                      >
                        {round.venue}
                        {support.condition ? (
                          <span className="gpp-reading-meta mt-1 block text-text-muted">
                            {support.condition}
                          </span>
                        ) : null}
                      </th>
                      <td className="px-3 py-3 whitespace-nowrap text-text-muted sm:px-4">
                        {support.dates}
                      </td>
                      <td className="gpp-mono px-3 py-3 text-text-muted sm:px-4">
                        {support.f2Round}
                      </td>
                      <td className="gpp-mono px-3 py-3 text-text-muted sm:px-4">
                        {support.f3Round ?? (
                          <span aria-label="No F3 round">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </StandingsTableFrame>
          <p className="gpp-reading-copy mt-4 max-w-3xl text-text-muted">
            F1 Academy published a seven-round{' '}
            <a
              href={SUPPORT_CALENDAR_2027_SOURCES.academy}
              className="night-link text-text"
            >
              2027 calendar
            </a>{' '}
            on 10 November 2026. It starts in Jeddah on 19 to 21 March and
            finishes in Las Vegas on 18 to 20 November, with the Hungaroring as
            its new venue.
          </p>
        </section>
      </div>

      <ReadingSurface>
        <section aria-labelledby="what-changed">
          <h2 id="what-changed" className={READING_HEADING}>
            What changed from 2026
          </h2>
          <p className="gpp-reading-copy mt-4">
            Portugal comes back at Portimão in mid-June and Türkiye comes back
            at Istanbul Park at the start of October, both for the first time
            since 2021. Formula 1 has signed Istanbul on a deal that runs to the
            end of 2031. The Dutch Grand Prix at Zandvoort has ended.
            Barcelona-Catalunya now alternates with Spa, so it sits out 2027 and
            returns in 2028. Madrid keeps the Spanish Grand Prix name.
          </p>
          <p className="gpp-reading-copy mt-4">
            The larger change is the sprint. There were six in 2026 and there
            are {sprints.length} in 2027. Bahrain, Australia, Japan, Monaco and
            Abu Dhabi run one for the first time, Italy, Brazil and Qatar bring
            theirs back, and Canada and Great Britain keep theirs. China, Miami
            and Singapore lose theirs. Monaco is the surprise of the ten, and
            the first and last rounds of a season have never both been sprints
            before. Pre-season testing shrinks to a single four-day run at
            Sakhir from 24 to 27 February.
          </p>
          <p className="gpp-reading-copy mt-4">
            A sprint weekend is four sessions to predict rather than two.{' '}
            <Link to="/how-to-play" className="night-link text-rd-head">
              What happens across a race weekend
            </Link>{' '}
            covers the order they run in.
          </p>
        </section>

        <QuestionList
          id="questions"
          heading="Questions"
          items={faqs(raceStartsAnswer)}
          className="mt-14"
        />
      </ReadingSurface>

      <div className="mx-auto max-w-5xl space-y-12 px-4 py-12">
        <PicksCallToAction placement="f1_calendar_2027" />
        <F1StorePageLink
          page="calendars-2027"
          text="The 2027 wall calendars from F1 and the teams are on the F1 Store."
          label="Shop the F1 Store"
          placement="calendar"
        />
        <PageLinks label="The 2027 rounds and grid">
          <Link to="/races" className={PAGE_LINK}>
            The 2027 race pages
          </Link>
          <Link to="/f1-2027-driver-line-up" className={PAGE_LINK}>
            The 2027 driver line-up
          </Link>
        </PageLinks>
      </div>
    </div>
  );
}
