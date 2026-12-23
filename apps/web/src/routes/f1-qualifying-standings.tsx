import { api } from '@convex-generated/api';
import { useQuery } from '@tanstack/react-query';
import type { FunctionReturnType } from 'convex/server';
import { createFileRoute, Link } from '@tanstack/react-router';

import { DriverBadge } from '@/components/DriverBadge';
import { NoticeCard } from '@/components/NoticeCard';
import { PageHeader } from '@/components/PageHeader';
import { RankDelta } from '@/components/RankDelta';
import { setChampionshipCacheHeaders } from '@/lib/championshipCacheHeaders';
import { formatDateLong, type UserDateSettings } from '@/lib/date';
import { displayTeamName } from '@/lib/display';
import { routeQuery } from '@/lib/routeQuery';
import { breadcrumbSchema, pageMeta, siteConfig } from '@/lib/site';
import { FALLBACK_TEAM_COLOR, TEAM_COLORS } from '@/lib/teamColors';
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

const linkClass = 'font-medium text-accent underline-offset-2 hover:underline';
const sectionHeadingClass = 'mb-3 text-lg font-semibold text-text';
const headCellClass = 'px-2 py-2.5 text-xs font-medium text-text-muted';
const cellClass = 'px-2 py-2.5';

function teamColor(team: string | null): string {
  return (team && TEAM_COLORS[team]) || FALLBACK_TEAM_COLOR;
}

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
    <div className="min-h-full bg-page">
      <div className="mx-auto max-w-3xl px-4 py-6">
        <PageHeader
          title={`${season} F1 Qualifying Championship`}
          subtitle={
            hasResults
              ? `The ${season} season scored on qualifying alone. ${summary(drivers, roundsScored, seasonComplete)}`
              : `The ${season} season scored on qualifying alone.`
          }
          actions={
            hasResults && lastUpdated ? (
              <p className="text-xs text-text-muted">
                Updated{' '}
                <time dateTime={new Date(lastUpdated).toISOString()}>
                  {formatDateLong(lastUpdated, LAST_UPDATED_FORMAT)}
                </time>
              </p>
            ) : null
          }
        />

        {hasResults ? (
          <div className="mt-8 space-y-10">
            <section aria-labelledby="qualifying-drivers">
              <h2 id="qualifying-drivers" className={sectionHeadingClass}>
                Drivers
              </h2>
              <table className="broadcast-table standings-compact w-full text-sm">
                <caption className="sr-only">
                  {season} Formula 1 drivers scored on qualifying results only,
                  with poles, points and each driver's position in the real
                  World Championship.
                </caption>
                <thead className="border-b border-border text-left">
                  <tr>
                    <th scope="col" className={`${headCellClass} w-10 pl-0`}>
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
                    <th
                      scope="col"
                      className={`${headCellClass} pr-0 text-right`}
                    >
                      Real
                      <span className="hidden sm:inline"> championship</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {drivers.map((driver) => (
                    <tr
                      key={driver.driverId}
                      className="border-t border-border/60 first:border-t-0"
                    >
                      <td
                        className={`${cellClass} gpp-mono pl-0 text-text-muted`}
                      >
                        {driver.qualifyingPosition}
                      </td>
                      <th
                        scope="row"
                        className={`${cellClass} text-left font-normal`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="hidden min-[420px]:inline-flex">
                            <DriverBadge
                              code={driver.code}
                              team={driver.team}
                              displayName={driver.displayName}
                              number={driver.number}
                              nationality={driver.nationality}
                              size="sm"
                              prerenderTooltip={false}
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="block font-medium wrap-anywhere text-text">
                              {driver.displayName}
                            </span>
                            {driver.team ? (
                              <span className="block text-xs text-text-muted">
                                {displayTeamName(driver.team)}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </th>
                      <td
                        className={`${cellClass} gpp-mono hidden text-right text-text-muted sm:table-cell`}
                      >
                        {driver.wins}
                      </td>
                      <td
                        className={`${cellClass} gpp-mono text-right font-semibold text-text`}
                      >
                        {driver.qualifyingPoints}
                      </td>
                      <td className={`${cellClass} pr-0 text-right`}>
                        <RealPosition
                          position={driver.championshipPosition}
                          delta={driver.delta}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {constructors.length > 0 && (
              <section aria-labelledby="qualifying-constructors">
                <h2
                  id="qualifying-constructors"
                  className={sectionHeadingClass}
                >
                  Constructors
                </h2>
                <table className="broadcast-table standings-compact w-full text-sm">
                  <caption className="sr-only">
                    {season} Formula 1 constructors scored on qualifying results
                    only, with each team's position in the real World
                    Constructors' Championship.
                  </caption>
                  <thead className="border-b border-border text-left">
                    <tr>
                      <th scope="col" className={`${headCellClass} w-10 pl-0`}>
                        Pos
                      </th>
                      <th scope="col" className={headCellClass}>
                        Team
                      </th>
                      <th scope="col" className={`${headCellClass} text-right`}>
                        Points
                      </th>
                      <th
                        scope="col"
                        className={`${headCellClass} pr-0 text-right`}
                      >
                        Real
                        <span className="hidden sm:inline"> championship</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {constructors.map((team) => (
                      <tr
                        key={team.team}
                        className="border-t border-border/60 first:border-t-0"
                      >
                        <td
                          className={`${cellClass} gpp-mono pl-0 text-text-muted`}
                        >
                          {team.qualifyingPosition}
                        </td>
                        <th
                          scope="row"
                          className="px-2 py-2.5 text-left font-medium text-text"
                        >
                          <span
                            aria-hidden
                            className="mr-2.5 inline-block h-5 w-1 rounded-full align-middle"
                            style={{ backgroundColor: teamColor(team.team) }}
                          />
                          {displayTeamName(team.team)}
                        </th>
                        <td
                          className={`${cellClass} gpp-mono text-right font-semibold text-text`}
                        >
                          {team.qualifyingPoints}
                        </td>
                        <td className={`${cellClass} pr-0 text-right`}>
                          <RealPosition
                            position={team.championshipPosition}
                            delta={team.delta}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            <section aria-labelledby="how-scoring-works">
              <h2 id="how-scoring-works" className={sectionHeadingClass}>
                How scoring works
              </h2>
              <div className="gpp-reading-copy space-y-3 text-sm text-text-muted">
                <p>
                  Qualifying is scored like a Grand Prix, from 25 points for
                  pole down to 1 for tenth. Sprint qualifying is scored like a
                  sprint, from 8 points down to 1.
                </p>
                <p>
                  Points stay with the team a driver qualified for at that
                  round. Grid penalties don’t change qualifying results.{' '}
                  <Link to="/results-policy" className={linkClass}>
                    Results and penalties policy
                  </Link>
                </p>
              </div>
            </section>
          </div>
        ) : (
          <NoticeCard
            className="mt-8"
            description={`No ${season} qualifying results yet.`}
          />
        )}

        <PicksCallToAction
          className="mt-12"
          placement="f1_qualifying_standings"
        />

        <nav
          aria-label="More F1 data"
          className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-6 text-sm"
        >
          <Link to="/f1-standings" className={linkClass}>
            {season} F1 championship standings
          </Link>
          <Link to="/f1-team-mate-battles" className={linkClass}>
            Team-mate qualifying battles
          </Link>
          <Link to="/races" className={linkClass}>
            {season} race calendar
          </Link>
        </nav>
      </div>
    </div>
  );
}
