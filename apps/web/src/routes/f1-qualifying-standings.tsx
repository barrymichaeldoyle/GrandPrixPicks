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
import { pageMeta, siteConfig } from '@/lib/site';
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

/**
 * The tables the page explains in "How scoring works". The source of truth is
 * `RACE_POINTS` / `SPRINT_POINTS` in `apps/backend/convex/f1Standings.ts`;
 * these only render them, and change when the sport changes them.
 */
const QUALIFYING_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1] as const;
const SPRINT_QUALIFYING_POINTS = [8, 7, 6, 5, 4, 3, 2, 1] as const;

/** How many drivers each side of the Saturday/Sunday split names. */
const GAP_LIMIT = 3;

const linkClass = 'font-medium text-accent underline-offset-2 hover:underline';
const sectionHeadingClass = 'font-title text-xl font-semibold text-text';

function teamColor(team: string | null): string {
  return (team && TEAM_COLORS[team]) || FALLBACK_TEAM_COLOR;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "P4 in the qualifying championship, P8 in the World Championship." */
function positionsSentence(entry: DriverRow): string {
  return `${entry.displayName}: P${entry.qualifyingPosition} in the qualifying championship, P${entry.championshipPosition} in the World Championship.`;
}

/**
 * The secondary line under a driver's name on phones, carrying the Team and
 * Poles columns that only become columns once the viewport can afford them.
 */
function driverSubline(driver: DriverRow): string {
  const parts = [driver.team ? displayTeamName(driver.team) : '—'];
  if (driver.wins > 0) {
    parts.push(plural(driver.wins, 'pole', 'poles'));
  }
  return parts.join(' · ');
}

/**
 * The leader's line under the podium. Says who won or leads and where they
 * stand in the real championship, because that comparison is the page.
 */
function leaderSentence(
  leader: DriverRow,
  roundsScored: number,
  seasonComplete: boolean,
): string {
  const rounds = plural(roundsScored, 'round', 'rounds');
  if (seasonComplete) {
    return leader.championshipPosition === 1
      ? `${leader.displayName} won on ${leader.qualifyingPoints} points after ${rounds}, and won the real championship too.`
      : `${leader.displayName} won on ${leader.qualifyingPoints} points after ${rounds}, and finished P${leader.championshipPosition} in the real championship.`;
  }
  return leader.championshipPosition === 1
    ? `${leader.displayName} leads on ${leader.qualifyingPoints} points after ${rounds}, and leads the real championship too.`
    : `${leader.displayName} leads on ${leader.qualifyingPoints} points after ${rounds}, and is P${leader.championshipPosition} in the real championship.`;
}

function byGap(a: DriverRow, b: DriverRow): number {
  return (
    Math.abs(b.delta) - Math.abs(a.delta) ||
    a.qualifyingPosition - b.qualifyingPosition
  );
}

/**
 * The drivers each table flatters most: the qualifying table first, then the
 * real one. Split rather than one list ranked by size, because "who is better
 * on Saturday" and "who is better on Sunday" are the two questions a reader
 * brings, and one list sorted by distance mixed the answers together.
 */
function splitGaps(drivers: readonly DriverRow[]) {
  return {
    qualifying: drivers
      .filter((d) => d.delta > 0)
      .sort(byGap)
      .slice(0, GAP_LIMIT),
    races: drivers
      .filter((d) => d.delta < 0)
      .sort(byGap)
      .slice(0, GAP_LIMIT),
  };
}

/**
 * A points share of the leader, in the row's team colour. Decorative: the
 * number beside it is the fact, so the bar is hidden from assistive tech and
 * from phones, where the column has no room for it.
 */
function PointsBar({
  points,
  max,
  color,
}: {
  points: number;
  max: number;
  color: string;
}) {
  const share = max > 0 ? Math.max(0, Math.min(1, points / max)) : 0;
  return (
    <span
      aria-hidden
      className="hidden h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-surface-muted sm:block lg:w-28"
    >
      <span
        className="block h-full rounded-full"
        style={{ width: `${share * 100}%`, backgroundColor: color }}
      />
    </span>
  );
}

/**
 * The top three as a flat strip on the page background, each column topped
 * with its team colour. The tables below repeat these rows, so this is the
 * page's visual anchor rather than extra information: the one place a
 * driver's poles, front rows and real position sit together in large type.
 */
function Podium({ drivers }: { drivers: readonly DriverRow[] }) {
  return (
    <ol className="grid gap-5 sm:grid-cols-3 sm:gap-8">
      {drivers.map((driver) => (
        <li
          key={driver.driverId}
          className="border-t-4 pt-3 sm:pt-4"
          style={{ borderTopColor: teamColor(driver.team) }}
        >
          {/* Side by side on phones, so three drivers do not fill the
              first screen; stacked once the three sit in a row. */}
          <div className="flex items-end justify-between gap-4 sm:block">
            <div className="min-w-0">
              <p className="gpp-mono text-sm font-semibold text-text-muted">
                P{driver.qualifyingPosition}
              </p>
              <p className="mt-1 truncate text-lg font-semibold text-text">
                {driver.displayName}
              </p>
              <p className="text-sm text-text-muted">
                {driver.team ? displayTeamName(driver.team) : '—'}
              </p>
            </div>
            <p className="flex shrink-0 items-baseline gap-1.5 sm:mt-4">
              <span className="font-title gpp-mono text-3xl font-semibold text-text sm:text-4xl">
                {driver.qualifyingPoints}
              </span>
              <span className="text-sm text-text-muted">points</span>
            </p>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-3 text-sm sm:mt-4">
            <div>
              <dt className="gpp-label">Poles</dt>
              <dd className="gpp-mono mt-0.5 text-text">{driver.wins}</dd>
            </div>
            <div>
              <dt className="gpp-label">Front rows</dt>
              <dd className="gpp-mono mt-0.5 text-text">{driver.podiums}</dd>
            </div>
            <div>
              <dt className="gpp-label">Championship</dt>
              <dd className="gpp-mono mt-0.5 text-text">
                P{driver.championshipPosition}
              </dd>
            </div>
          </dl>
        </li>
      ))}
    </ol>
  );
}

/**
 * One driver whose two championship positions disagree.
 *
 * The visible figures are decorative: the sr-only sentence states both
 * positions in full, so a screen reader gets the fact rather than "+4" with
 * no indication of up from what.
 */
function GapRow({ driver }: { driver: DriverRow }) {
  const up = driver.delta > 0;
  return (
    <li className="flex items-center gap-3 border-t border-border/70 py-3">
      <span aria-hidden className="shrink-0">
        {/* `tooltipFocusable={false}` because this whole span is aria-hidden:
            a focusable trigger inside it would be reachable by keyboard and
            invisible to a screen reader at the same time. */}
        <DriverBadge
          code={driver.code}
          team={driver.team}
          displayName={driver.displayName}
          number={driver.number}
          nationality={driver.nationality}
          size="sm"
          prerenderTooltip={false}
          tooltipFocusable={false}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-text">
          {driver.displayName}
        </span>
        <span className="mt-0.5 block text-xs text-text-muted">
          <span aria-hidden>
            P{driver.qualifyingPosition} qualifying · P
            {driver.championshipPosition} championship
          </span>
          <span className="sr-only">{positionsSentence(driver)}</span>
        </span>
      </span>
      <span
        aria-hidden
        className={`gpp-mono shrink-0 text-xl font-semibold ${
          up ? 'text-delta-up' : 'text-delta-down'
        }`}
      >
        {up ? '+' : '−'}
        {Math.abs(driver.delta)}
      </span>
    </li>
  );
}

function GapList({
  id,
  title,
  drivers,
}: {
  id: string;
  title: string;
  drivers: readonly DriverRow[];
}) {
  return (
    <div>
      <h3 id={id} className="mb-1 text-sm font-semibold text-text">
        {title}
      </h3>
      {drivers.length > 0 ? (
        <ul aria-labelledby={id}>
          {drivers.map((driver) => (
            <GapRow key={driver.driverId} driver={driver} />
          ))}
        </ul>
      ) : (
        <p className="border-t border-border/70 py-3 text-sm text-text-muted">
          No one yet.
        </p>
      )}
    </div>
  );
}

function PointsScale({
  label,
  points,
}: {
  label: string;
  points: readonly number[];
}) {
  return (
    <div>
      <p className="gpp-label mb-2">{label}</p>
      <ol className="flex flex-wrap gap-1.5">
        {points.map((value, index) => (
          <li
            key={index}
            className="flex min-w-11 flex-col items-center rounded-md border border-border px-2 py-1.5"
          >
            <span className="gpp-mono text-xs text-text-muted">
              P{index + 1}
            </span>
            <span className="gpp-mono text-sm font-semibold text-text">
              {value}
            </span>
          </li>
        ))}
      </ol>
    </div>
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
  const leader = drivers[0];
  const gaps = splitGaps(drivers);
  const maxDriverPoints = leader?.qualifyingPoints ?? 0;
  const maxTeamPoints = constructors[0]?.qualifyingPoints ?? 0;

  return (
    <div className="min-h-full bg-page">
      <div className="mx-auto max-w-4xl px-4 py-6">
        <PageHeader
          title={`${season} F1 Qualifying Championship`}
          subtitle={`The ${season} season scored on qualifying alone, with every driver's real championship position alongside.`}
        />

        {hasResults && leader ? (
          <div className="mt-8 space-y-12">
            <section aria-labelledby="qualifying-top-three">
              <h2 id="qualifying-top-three" className="sr-only">
                Top three
              </h2>
              <Podium drivers={drivers.slice(0, 3)} />
              <div className="mt-4 flex flex-col gap-1 text-sm text-text-muted sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                <p>{leaderSentence(leader, roundsScored, seasonComplete)}</p>
                {lastUpdated ? (
                  <p className="shrink-0 text-xs">
                    Updated{' '}
                    <time dateTime={new Date(lastUpdated).toISOString()}>
                      {formatDateLong(lastUpdated, LAST_UPDATED_FORMAT)}
                    </time>
                  </p>
                ) : null}
              </div>
            </section>

            {gaps.qualifying.length > 0 || gaps.races.length > 0 ? (
              <section aria-labelledby="qualifying-gaps">
                <h2
                  id="qualifying-gaps"
                  className={`${sectionHeadingClass} mb-4`}
                >
                  Biggest gaps to the real championship
                </h2>
                <div className="grid gap-8 sm:grid-cols-2">
                  <GapList
                    id="gaps-qualifying"
                    title="Higher in qualifying"
                    drivers={gaps.qualifying}
                  />
                  <GapList
                    id="gaps-races"
                    title="Higher in the championship"
                    drivers={gaps.races}
                  />
                </div>
              </section>
            ) : null}

            <section aria-labelledby="qualifying-drivers">
              <h2
                id="qualifying-drivers"
                className={`${sectionHeadingClass} mb-4`}
              >
                Drivers
              </h2>
              <div className="overflow-x-auto border-y border-border">
                {/*
                  Narrow columns are pinned on phones for the same reason as
                  `/f1-standings`: left to size itself the table hands slack to
                  Pos and Pts while the driver names wrap raggedly.
                */}
                <table className="w-full min-w-[21rem] table-fixed border-collapse text-sm sm:table-auto">
                  <caption className="sr-only">
                    {season} Formula 1 season scored on qualifying results only,
                    with each driver's team, poles, front rows, points, and
                    their position in the real World Championship for
                    comparison.
                  </caption>
                  <thead>
                    <tr className="text-left text-xs font-medium text-text-muted">
                      <th
                        scope="col"
                        className="w-11 px-2 py-3 sm:w-auto sm:px-3 sm:pl-0"
                      >
                        Pos
                      </th>
                      <th scope="col" className="px-2 py-3 sm:px-3">
                        Driver
                      </th>
                      {/* Team and the Saturday counts fold into the driver cell
                          below `sm` rather than being dropped, so the mobile
                          document still carries every team name. */}
                      <th
                        scope="col"
                        className="hidden px-3 py-3 sm:table-cell"
                      >
                        Team
                      </th>
                      <th
                        scope="col"
                        className="hidden px-3 py-3 text-right sm:table-cell"
                      >
                        Poles
                      </th>
                      <th
                        scope="col"
                        className="hidden px-3 py-3 text-right md:table-cell"
                      >
                        Front rows
                      </th>
                      <th
                        scope="col"
                        className="hidden px-3 py-3 text-right sm:table-cell"
                      >
                        <abbr title="World Drivers' Championship position">
                          WDC
                        </abbr>
                      </th>
                      <th
                        scope="col"
                        className="w-14 px-2 py-3 text-right sm:w-auto sm:px-3"
                      >
                        {/* Named after what it compares rather than "Change":
                            the delta is this table against the World
                            Championship, not movement since the last round,
                            which is what a change column means everywhere
                            else on the site. */}
                        <span className="sm:hidden">+/−</span>
                        <span className="hidden sm:inline">vs WDC</span>
                      </th>
                      <th
                        scope="col"
                        className="w-12 px-2 py-3 text-right sm:w-auto sm:px-3 sm:pr-0"
                      >
                        <span className="sm:hidden">Pts</span>
                        <span className="hidden sm:inline">Points</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {drivers.map((driver) => (
                      <tr
                        key={driver.driverId}
                        className="border-t border-border/70"
                      >
                        <td className="gpp-mono px-2 py-2.5 font-semibold text-text-muted sm:px-3 sm:pl-0">
                          {driver.qualifyingPosition}
                        </td>
                        <th
                          scope="row"
                          className="px-2 py-2.5 text-left font-normal sm:px-3"
                        >
                          <span className="flex items-center gap-2">
                            <DriverBadge
                              code={driver.code}
                              team={driver.team}
                              displayName={driver.displayName}
                              number={driver.number}
                              nationality={driver.nationality}
                              size="sm"
                              prerenderTooltip={false}
                            />
                            <span className="min-w-0">
                              <span className="block font-medium text-text">
                                {driver.displayName}
                              </span>
                              <span className="block text-xs text-text-muted sm:hidden">
                                {driverSubline(driver)}
                              </span>
                            </span>
                          </span>
                        </th>
                        <td className="hidden px-3 py-2.5 text-text-muted sm:table-cell">
                          {driver.team ? displayTeamName(driver.team) : '—'}
                        </td>
                        <td className="gpp-mono hidden px-3 py-2.5 text-right text-text-muted sm:table-cell">
                          {driver.wins}
                        </td>
                        <td className="gpp-mono hidden px-3 py-2.5 text-right text-text-muted md:table-cell">
                          {driver.podiums}
                        </td>
                        <td className="gpp-mono hidden px-3 py-2.5 text-right text-text-muted sm:table-cell">
                          P{driver.championshipPosition}
                        </td>
                        <td className="px-2 py-2.5 text-right sm:px-3">
                          <span className="inline-flex justify-end">
                            <RankDelta delta={driver.delta} />
                          </span>
                        </td>
                        <td className="px-2 py-2.5 sm:px-3 sm:pr-0">
                          <span className="flex items-center justify-end gap-3">
                            <PointsBar
                              points={driver.qualifyingPoints}
                              max={maxDriverPoints}
                              color={teamColor(driver.team)}
                            />
                            <span className="gpp-mono w-8 text-right font-semibold text-text">
                              {driver.qualifyingPoints}
                            </span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {constructors.length > 0 && (
              <section aria-labelledby="qualifying-constructors">
                <h2
                  id="qualifying-constructors"
                  className={`${sectionHeadingClass} mb-4`}
                >
                  Constructors
                </h2>
                <div className="overflow-x-auto border-y border-border">
                  <table className="w-full min-w-[19rem] border-collapse text-sm">
                    <caption className="sr-only">
                      {season} Formula 1 constructors scored on qualifying
                      results only, with each team's position in the real World
                      Constructors' Championship for comparison.
                    </caption>
                    <thead>
                      <tr className="text-left text-xs font-medium text-text-muted">
                        <th scope="col" className="px-2 py-3 sm:px-3 sm:pl-0">
                          Pos
                        </th>
                        <th scope="col" className="px-2 py-3 sm:px-3">
                          Team
                        </th>
                        <th
                          scope="col"
                          className="hidden px-2 py-3 text-right sm:table-cell sm:px-3"
                        >
                          <abbr title="World Constructors' Championship position">
                            WCC
                          </abbr>
                        </th>
                        <th
                          scope="col"
                          className="px-2 py-3 text-right sm:px-3"
                        >
                          <span className="sm:hidden">+/−</span>
                          <span className="hidden sm:inline">vs WCC</span>
                        </th>
                        <th
                          scope="col"
                          className="px-2 py-3 text-right sm:px-3 sm:pr-0"
                        >
                          <span className="sm:hidden">Pts</span>
                          <span className="hidden sm:inline">Points</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {constructors.map((team) => (
                        <tr
                          key={team.team}
                          className="border-t border-border/70"
                        >
                          <td className="gpp-mono px-2 py-2.5 font-semibold text-text-muted sm:px-3 sm:pl-0">
                            {team.qualifyingPosition}
                          </td>
                          <th
                            scope="row"
                            className="px-2 py-2.5 text-left font-normal sm:px-3"
                          >
                            <span className="flex items-center gap-2.5">
                              {/* Matches the weight of the driver badges in
                                  the table above, as on /f1-standings. */}
                              <span
                                aria-hidden
                                className="h-6 w-1.5 shrink-0 rounded-full"
                                style={{
                                  backgroundColor: teamColor(team.team),
                                }}
                              />
                              <span className="font-medium text-text">
                                {displayTeamName(team.team)}
                              </span>
                            </span>
                          </th>
                          <td className="gpp-mono hidden px-2 py-2.5 text-right text-text-muted sm:table-cell sm:px-3">
                            P{team.championshipPosition}
                          </td>
                          <td className="px-2 py-2.5 text-right sm:px-3">
                            <span className="inline-flex justify-end">
                              <RankDelta delta={team.delta} />
                            </span>
                          </td>
                          <td className="px-2 py-2.5 sm:px-3 sm:pr-0">
                            <span className="flex items-center justify-end gap-3">
                              <PointsBar
                                points={team.qualifyingPoints}
                                max={maxTeamPoints}
                                color={teamColor(team.team)}
                              />
                              <span className="gpp-mono w-8 text-right font-semibold text-text">
                                {team.qualifyingPoints}
                              </span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section aria-labelledby="how-scoring-works">
              <h2
                id="how-scoring-works"
                className={`${sectionHeadingClass} mb-4`}
              >
                How scoring works
              </h2>
              <div className="gpp-reading-copy space-y-4 text-sm text-text-muted">
                <p>
                  Formula 1 gives no points for qualifying, so this table uses
                  the race points. Qualifying scores like a Grand Prix and
                  sprint qualifying scores like a sprint.
                </p>
                <div className="space-y-4 py-1">
                  <PointsScale label="Qualifying" points={QUALIFYING_POINTS} />
                  <PointsScale
                    label="Sprint qualifying"
                    points={SPRINT_QUALIFYING_POINTS}
                  />
                </div>
                <p>
                  Poles and front rows count qualifying only. A driver who sets
                  no time scores nothing, and everyone behind them moves up a
                  place.
                </p>
                <p>
                  Points stay with the team a driver qualified for at that
                  round, so a mid-season move takes nothing to the new team.
                </p>
                <p>
                  Grid penalties don’t change qualifying results.{' '}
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
            description={`No ${season} qualifying results yet. The table starts after the first qualifying session.`}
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
          <Link to="/f1-predictions-this-weekend" className={linkClass}>
            F1 predictions this weekend
          </Link>
        </nav>
      </div>
    </div>
  );
}
