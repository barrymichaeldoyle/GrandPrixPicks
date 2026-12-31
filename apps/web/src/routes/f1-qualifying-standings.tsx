import { api } from '@convex-generated/api';
import { useQuery } from '@tanstack/react-query';
import type { FunctionReturnType } from 'convex/server';
import { createFileRoute, Link } from '@tanstack/react-router';

import { NoticeCard } from '@/components/NoticeCard';
import { PAGE_LINK, PageLinks } from '@/components/PageLinks';
import {
  READING_HEADING,
  READING_LINK,
} from '@/components/reading/readingClasses';
import { ReadingSurface } from '@/components/reading/ReadingSurface';
import { StandingsHeader } from '@/components/standings/StandingsHeader';
import {
  DriverCell,
  StandingsTableFrame,
  TeamCell,
} from '@/components/standings/StandingsTableFrame';
import { RankDelta } from '@/components/RankDelta';
import { setChampionshipCacheHeaders } from '@/lib/championshipCacheHeaders';
import { formatDateLong, type UserDateSettings } from '@/lib/date';
import { displayTeamName } from '@/lib/display';
import { routeQuery } from '@/lib/routeQuery';
import { breadcrumbSchema, pageMeta, siteConfig } from '@/lib/site';
import { PicksCallToAction } from '@/components/PicksCallToAction/PicksCallToAction';

export const Route = createFileRoute('/f1-qualifying-standings')({
  component: F1QualifyingStandingsPage,
  loader: async ({ context }) => {
    const [standings] = await Promise.all([
      context.queryClient.ensureQueryData(
        routeQuery(api.qualifyingChampionship.getQualifyingChampionship, {}),
      ),
      setChampionshipCacheHeaders(),
    ]);
    return { standings };
  },
  head: ({ loaderData }) => {
    const standings = loaderData?.standings;
    const season = standings?.season;
    const leader = standings?.drivers[0];
    const title = season
      ? `${season} F1 Qualifying Standings: If Only Qualifying Counted`
      : 'F1 Qualifying Standings: If Only Qualifying Counted';
    // Kept short enough that the longest driver name on the grid still leaves
    // it inside the 160-character SERP limit, like `/f1-standings`.
    const description = leader
      ? `${leader.displayName} ${standings?.seasonComplete ? 'won' : 'leads'} the ${season} F1 qualifying standings: the season scored on qualifying alone, with every driver's real championship position alongside.`
      : `The Formula 1 season scored on qualifying alone: drivers' and constructors' tables, with every driver's real World Championship position alongside.`;

    const scripts: { type: string; children: string }[] = [];
    if (standings && standings.drivers.length > 0) {
      const pageUrl = `${siteConfig.url}/f1-qualifying-standings`;
      scripts.push({
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebPage',
              '@id': pageUrl,
              url: pageUrl,
              name: `${standings.season} F1 Qualifying Championship`,
              description,
              ...(standings.lastUpdated
                ? {
                    dateModified: new Date(standings.lastUpdated).toISOString(),
                  }
                : {}),
            },
            breadcrumbSchema('/f1-qualifying-standings', [
              {
                name: 'Qualifying championship',
                path: '/f1-qualifying-standings',
              },
            ]),
            {
              '@type': 'ItemList',
              name: `${standings.season} F1 Qualifying Championship Standings`,
              description: `Formula 1 ${standings.season} season standings scored on qualifying results only.`,
              url: pageUrl,
              numberOfItems: standings.drivers.length,
              itemListOrder: 'https://schema.org/ItemListOrderAscending',
              itemListElement: standings.drivers.map((driver) => ({
                '@type': 'ListItem',
                position: driver.qualifyingPosition,
                name: driver.displayName,
                item: {
                  '@type': 'Person',
                  name: driver.displayName,
                  ...(driver.team
                    ? {
                        memberOf: {
                          '@type': 'SportsTeam',
                          name: driver.team,
                        },
                      }
                    : {}),
                },
              })),
            },
          ],
        }),
      });
    }

    return {
      ...pageMeta({
        title,
        description,
        path: '/f1-qualifying-standings',
        image: `${siteConfig.url}/og/qualifying-championship`,
        imageAlt: season
          ? `${season} Formula 1 qualifying championship standings`
          : 'Formula 1 qualifying championship standings',
      }),
      scripts,
    };
  },
});

type QualifyingChampionship = FunctionReturnType<
  typeof api.qualifyingChampionship.getQualifyingChampionship
>;
type DriverRow = QualifyingChampionship['drivers'][number];

/**
 * Pinned to a fixed locale and time zone, like `/f1-standings`: this document
 * is identical for every crawler and signed-out visitor, so a device-default
 * date would render one way on the server and another in the browser.
 */
const LAST_UPDATED_FORMAT: UserDateSettings = {
  locale: 'en-GB',
  timezone: 'UTC',
};

const sectionHeadingClass = 'gpp-display-h2 mb-5';
const headCellClass = 'px-2 py-2.5 text-xs font-bold text-text-muted sm:px-3';
const cellClass = 'px-2 py-2.5 sm:px-3';
const positionClass = 'gpp-mono text-base font-black text-text-soft sm:text-lg';
const pointsClass =
  'gpp-mono text-right text-base font-black text-text sm:text-lg';

/** The driver either table flatters most, the better qualifier on a tie. */
function widestGap(
  drivers: readonly DriverRow[],
  sign: 1 | -1,
): DriverRow | undefined {
  return drivers
    .filter((d) => Math.sign(d.delta) === sign)
    .sort(
      (a, b) =>
        Math.abs(b.delta) - Math.abs(a.delta) ||
        a.qualifyingPosition - b.qualifyingPosition,
    )[0];
}

/**
 * The page's story in two or three sentences: who wins on qualifying alone,
 * how that compares with the real championship, and the two drivers the
 * comparison treats most differently. Everything below is the evidence.
 */
function summary(
  drivers: readonly DriverRow[],
  roundsScored: number,
  seasonComplete: boolean,
): string {
  const leader = drivers[0];
  if (!leader) {
    return '';
  }
  const rounds = `${roundsScored} ${roundsScored === 1 ? 'round' : 'rounds'}`;
  const realLeader = leader.championshipPosition === 1;
  const lead = seasonComplete
    ? `${leader.displayName} tops it on ${leader.qualifyingPoints} points after ${rounds}, and ${realLeader ? 'also won the real championship' : `finished P${leader.championshipPosition} in the real one`}.`
    : `${leader.displayName} leads on ${leader.qualifyingPoints} points after ${rounds}, and is ${realLeader ? 'also leading the real championship' : `P${leader.championshipPosition} in the real one`}.`;

  const gainer = widestGap(drivers, 1);
  const loser = widestGap(drivers, -1);

  const gaps = [
    loser
      ? `${loser.displayName} is P${loser.championshipPosition} in the championship but P${loser.qualifyingPosition} here.`
      : null,
    gainer
      ? `${gainer.displayName} climbs from P${gainer.championshipPosition} to P${gainer.qualifyingPosition}.`
      : null,
  ].filter(Boolean);

  return [lead, ...gaps].join(' ');
}

/**
 * Where a driver or team sits in the real championship, with the gap to this
 * table beside it. One column rather than two: the gap is only readable next
 * to the position it is measured from.
 */
function RealPosition({
  position,
  delta,
}: {
  position: number;
  delta: number;
}) {
  return (
    <span className="inline-flex items-center justify-end gap-2">
      <span className="gpp-mono text-text-muted">P{position}</span>
      <span className="inline-flex w-7 justify-end">
        <RankDelta delta={delta} />
      </span>
    </span>
  );
}

function F1QualifyingStandingsPage() {
  const { standings: initialStandings } = Route.useLoaderData();
  // Also the observer that keeps the loader's cache entry subscribed; without
  // it the entry would sit unwatched behind an infinite stale time.
  const { data: liveStandings } = useQuery(
    routeQuery(api.qualifyingChampionship.getQualifyingChampionship, {}),
  );
  const standings = liveStandings ?? initialStandings;
  const {
    constructors,
    drivers,
    lastUpdated,
    roundsScored,
    season,
    seasonComplete,
  } = standings;
  const hasResults = drivers.length > 0 && roundsScored > 0;

  return (
    <div className="min-h-full">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <StandingsHeader
          title={`${season} F1 Qualifying Championship`}
          summary={
            hasResults
              ? `The ${season} season scored on qualifying alone. ${summary(drivers, roundsScored, seasonComplete)}`
              : `The ${season} season scored on qualifying alone.`
          }
          drivers={hasResults ? drivers : []}
        >
          {hasResults && lastUpdated ? (
            <p className="mt-4 text-sm text-text-soft">
              Updated{' '}
              <time dateTime={new Date(lastUpdated).toISOString()}>
                {formatDateLong(lastUpdated, LAST_UPDATED_FORMAT)}
              </time>
            </p>
          ) : null}
        </StandingsHeader>

        {hasResults ? (
          <div className="mt-10 space-y-14 sm:mt-14">
            <section aria-labelledby="qualifying-drivers">
              <h2 id="qualifying-drivers" className={sectionHeadingClass}>
                Drivers
              </h2>
              <StandingsTableFrame
                label={`${season} qualifying table, drivers`}
              >
                <table className="night-table standings-compact w-full text-sm">
                  <caption className="sr-only">
                    {season} Formula 1 drivers scored on qualifying results
                    only, with poles, points and each driver's position in the
                    real World Championship.
                  </caption>
                  <thead className="text-left">
                    <tr>
                      <th scope="col" className={`${headCellClass} w-10`}>
                        Pos
                      </th>
                      <th scope="col" className={headCellClass}>
                        Driver
                      </th>
                      <th
                        scope="col"
                        className={`${headCellClass} hidden text-right sm:table-cell`}
                      >
                        Poles
                      </th>
                      <th scope="col" className={`${headCellClass} text-right`}>
                        Points
                      </th>
                      <th scope="col" className={`${headCellClass} text-right`}>
                        Real
                        <span className="hidden sm:inline"> championship</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {drivers.map((driver) => (
                      <tr key={driver.driverId}>
                        <td className={`${cellClass} ${positionClass}`}>
                          {driver.qualifyingPosition}
                        </td>
                        <th
                          scope="row"
                          className={`${cellClass} text-left font-normal`}
                        >
                          <DriverCell
                            code={driver.code}
                            team={driver.team}
                            nationality={driver.nationality}
                            name={driver.displayName}
                          >
                            {driver.team ? (
                              <span className="block text-xs text-text-muted sm:text-sm">
                                {displayTeamName(driver.team)}
                              </span>
                            ) : null}
                          </DriverCell>
                        </th>
                        <td
                          className={`${cellClass} gpp-mono hidden text-right text-text-muted sm:table-cell`}
                        >
                          {driver.wins}
                        </td>
                        <td className={`${cellClass} ${pointsClass}`}>
                          {driver.qualifyingPoints}
                        </td>
                        <td className={`${cellClass} text-right`}>
                          <RealPosition
                            position={driver.championshipPosition}
                            delta={driver.delta}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </StandingsTableFrame>
            </section>

            {constructors.length > 0 && (
              <section aria-labelledby="qualifying-constructors">
                <h2
                  id="qualifying-constructors"
                  className={sectionHeadingClass}
                >
                  Constructors
                </h2>
                <StandingsTableFrame
                  label={`${season} qualifying table, constructors`}
                >
                  <table className="night-table standings-compact w-full text-sm">
                    <caption className="sr-only">
                      {season} Formula 1 constructors scored on qualifying
                      results only, with each team's position in the real World
                      Constructors' Championship.
                    </caption>
                    <thead className="text-left">
                      <tr>
                        <th scope="col" className={`${headCellClass} w-10`}>
                          Pos
                        </th>
                        <th scope="col" className={headCellClass}>
                          Team
                        </th>
                        <th
                          scope="col"
                          className={`${headCellClass} text-right`}
                        >
                          Points
                        </th>
                        <th
                          scope="col"
                          className={`${headCellClass} text-right`}
                        >
                          Real
                          <span className="hidden sm:inline">
                            {' '}
                            championship
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {constructors.map((team) => (
                        <tr key={team.team}>
                          <td className={`${cellClass} ${positionClass}`}>
                            {team.qualifyingPosition}
                          </td>
                          <th
                            scope="row"
                            className={`${cellClass} text-left font-normal`}
                          >
                            <TeamCell team={team.team} />
                          </th>
                          <td className={`${cellClass} ${pointsClass}`}>
                            {team.qualifyingPoints}
                          </td>
                          <td className={`${cellClass} text-right`}>
                            <RealPosition
                              position={team.championshipPosition}
                              delta={team.delta}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </StandingsTableFrame>
              </section>
            )}
          </div>
        ) : (
          <NoticeCard
            className="mt-8"
            description={`No ${season} qualifying results yet.`}
          />
        )}
      </div>

      <ReadingSurface>
        <section aria-labelledby="how-scoring-works">
          <h2 id="how-scoring-works" className={READING_HEADING}>
            How scoring works
          </h2>
          <div className="gpp-reading-copy mt-4 space-y-3">
            <p>
              Qualifying is scored like a Grand Prix, from 25 points for pole
              down to 1 for tenth. Sprint qualifying is scored like a sprint,
              from 8 points down to 1.
            </p>
            <p>
              Points stay with the team a driver qualified for at that round.
              Grid penalties don’t change qualifying results.{' '}
              <Link to="/results-policy" className={READING_LINK}>
                Results and penalties policy
              </Link>
            </p>
          </div>
        </section>
      </ReadingSurface>

      <div className="mx-auto max-w-5xl px-4 py-12">
        <PicksCallToAction placement="f1_qualifying_standings" />
        <PageLinks label="More F1 data" className="mt-12">
          <Link to="/f1-standings" className={PAGE_LINK}>
            {season} F1 championship standings
          </Link>
          <Link to="/f1-team-mate-battles" className={PAGE_LINK}>
            Team-mate qualifying battles
          </Link>
          <Link to="/races" className={PAGE_LINK}>
            {season} race calendar
          </Link>
        </PageLinks>
      </div>
    </div>
  );
}
