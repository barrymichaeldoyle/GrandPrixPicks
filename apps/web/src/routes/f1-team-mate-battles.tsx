import { api } from '@convex-generated/api';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect } from 'react';

import { setRaceDataCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { useQuery } from '@tanstack/react-query';
import type { FunctionReturnType } from 'convex/server';

import { DriverBadge } from '@/components/DriverBadge';
import { NoticeCard } from '@/components/NoticeCard';
import { PageHeader } from '@/components/PageHeader';
import { formatDateLong, type UserDateSettings } from '@/lib/date';
import { displayTeamName, pairingRoundSpanLabel } from '@/lib/display';
import { hashId } from '@/lib/hashId';
import { pairingAnchorAliases, pairingAnchorIds } from '@/lib/pairingAnchors';
import { routeQuery } from '@/lib/routeQuery';
import {
  breadcrumbSchema,
  CURRENT_SEASON,
  pageMeta,
  siteConfig,
} from '@/lib/site';
import { FALLBACK_TEAM_COLOR, TEAM_COLORS } from '@/lib/teamColors';
import { PicksCallToAction } from '@/components/PicksCallToAction/PicksCallToAction';

const PATH = '/f1-team-mate-battles';

/**
 * Questions people actually type, answered in the page's own prose.
 *
 * Search Console has this page at position 4.0 for "where can i see a
 * head-to-head comparison of teammates: qualifying record, race finishes, and
 * points?" and 16.3 overall, with a cluster behind it that the page never
 * answered in words: "h2h f1 meaning" (11.0), "f1 head to head" (51.0), "race
 * h2h" (52.0), "f1 team mate head to head" (53.0).
 *
 * Each answer covers ground the "How records are counted" section below
 * does not. That section owns what a session win is, retirements and
 * disqualifications, and grid penalties; repeating any of it here would be the
 * same idea said twice on one page.
 */
function faqs(season: number) {
  return [
    {
      question: 'What does H2H mean in Formula 1?',
      answer:
        'Head-to-head, usually shortened to H2H. It compares two drivers directly rather than placing them in the championship. On this page it always means the two drivers in the same team.',
    },
    {
      question: 'What happens when a team changes its line-up mid-season?',
      answer:
        'The old pairing keeps the rounds it actually ran and the replacement starts a record of its own, each labelled with the rounds it covers. The two are never merged, because they are different contests.',
    },
    {
      question: 'Do these records reset each season?',
      answer: `Yes. Every record on this page covers the ${season} season only.`,
    },
    {
      question:
        'Can a driver lead the head-to-head and still be behind on points?',
      answer:
        'Yes. The head-to-head counts sessions won, not points scored. A retirement from the lead costs a driver a full race win in points while changing only one session in this table.',
    },
  ] as const;
}
type TeammateBattles = FunctionReturnType<typeof api.h2h.getTeammateBattles>;
type BattleTeam = TeammateBattles['teams'][number];
type BattleDriver = BattleTeam['drivers'][number];

function pairingCountByTeam(
  teams: readonly { team: string }[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of teams) {
    counts.set(row.team, (counts.get(row.team) ?? 0) + 1);
  }
  return counts;
}

/**
 * Viewer-agnostic page, so the date is pinned to one locale and zone. Left to
 * the device default it would render differently on server and client, which
 * is a hydration mismatch on an otherwise static document.
 */
const LAST_UPDATED_FORMAT: UserDateSettings = {
  locale: 'en-GB',
  timezone: 'UTC',
};

export const Route = createFileRoute('/f1-team-mate-battles')({
  component: TeammateBattlesPage,
  loader: async ({ context }) => {
    await setRaceDataCacheHeaders();

    const battles = await context.queryClient.ensureQueryData(
      routeQuery(api.h2h.getTeammateBattles, {}),
    );
    return { battles };
  },
  head: ({ loaderData }) => {
    const battles = loaderData?.battles;
    // From the data, never a constant: the query stays on last season until
    // the new one has a classified session, and the title must follow it.
    const season = battles?.season ?? CURRENT_SEASON;
    const pairingCounts = pairingCountByTeam(battles?.teams ?? []);
    const biggestGap = [...(battles?.teams ?? [])].sort(
      (a, b) =>
        b.drivers[0].total -
        b.drivers[1].total -
        (a.drivers[0].total - a.drivers[1].total),
    )[0];

    // Opens with what H2H means: `h2h f1 meaning` ranked 4.6 in October 2026
    // with 0 clicks from 48 impressions while the snippet never said.
    const description = biggestGap
      ? `H2H is head-to-head: F1 drivers against their team-mates. ${biggestGap.drivers[0].displayName} ${battles?.seasonComplete ? 'beat' : 'leads'} ${biggestGap.drivers[1].displayName} ${biggestGap.drivers[0].total}-${biggestGap.drivers[1].total}. Qualifying and Grand Prix records for every pairing.`
      : `H2H is head-to-head: F1 drivers against their team-mates. Qualifying and Grand Prix records for every ${season} Formula 1 pairing.`;

    const meta = pageMeta({
      // "H2H in F1" first: `h2h f1 meaning` ranked 4.4 in October 2026 and
      // took 1 click from 56 impressions while the title read as a table.
      title: `H2H in F1: ${season} Team-mate Records | Grand Prix Picks`,
      description,
      path: PATH,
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
                name: `${season} F1 team-mate head-to-head records`,
                description,
                inLanguage: 'en',
                isPartOf: { '@id': `${siteConfig.url}/#app` },
                ...(battles?.lastUpdated
                  ? {
                      dateModified: new Date(battles.lastUpdated).toISOString(),
                    }
                  : {}),
              },
              {
                '@type': 'FAQPage',
                '@id': `${siteConfig.url}${PATH}#faq`,
                mainEntity: faqs(season).map((faq) => ({
                  '@type': 'Question',
                  name: faq.question,
                  acceptedAnswer: { '@type': 'Answer', text: faq.answer },
                })),
              },
              breadcrumbSchema(PATH, [
                { name: 'Team-mate head-to-head', path: PATH },
              ]),
              ...(battles?.teams.length
                ? [
                    {
                      '@type': 'ItemList',
                      '@id': `${siteConfig.url}${PATH}#matchups`,
                      name: `${season} F1 team-mate head-to-head records`,
                      numberOfItems: battles.teams.length,
                      itemListOrder:
                        'https://schema.org/ItemListOrderUnordered',
                      itemListElement: battles.teams.map((team, index) => {
                        const span =
                          pairingCounts.get(team.team)! > 1 &&
                          team.fromRound != null
                            ? ` (${pairingRoundSpanLabel(team.fromRound, team.toRound)})`
                            : '';
                        return {
                          '@type': 'ListItem',
                          position: index + 1,
                          name: `${displayTeamName(team.team)}${span}: ${team.drivers[0].displayName} ${team.drivers[0].total}-${team.drivers[1].total} ${team.drivers[1].displayName}`,
                        };
                      }),
                    },
                  ]
                : []),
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

function margin(team: BattleTeam): number {
  return team.drivers[0].total - team.drivers[1].total;
}

/** A score cell: the higher of the two numbers in a pairing is the bright one. */
function scoreClass(mine: number, theirs: number): string {
  return `gpp-mono px-2 py-1.5 text-right ${
    mine > theirs ? 'font-semibold text-text' : 'text-text-muted'
  }`;
}

/**
 * The opening lines: the most one-sided record and the closest one, which are
 * the two a reader scans the table for. The closest only counts pairings that
 * have run at least half the season's sessions, so a one-round stand-in pair
 * at 1-1 does not outrank a full season at 30-28.
 */
function summary(battles: TeammateBattles): string | null {
  const settled = battles.teams.filter((team) => team.sessionsSettled > 0);
  const widest = [...settled].sort((a, b) => margin(b) - margin(a))[0];
  if (!widest) {
    return null;
  }
  const closest = settled
    .filter(
      (team) =>
        team !== widest && team.sessionsSettled * 2 >= battles.sessionsCounted,
    )
    .sort((a, b) => margin(a) - margin(b))[0];
  const done = battles.seasonComplete;

  const [a, b] = widest.drivers;
  const lines = [
    `${a.displayName} ${done ? 'beat' : 'leads'} ${b.displayName} ${a.total}-${b.total}, the most one-sided record ${done ? 'of the season' : 'so far'}.`,
  ];
  if (closest) {
    const [c, d] = closest.drivers;
    lines.push(
      c.total === d.total
        ? `${c.displayName} and ${d.displayName} ${done ? 'finished' : 'are'} level at ${c.total}-${d.total}.`
        : `The closest ${done ? 'was' : 'is'} at ${displayTeamName(closest.team)}, where ${c.displayName} ${done ? 'beat' : 'leads'} ${d.displayName} ${c.total}-${d.total}.`,
    );
  }
  return lines.join(' ');
}

/** One driver's line in a pairing. The leader's numbers are the bright ones. */
function DriverRow({
  driver,
  rival,
  team,
}: {
  driver: BattleDriver;
  rival: BattleDriver;
  team: string;
}) {
  return (
    <tr>
      <th scope="row" className="py-1.5 pr-2 pl-3 text-left font-normal">
        <span className="flex items-center gap-2">
          <span className="hidden min-[420px]:inline-flex">
            <DriverBadge
              code={driver.code}
              team={team}
              displayName={driver.displayName}
              number={driver.number}
              nationality={driver.nationality}
              size="sm"
              prerenderTooltip={false}
            />
          </span>
          <span className="min-w-0 wrap-anywhere text-text">
            {driver.displayName}
          </span>
        </span>
      </th>
      <td className={scoreClass(driver.total, rival.total)}>{driver.total}</td>
      <td className={scoreClass(driver.qualifying, rival.qualifying)}>
        {driver.qualifying}
      </td>
      <td className={`${scoreClass(driver.race, rival.race)} pr-0`}>
        {driver.race}
      </td>
    </tr>
  );
}

function TeammateBattlesPage() {
  const { battles: initialBattles } = Route.useLoaderData();
  // Also the observer that keeps the loader's cache entry subscribed; without
  // it the entry would sit unwatched behind an infinite stale time.
  const { data: liveBattles } = useQuery(
    routeQuery(api.h2h.getTeammateBattles, {}),
  );
  const battles = liveBattles ?? initialBattles;
  const season = battles.season;
  const hasData = battles.teams.some((team) => team.sessionsSettled > 0);
  const counts = battles.sessionCounts;
  const sprintSessions = counts.sprintQualifying + counts.sprint;
  const pairingCounts = pairingCountByTeam(battles.teams);
  const anchorIds = pairingAnchorIds(battles.teams);
  const intro = summary(battles);
  // A pairing heading is keyed alphabetically so the anchor survives the duel
  // flipping, but someone quoting the record writes it in the order they said
  // it ("Verstappen leads Hadjar" -> #verstappen-hadjar). The browser does
  // nothing with a fragment that matches no element, so without this the link
  // silently lands at the top of the page. Resolve any accepted spelling to
  // the heading it means, and correct the URL so the next copy is canonical.
  //
  // Progressive enhancement: the anchors the page itself emits are already
  // canonical and need no JavaScript. This only rescues hand-written ones.
  const teams = battles.teams;
  useEffect(() => {
    function resolveHash() {
      const raw = hashId(globalThis.location.hash).toLowerCase();
      // An exact match is the browser's job and it has already done it.
      if (raw === '' || document.getElementById(raw) != null) {
        return;
      }
      const canonical = pairingAnchorAliases(teams).get(raw);
      const target =
        canonical == null ? null : document.getElementById(canonical);
      if (canonical == null || target == null) {
        return;
      }
      globalThis.history.replaceState(null, '', `#${canonical}`);
      target.scrollIntoView();
    }

    resolveHash();
    globalThis.addEventListener('hashchange', resolveHash);
    return () => globalThis.removeEventListener('hashchange', resolveHash);
  }, [teams]);

  return (
    <div className="min-h-full bg-page">
      <div className="mx-auto max-w-3xl px-4 py-6">
        <PageHeader
          title={
            // The hyphen is a break opportunity, and on a phone the heading
            // split as "team- / mate".
            <>
              {season} F1 <span className="whitespace-nowrap">team-mate</span>{' '}
              head-to-head
            </>
          }
          // Opens with a definition: the page's biggest queries are "h2h f1
          // meaning" and its variants, ranked 4 to 5 on this sentence.
          subtitle={`Head-to-head (H2H) is which driver finished ahead of their team-mate in a session.${intro ? ` ${intro}` : ''}`}
          actions={
            battles.lastUpdated ? (
              <p className="text-xs text-text-muted">
                Updated{' '}
                <time dateTime={new Date(battles.lastUpdated).toISOString()}>
                  {formatDateLong(battles.lastUpdated, LAST_UPDATED_FORMAT)}
                </time>
              </p>
            ) : null
          }
        />

        {!hasData ? (
          <NoticeCard
            className="mt-8"
            description="No sessions classified yet this season."
          />
        ) : (
          <>
            <table className="broadcast-table standings-compact mt-8 w-full text-sm">
              <caption className="sr-only">
                {season} Formula 1 team-mate head-to-head records: sessions won
                by each driver against their team-mate, in total, in qualifying
                and in Grands Prix.
              </caption>
              <thead className="border-b border-border text-left text-xs font-medium text-text-muted">
                <tr>
                  <th scope="col" className="py-2.5 pr-2 font-medium">
                    Driver
                  </th>
                  <th
                    scope="col"
                    className="w-12 px-2 py-2.5 text-right font-medium sm:w-24"
                  >
                    Total
                  </th>
                  <th
                    scope="col"
                    className="w-12 px-2 py-2.5 text-right font-medium sm:w-24"
                  >
                    <span className="sm:hidden">Quali</span>
                    <span className="hidden sm:inline">Qualifying</span>
                  </th>
                  <th
                    scope="col"
                    className="w-12 py-2.5 pl-2 text-right font-medium sm:w-24"
                  >
                    Race
                  </th>
                </tr>
              </thead>
              {battles.teams.map((team) => {
                const [lead, trail] = team.drivers;
                const headingId = anchorIds.get(team.matchupId)!;
                const spanLabel =
                  pairingCounts.get(team.team)! > 1 && team.fromRound != null
                    ? pairingRoundSpanLabel(team.fromRound, team.toRound)
                    : null;
                return (
                  <tbody
                    key={team.matchupId}
                    className="border-b border-border/60"
                  >
                    <tr>
                      {/* A heading per team, as the cards had: "ferrari h2h
                          2026" and its variants rank 5 to 7. A <th> may not
                          hold a heading, so this row is a <td>. The team name
                          doubles as the pairing's permalink. */}
                      {/* The team name is three levels down (h2 > a > text),
                          past the depth this rule looks. */}
                      {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label */}
                      <td colSpan={4} className="pt-4 pb-1">
                        <h2
                          id={headingId}
                          className="scroll-mt-20 text-xs font-medium text-text-muted"
                        >
                          <a
                            href={`#${headingId}`}
                            className="inline-flex items-center gap-2 hover:text-text"
                          >
                            <span
                              aria-hidden
                              className="h-3 w-1 rounded-full"
                              style={{ backgroundColor: teamColor(team.team) }}
                            />
                            {displayTeamName(team.team)}
                            {spanLabel ? ` · ${spanLabel}` : ''}
                          </a>
                        </h2>
                      </td>
                    </tr>
                    <DriverRow driver={lead} rival={trail} team={team.team} />
                    <DriverRow driver={trail} rival={lead} team={team.team} />
                    <tr className="h-3" aria-hidden />
                  </tbody>
                );
              })}
            </table>
            <p className="mt-3 text-xs text-text-muted">
              Totals count all {battles.sessionsCounted} classified sessions:{' '}
              {counts.qualifying} qualifying, {counts.race}{' '}
              {counts.race === 1 ? 'Grand Prix' : 'Grands Prix'}
              {sprintSessions > 0
                ? `, ${counts.sprintQualifying} sprint qualifying and ${counts.sprint} ${counts.sprint === 1 ? 'sprint' : 'sprints'}`
                : ''}
              .
            </p>
          </>
        )}

        <section className="mt-10" aria-labelledby="how-records-count">
          <h2
            id="how-records-count"
            className="mb-3 text-lg font-semibold text-text"
          >
            How records are counted
          </h2>
          <div className="gpp-reading-copy space-y-3 text-sm text-text-muted">
            <p>
              A driver wins a session by finishing ahead of their team-mate in
              the official classification. Qualifying H2H counts qualifying
              sessions and race H2H counts Grands Prix. Retirements and
              disqualifications still count, because the classification still
              orders those drivers. A session neither driver started isn’t
              counted.
            </p>
            <p>
              Grid penalties don’t change qualifying results.{' '}
              <Link
                to="/results-policy"
                className="font-medium text-accent underline-offset-2 hover:underline"
              >
                Results and penalties policy
              </Link>
            </p>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="common-questions">
          <h2
            id="common-questions"
            className="mb-1 text-lg font-semibold text-text"
          >
            Common questions
          </h2>
          <dl className="border-t border-border">
            {faqs(season).map((faq) => (
              <div key={faq.question} className="border-b border-border py-4">
                <dt className="font-medium text-text">{faq.question}</dt>
                <dd className="gpp-reading-copy mt-1.5 text-sm text-text-muted">
                  {faq.answer}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <PicksCallToAction className="mt-10" placement="team_mate_battles" />
      </div>
    </div>
  );
}
