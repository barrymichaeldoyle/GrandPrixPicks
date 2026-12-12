import { api } from '@convex-generated/api';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Fragment } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { FunctionReturnType } from 'convex/server';
import { ArrowDown, ArrowRight } from 'lucide-react';

import { OffSeasonReminder } from '@/components/OffSeasonReminder';
import { PageHeader } from '@/components/PageHeader';
import { SignInActionButton } from '@/integrations/clerk/SignInActionButton';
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
import { getRaceWriteup } from '@/lib/raceWriteups';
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
import { FALLBACK_TEAM_COLOR, TEAM_COLORS } from '@/lib/teamColors';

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
 * lands here in December came to find out. Season picks first (from 1 Jan for
 * 2027), then round 1, which opens when season picks lock at testing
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
                      // The event belongs to the race's write-up when there is
                      // one: same `@id` and `url`, so search reads one event
                      // owned by that page, not two pages claiming it. The hub
                      // owns "f1 picks this weekend", the write-up the race.
                      about: sportsEventSchema({
                        name: `${race.season} ${race.name}`,
                        startAt: race.raceStartAt,
                        path: getRaceWriteup(race.slug)?.to ?? PATH,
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

function teamColor(team: string): string {
  return TEAM_COLORS[team] || FALLBACK_TEAM_COLOR;
}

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
  const writeup = getRaceWriteup(race?.slug);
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
  function trackPrimaryAction(
    destination: 'race_writeup' | 'picks_anchor' | 'race_page',
  ) {
    captureAnalyticsEvent('public_page_cta_clicked', {
      destination,
      placement: 'predictions_hub',
      race_slug: race?.slug,
    });
  }
  const offSeason = offSeasonOpening(now);
  const actionClass =
    'inline-flex items-center gap-2 rounded-sm bg-accent px-4 py-2 text-base font-semibold text-text-on-accent transition-colors hover:bg-accent-hover';

  return (
    <div className="min-h-full bg-page">
      <div className="mx-auto max-w-(--page-max) px-4 py-6">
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
            race && writeup ? (
              <Link
                to={writeup.to}
                onClick={() => trackPrimaryAction('race_writeup')}
                className={actionClass}
                data-page-cta="true"
              >
                {writeup.cta}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            ) : race && phase ? (
              picksOpen ? (
                <a
                  href={`#${RACE_WRITEUP_PICKS_ANCHOR}`}
                  onClick={() => trackPrimaryAction('picks_anchor')}
                  className={actionClass}
                  data-page-cta="true"
                >
                  {raceWriteupPrimaryAction(phase, venueName, true)}
                  <ArrowDown className="h-4 w-4" aria-hidden />
                </a>
              ) : (
                <Link
                  to="/races/$raceSlug"
                  params={{ raceSlug: race.slug }}
                  onClick={() => trackPrimaryAction('race_page')}
                  className={actionClass}
                  data-page-cta="true"
                >
                  {raceWriteupPrimaryAction(phase, venueName, true)}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              )
            ) : null
          }
        />

        {/* Between seasons the one thing to do here is be told when picks
            open, or, while season picks are open, make them. */}
        {!race ? (
          offSeason.picks?.phase === 'open' ? (
            <SignInActionButton size="md" className="mt-6" data-page-cta="true">
              Make your season picks
            </SignInActionButton>
          ) : (
            <OffSeasonReminder
              season={offSeason.season}
              className="mt-6 max-w-md"
            />
          )
        ) : null}

        {!race ? (
          <section className="mt-10" aria-labelledby="key-dates">
            <h2
              id="key-dates"
              className="font-title text-xl font-semibold text-text"
            >
              Key dates
            </h2>
            <ol className="mt-5 max-w-xl border-t border-border">
              {offSeasonDates(now, offSeason.season, offSeasonOpener).map(
                (row) => (
                  <li
                    key={row.key}
                    className="flex items-baseline gap-4 border-b border-border py-3"
                  >
                    <span className="gpp-mono w-16 shrink-0 text-sm text-text-muted">
                      {row.date}
                    </span>
                    <span
                      className={
                        row.past
                          ? 'text-base text-text-muted'
                          : 'text-base text-text'
                      }
                    >
                      {row.raceSlug ? (
                        <Link
                          to="/races/$raceSlug"
                          params={{ raceSlug: row.raceSlug }}
                          className="underline decoration-border-strong underline-offset-4 hover:decoration-text"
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
          <section className="mt-10" aria-labelledby="round-line-up">
            <h2
              id="round-line-up"
              className="font-title text-xl font-semibold text-text"
            >
              {race ? 'The grid for this round' : `The ${gridFor?.season} grid`}
            </h2>
            <ul className="mt-5 grid border-t border-border sm:grid-cols-2 sm:gap-x-10">
              {teams.map(({ team, drivers: lineup }) => (
                <li
                  key={team}
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border py-3"
                >
                  <span className="flex min-w-32 items-baseline gap-2">
                    <span
                      aria-hidden
                      className="h-2 w-2 shrink-0 translate-y-px rounded-full"
                      style={{ backgroundColor: teamColor(team) }}
                    />
                    <span className="text-base font-semibold text-text">
                      {displayTeamName(team)}
                    </span>
                  </span>
                  {/* Two fixed columns rather than a wrapping row: the numbers
                      are the left edge of a timing sheet, and letting driver
                      names start wherever the previous one ended made eleven
                      rows of the same two facts look like eleven different
                      shapes. */}
                  <span className="grid flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-base sm:grid-cols-[auto_1fr_auto_1fr]">
                    {lineup.map((driver) => (
                      <Fragment key={driver.code}>
                        <span className="gpp-mono self-baseline text-right text-sm text-text-muted">
                          {driver.number ?? ''}
                        </span>
                        <span className="self-baseline text-text">
                          {driver.displayName}
                        </span>
                      </Fragment>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="mt-10" aria-labelledby="how-picks-score">
          <h2
            id="how-picks-score"
            className="font-title text-xl font-semibold text-text"
          >
            How picks score
          </h2>
          <ScoringBands className="mt-5 md:grid-cols-3" />
          <p className="mt-5 max-w-3xl text-lg leading-7 text-text-muted">
            Every session scores out of 25, and each one locks at its own start
            time, so qualifying can be settled while the race is still open.{' '}
            <Link
              to="/how-to-play"
              className="font-medium text-accent hover:underline"
            >
              See the full rules
            </Link>
            .
          </p>
        </section>

        {/* The team-mate game used to be described here, in prose, on a page
            that could not play it. The picker above plays it, so what is left
            worth linking is the season's records, which belong with the other
            related pages rather than in a section of their own. */}
        <nav className="mt-10 border-t border-border pt-6" aria-label="Related">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-base">
            <li>
              {race ? (
                <Link
                  to="/races"
                  className="font-medium text-accent hover:underline"
                >
                  Full {race.season} race calendar
                </Link>
              ) : (
                <Link
                  to="/f1-2027-calendar"
                  className="font-medium text-accent hover:underline"
                >
                  The 2027 calendar
                </Link>
              )}
            </li>
            <li>
              <Link
                to="/f1-team-mate-battles"
                className="font-medium text-accent hover:underline"
              >
                Team-mate battle records
              </Link>
            </li>
            <li>
              <Link
                to="/leaderboard"
                className="font-medium text-accent hover:underline"
              >
                Global leaderboard
              </Link>
            </li>
            <li>
              <Link
                to="/f1-standings"
                className="font-medium text-accent hover:underline"
              >
                F1 championship standings
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
