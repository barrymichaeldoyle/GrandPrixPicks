import { splitDriverName } from '@grandprixpicks/shared/driverName';
import { api } from '@convex-generated/api';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import type { FunctionReturnType } from 'convex/server';

import { OffSeasonReminder } from '@/components/OffSeasonReminder';
import { CodePlate } from '@/components/night/CodePlate';
import { TeamCar } from '@/components/night/TeamCar';
import { PageHeader } from '@/components/PageHeader';
import { PAGE_LINK, PageLinks } from '@/components/PageLinks';
import { primaryButtonStyles } from '@/components/Button/Button';
import { upcomingSeason } from '@/lib/nextSeason';
import { RaceFlag } from '@/components/RaceFlag';
import {
  DeferredRaceWriteupPicks,
  RACE_WRITEUP_PICKS_ANCHOR,
} from '@/components/race-writeups/DeferredRaceWriteupPicks';
import { RaceWriteupWeekendSchedule } from '@/components/race-writeups/RaceWriteupWeekendSchedule';
import { abbreviateGrandPrix, displayTeamName } from '@/lib/display';
import { setRaceDataCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import { ScoringBands } from '@/components/ScoringBands';
import {
  getRaceWriteupPhase,
  isRaceWriteupLive,
  raceWriteupPrimaryAction,
} from '@/lib/raceWriteupPhase';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { routeQuery } from '@/lib/routeQuery';
import {
  breadcrumbSchema,
  pageMeta,
  raceOgImageUrl,
  siteConfig,
  sportsEventSchema,
} from '@/lib/site';

import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import {
  formatDayMonth,
  NEXT_SEASON_OPENER,
  seasonPicksPhase,
  startLights,
} from '@grandprixpicks/shared/startLights';
import { seasonPicksLockAt } from '@grandprixpicks/shared/seasonPicks';

const PATH = '/f1-predictions-this-weekend';

/**
 * The evergreen entry point for "F1 predictions" as a search intent.
 *
 * Search Console says race pages rank top-10 (`/races/italy-2026` at 7.2,
 * `/races/madrid-2026` at 5.9) while the category head terms land on the
 * homepage and stall: `f1 picks` at 45.2, `formula 1 picks` at 59.0. Nothing on
 * the site was actually *about* making picks; the homepage is half landing page
 * and half dashboard, and the race pages are named after one Grand Prix each.
 *
 * So this is one stable URL that always describes the next round.
 *
 * When the round has a write-up, the page hands the reader to it: that is
 * where the weekend is explained, and it carries its own picker below the
 * article. The header's one button goes there. The round's Top 5 picker still
 * sits on this page, below the schedule, for the reader who came to pick
 * rather than to read, and it takes the header button only when there is no
 * write-up to send anyone to.
 *
 * It is still not a second race page. Results and duels stay on
 * `/races/$raceSlug`, which is linked from beside the picker.
 */

type NextRace = FunctionReturnType<typeof api.races.getQuickPickRace>;
type Driver = FunctionReturnType<typeof api.drivers.listDrivers>[number];

/**
 * How close a race has to be for "this weekend" to be true.
 *
 * The URL and title carry the phrase because that is what people search, but
 * the heading is read by a person, and a page announcing "this weekend" during
 * a three-week summer gap is simply wrong. Measured from the loader's clock so
 * the server and the client agree on which heading they rendered.
 */
const THIS_WEEKEND_MS = 7 * 24 * 60 * 60 * 1000;

function isThisWeekend(race: NextRace, now: number): boolean {
  return race !== null && race.raceStartAt - now <= THIS_WEEKEND_MS;
}

function headingFor(race: NextRace, now: number): string {
  if (!race) {
    return 'F1 predictions';
  }
  return isThisWeekend(race, now)
    ? 'F1 predictions this weekend'
    : `F1 predictions: ${race.name}`;
}

/**
 * Between seasons: when predictions open again, which is what a reader who
 * lands here in December came to find out. Season picks first (from 22 Dec
 * 2026 for 2027), then round 1, which opens when season picks lock at testing
 * (`weekendPicksOpenAt`).
 */
function offSeasonOpening(now: number) {
  const season = upcomingSeason(now);
  const picks = seasonPicksPhase(now, season);
  const lockAt = seasonPicksLockAt(season);
  const roundOne =
    NEXT_SEASON_OPENER.season === season
      ? `${NEXT_SEASON_OPENER.name} Grand Prix`
      : 'round 1';
  const roundOneOpens =
    lockAt !== null && now < lockAt
      ? `${roundOne} picks open when testing starts on ${formatDayMonth(lockAt)}`
      : `${roundOne} picks open soon`;
  const line =
    picks?.phase === 'soon'
      ? `${season} season picks open ${picks.opens ? `on ${picks.opens}` : 'soon'}: predict the championship Top 5 and every team-mate battle. ${roundOneOpens}.`
      : picks?.phase === 'open'
        ? `${season} season picks are open until ${picks.locks}: predict the championship Top 5 and every team-mate battle. ${roundOneOpens}.`
        : `${roundOneOpens}.`;
  return { season, picks, line };
}

/**
 * The dated milestones to round 1, as rows: the gantry's lights
 * (`startLights`) without the two undated ones, labelled for a reader who
 * has not seen the gantry.
 */
function offSeasonDates(
  now: number,
  season: number,
  opener: typeof NEXT_SEASON_OPENER | null,
) {
  const labels: Record<string, string> = {
    picks: `${season} season picks open`,
    testing: opener
      ? `Testing starts: season picks lock and ${opener.name} Grand Prix picks open`
      : 'Testing starts: season picks lock',
    'round-1': opener ? `${opener.name} Grand Prix` : 'Round 1',
  };
  return startLights(now, season, opener).flatMap((light) =>
    light.date === null
      ? []
      : [
          {
            key: light.key,
            date: light.date,
            label: labels[light.key] ?? light.label,
            past: light.lit,
            // The opener's row links to its race page. This hub ranks for
            // "f1 predictions" all winter, and that page is the one that has
            // to be indexed and ranking a week before round 1.
            raceSlug:
              light.key === 'round-1' && opener
                ? `${opener.slug}-${opener.season}`
                : null,
          },
        ],
  );
}

function descriptionFor(race: NextRace, now: number): string {
  if (!race) {
    const { line } = offSeasonOpening(now);
    // The season picks line already runs to 150-160 characters; the tagline
    // took it past 190 and Google cut it mid-sentence.
    return line.length > 100
      ? line
      : `${line} Free to play, with a global leaderboard.`;
  }
  return `Pick your top 5 for the ${race.name} before the first session locks. Free to play, with a global leaderboard and private leagues.`;
}

/** Drivers arrive in championship-team order, so grouping preserves it. */
function groupByTeam(drivers: readonly Driver[]) {
  const teams: { team: string; drivers: Driver[] }[] = [];
  for (const driver of drivers) {
    const team = driver.team ?? 'Unknown';
    const last = teams.at(-1);
    if (last?.team === team) {
      last.drivers.push(driver);
    } else {
      teams.push({ team, drivers: [driver] });
    }
  }
  return teams;
}

export const Route = createFileRoute('/f1-predictions-this-weekend')({
  component: PredictionsThisWeekendPage,
  loader: async ({ context }) => {
    await setRaceDataCacheHeaders();

    // `getQuickPickRace`, not `getNextRace`: once the first session locks on
    // Friday, the next *submittable* race is the round after this one, and a
    // page called "this weekend" would spend the whole weekend pointing at the
    // wrong Grand Prix.
    const now = Date.now();
    const race = await context.queryClient.ensureQueryData(
      routeQuery(api.races.getQuickPickRace, {}),
    );

    // The pick pool as it stands for this round, so a stand-in appears in place
    // of the driver they are replacing. `includeNotRacing` stays off: this page
    // resolves no saved picks, so a driver without a seat has no business here.
    // Between seasons, the next season's round 1 grid: it is seeded as soon as
    // the line-up is declared, and its pairs are the team-mate battles season
    // picks ask about.
    const opener =
      NEXT_SEASON_OPENER.season === upcomingSeason(now)
        ? NEXT_SEASON_OPENER
        : null;
    const gridFor = race ?? opener;
    const drivers = gridFor
      ? await context.queryClient.ensureQueryData(
          routeQuery(api.drivers.listDrivers, {
            round: gridFor.round,
            season: gridFor.season,
          }),
        )
      : [];

    return { race, drivers, now };
  },
  head: ({ loaderData }) => {
    const race = loaderData?.race ?? null;
    // "Free" because "free f1 predictions this weekend" is the page's
    // second query on Search Console (position 5 in October 2026) and the
    // word was only in the description.
    const title = 'Free F1 Predictions This Weekend | Grand Prix Picks';
    const description = descriptionFor(race, loaderData?.now ?? Date.now());
    const circuit = race ? getCircuitForRace(race.slug) : null;

    const meta = pageMeta({
      title,
      description,
      path: PATH,
      image: race ? raceOgImageUrl(race.slug) : undefined,
      imageAlt: race
        ? `Grand Prix Picks race card for the ${race.season} ${race.name}.`
        : undefined,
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
                '@id': `${siteConfig.url}${PATH}#page`,
                url: `${siteConfig.url}${PATH}`,
                name: 'F1 predictions this weekend',
                description,
                inLanguage: 'en',
                isPartOf: { '@id': `${siteConfig.url}/#app` },
                ...(race && circuit
                  ? {
                      // The event belongs to the race page: same `@id` and
                      // `url`, so search reads one event owned by that page,
                      // not two pages claiming it. The hub owns "f1 picks this
                      // weekend", the race page the race.
                      about: sportsEventSchema({
                        name: `${race.season} ${race.name}`,
                        startAt: race.raceStartAt,
                        path: `/races/${race.slug}`,
                        description,
                        image: raceOgImageUrl(race.slug),
                        location: circuit,
                        cancelled: race.status === 'cancelled',
                      }),
                    }
                  : {}),
              },
              breadcrumbSchema(PATH, [
                { name: 'Races', path: '/races' },
                { name: 'F1 predictions this weekend', path: PATH },
              ]),
            ],
          }),
        },
      ],
    };
  },
});

function PredictionsThisWeekendPage() {
  const {
    race: initialRace,
    drivers: initialDrivers,
    now,
  } = Route.useLoaderData();

  // Also the observer that keeps the loader's cache entries subscribed; without
  // it they sit unwatched behind an infinite stale time and the page never
  // notices a race locking.
  const { data: liveRace } = useQuery(
    routeQuery(api.races.getQuickPickRace, {}),
  );
  // Explicitly `undefined`, not `??`: this query returns `null` for "no race is
  // scheduled", and `??` would treat that answer as no answer and keep showing
  // the loader's race after the last round of the season had run.
  const race = liveRace !== undefined ? liveRace : initialRace;
  const offSeasonOpener =
    NEXT_SEASON_OPENER.season === upcomingSeason(now)
      ? NEXT_SEASON_OPENER
      : null;
  const gridFor = race ?? offSeasonOpener;
  const { data: liveDrivers } = useQuery({
    ...routeQuery(api.drivers.listDrivers, {
      round: gridFor?.round,
      season: gridFor?.season,
    }),
    enabled: gridFor !== null,
  });
  const drivers = liveDrivers ?? initialDrivers;

  const circuit = race ? getCircuitForRace(race.slug) : null;
  const countryCode = race ? getCountryCodeForRace(race) : null;
  const teams = groupByTeam(drivers);

  // The loader's clock, like `headingFor` above, so the server and the client
  // agree on whether this round is still open. `getQuickPickRace` can return a
  // race that has already locked, and offering a picker for it would be a
  // promise the mutation refuses to keep.
  const phase = race ? getRaceWriteupPhase(race, now) : null;
  const picksOpen = phase !== null && isRaceWriteupLive(phase);
  // "Italian GP", not "Monza": the venue reads better but a hub covers every
  // round, including the ones whose circuit locality is not what anyone calls
  // the weekend (Sepang's is Kuala Lumpur).
  const venueName = race ? abbreviateGrandPrix(race.name) : '';
  function trackPrimaryAction(destination: 'picks_anchor' | 'race_page') {
    captureAnalyticsEvent('public_page_cta_clicked', {
      destination,
      placement: 'predictions_hub',
      race_slug: race?.slug,
    });
  }
  const offSeason = offSeasonOpening(now);

  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <PageHeader
          title={headingFor(race, now)}
          subtitle={
            race ? (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base">
                {countryCode ? (
                  <RaceFlag countryCode={countryCode} size="sm" />
                ) : null}
                <span className="text-text">
                  Round {race.round}, {race.season}
                </span>
                {circuit ? (
                  <>
                    {/* Own line on a phone: wrapping left the dot dangling
                        at the end of the round. */}
                    <span
                      aria-hidden
                      className="hidden text-text-muted sm:inline"
                    >
                      ·
                    </span>
                    <span className="basis-full text-text-muted sm:basis-auto">
                      {circuit.name}, {circuit.locality}
                    </span>
                  </>
                ) : null}
              </p>
            ) : (
              <p className="max-w-3xl text-base text-pretty">
                {offSeason.picks
                  ? `Predict the ${offSeason.season} championship Top 5 and every team-mate battle before testing, then pick each race weekend from round 1.`
                  : offSeason.line}
              </p>
            )
          }
          actions={
            race && phase ? (
              picksOpen ? (
                <a
                  href={`#${RACE_WRITEUP_PICKS_ANCHOR}`}
                  onClick={() => trackPrimaryAction('picks_anchor')}
                  className={primaryButtonStyles('lg')}
                  data-page-cta="true"
                >
                  {raceWriteupPrimaryAction(phase, venueName, true)}
                </a>
              ) : (
                <Link
                  to="/races/$raceSlug"
                  params={{ raceSlug: race.slug }}
                  onClick={() => trackPrimaryAction('race_page')}
                  className={primaryButtonStyles('lg')}
                  data-page-cta="true"
                >
                  {raceWriteupPrimaryAction(phase, venueName, true)}
                </Link>
              )
            ) : null
          }
        />

        {/* Between seasons the one thing to do here is be told when picks
            open, or, while season picks are open, make them. */}
        {!race ? (
          offSeason.picks?.phase === 'open' ? (
            // Home, not a sign-in: a visitor makes the picks there before
            // having an account (`GuestSeasonPicks`).
            <Link
              to="/"
              className={`${primaryButtonStyles('lg')}`}
              data-page-cta="true"
            >
              Make your season picks
            </Link>
          ) : (
            <OffSeasonReminder season={offSeason.season} className="max-w-md" />
          )
        ) : null}

        {!race ? (
          <section className="mt-14" aria-labelledby="key-dates">
            <h2 id="key-dates" className="gpp-display-h2">
              Key dates
            </h2>
            <ol className="mt-5 max-w-xl space-y-2">
              {offSeasonDates(now, offSeason.season, offSeasonOpener).map(
                (row) => (
                  <li
                    key={row.key}
                    className="night-row flex items-center gap-4 px-4 py-3"
                  >
                    <span className="gpp-mono w-16 shrink-0 text-base font-black text-accent">
                      {row.date}
                    </span>
                    <span
                      className={
                        row.past
                          ? 'text-base text-text-muted'
                          : 'text-base font-bold text-text'
                      }
                    >
                      {row.raceSlug ? (
                        <Link
                          to="/races/$raceSlug"
                          params={{ raceSlug: row.raceSlug }}
                          className="night-link"
                        >
                          {row.label}
                        </Link>
                      ) : (
                        row.label
                      )}
                    </span>
                  </li>
                ),
              )}
            </ol>
          </section>
        ) : null}

        {race && circuit ? (
          <div className="mt-8">
            <RaceWriteupWeekendSchedule
              race={race}
              timeZone={circuit.timeZone}
              timeZoneLabel="Track time"
            />
          </div>
        ) : null}

        {race && phase && picksOpen ? (
          // Spaced off the schedule: flush, the two cards read as one shape.
          <div className="mt-10">
            <DeferredRaceWriteupPicks
              phase={phase}
              raceId={race._id}
              round={race.round}
              season={race.season}
              raceSlug={race.slug}
              surface="predictions_hub"
              venueName={venueName}
            />
          </div>
        ) : null}

        {/* Kept alongside the picker rather than folded into it. The picker is
            a flat pool that hydrates on the client; this is the grid by team,
            and it is the only driver content a crawler sees on the page.

            Pairs, not a pool: the two names on a row are the team-mate battle
            that row's drivers contest, so the section that tells a crawler who
            is racing is also the one that shows a reader what the second game
            is played on. Numbers and full names because three-letter codes
            mean nothing to someone arriving from a search result. */}
        {teams.length > 0 ? (
          <section className="mt-14" aria-labelledby="round-line-up">
            <h2 id="round-line-up" className="gpp-display-h2">
              {race ? 'The grid for this round' : `The ${gridFor?.season} grid`}
            </h2>
            <ul className="mt-5 grid gap-2 sm:grid-cols-2">
              {teams.map(({ team, drivers: lineup }) => (
                <li key={team} className="night-row px-3 py-3 sm:px-4">
                  <span className="flex items-center gap-3">
                    <TeamCar team={team} className="max-w-14 shrink-0" />
                    <span className="text-lg font-black text-text">
                      {displayTeamName(team)}
                    </span>
                  </span>
                  <span className="mt-2.5 grid grid-cols-2 gap-3 text-sm sm:text-base">
                    {lineup.map((driver) => (
                      <span
                        key={driver.code}
                        className="flex min-w-0 items-center gap-2"
                      >
                        <CodePlate code={driver.code} team={team} size="sm" />
                        <span className="min-w-0 leading-tight wrap-anywhere text-text">
                          <span className="block">
                            {splitDriverName(driver.displayName).first}{' '}
                          </span>
                          {splitDriverName(driver.displayName).last}
                          {driver.number ? (
                            <span className="ml-1.5 text-sm text-text-muted tabular-nums">
                              {driver.number}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="mt-14" aria-labelledby="how-picks-score">
          <h2 id="how-picks-score" className="gpp-display-h2">
            How picks score
          </h2>
          <ScoringBands className="mt-6 md:grid-cols-3" />
          <p className="gpp-reading-copy mt-6 max-w-3xl text-text">
            Your Top 5 can score up to 25 points a session. Each session locks
            at its scheduled start time, so you can still change your race picks
            after qualifying has locked.
          </p>
          <Link
            to="/how-to-play"
            className="night-btn night-btn-dark night-btn-md mt-5"
          >
            See the full rules
          </Link>
        </section>

        {/* The team-mate game used to be described here, in prose, on a page
            that could not play it. The picker above plays it, so what is left
            worth linking is the season's records, which belong with the other
            related pages rather than in a section of their own. */}
        <PageLinks label="Related" className="mt-14">
          {race ? (
            <Link to="/races" className={PAGE_LINK}>
              Full {race.season} race calendar
            </Link>
          ) : (
            <Link to="/f1-2027-calendar" className={PAGE_LINK}>
              The 2027 calendar
            </Link>
          )}
          <Link to="/f1-team-mate-battles" className={PAGE_LINK}>
            Team-mate battle records
          </Link>
          <Link to="/leaderboard" className={PAGE_LINK}>
            Global leaderboard
          </Link>
          <Link to="/f1-standings" className={PAGE_LINK}>
            F1 championship standings
          </Link>
        </PageLinks>
      </div>
    </div>
  );
}
