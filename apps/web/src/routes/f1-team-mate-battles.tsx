import { api } from '@convex-generated/api';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect } from 'react';

import { setRaceDataCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { useQuery } from '@tanstack/react-query';
import type { FunctionReturnType } from 'convex/server';

import { Flag } from '@/components/Flag';
import { CodePlate } from '@/components/night/CodePlate';
import { DriverHelmet } from '@/components/night/DriverHelmet';
import { NoticeCard } from '@/components/NoticeCard';
import { QuestionList } from '@/components/reading/QuestionList';
import {
  READING_HEADING,
  READING_LINK,
} from '@/components/reading/readingClasses';
import { ReadingSurface } from '@/components/reading/ReadingSurface';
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

function margin(team: BattleTeam): number {
  return team.drivers[0].total - team.drivers[1].total;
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

/** One side of a duel: helmet outside, code and name inside. */
function Racer({
  driver,
  rival,
  team,
  side,
}: {
  driver: BattleDriver;
  rival: BattleDriver;
  team: string;
  side: 'left' | 'right';
}) {
  const lead = driver.total - rival.total;
  const right = side === 'right';
  return (
    <span
      className={`flex flex-col items-center gap-2 text-center sm:gap-4 ${
        right ? 'sm:flex-row-reverse sm:text-right' : 'sm:flex-row sm:text-left'
      }`}
    >
      <DriverHelmet
        code={driver.code}
        team={team}
        number={driver.number}
        mood={lead > 0 ? 'happy' : lead < 0 ? 'sad' : 'ok'}
        blink={false}
        className="max-w-14 shrink-0 sm:max-w-20"
      />
      <span className="min-w-0">
        <span
          className={`flex items-center justify-center gap-2 ${right ? 'sm:flex-row-reverse sm:justify-start' : 'sm:justify-start'}`}
        >
          <CodePlate code={driver.code} team={team} />
          {driver.nationality ? (
            <span className="hidden sm:inline-flex">
              <Flag code={driver.nationality} size="md" />
            </span>
          ) : null}
        </span>
        <span className="mt-1.5 block text-sm leading-tight font-bold wrap-anywhere text-text sm:text-base">
          {driver.displayName}
        </span>
      </span>
    </span>
  );
}

/** One half of a score. The higher number is the bright one. */
function Tally({ mine, theirs }: { mine: number; theirs: number }) {
  return (
    <span className={mine < theirs ? 'text-text-muted' : 'text-text'}>
      {mine}
    </span>
  );
}

function SmallTally({
  label,
  left,
  right,
}: {
  label: string;
  left: number;
  right: number;
}) {
  return (
    <span className="mt-1 flex items-baseline justify-center gap-1.5 text-xs whitespace-nowrap sm:text-sm">
      <span className="text-text-muted">{label}</span>
      <span className="font-bold tabular-nums">
        <Tally mine={left} theirs={right} />-
        <Tally mine={right} theirs={left} />
      </span>
    </span>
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
    <div className="min-h-full">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
        <header>
          <h1 className="night-title">
            {/* The hyphen is a break opportunity, and on a phone the heading
                split as "team- / mate". */}
            {season} F1 <span className="whitespace-nowrap">team-mate</span>{' '}
            head-to-head
          </h1>
          {/* Opens with a definition: the page's biggest queries are "h2h f1
              meaning" and its variants, ranked 4 to 5 on this sentence. */}
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-text sm:text-lg">
            Head-to-head (H2H) is which driver finished ahead of their team-mate
            in a session.{intro ? ` ${intro}` : ''}
          </p>
          {battles.lastUpdated ? (
            <p className="mt-3 text-sm text-text-soft">
              Updated{' '}
              <time dateTime={new Date(battles.lastUpdated).toISOString()}>
                {formatDateLong(battles.lastUpdated, LAST_UPDATED_FORMAT)}
              </time>
            </p>
          ) : null}
        </header>

        {!hasData ? (
          <NoticeCard
            className="mt-8"
            description="No sessions classified yet this season."
          />
        ) : (
          <>
            <table className="mt-8 w-full table-fixed border-separate border-spacing-0">
              <caption className="sr-only">
                {season} Formula 1 team-mate head-to-head records: sessions won
                by each driver against their team-mate, in total, in qualifying
                and in Grands Prix.
              </caption>
              <colgroup>
                <col />
                <col className="w-28 sm:w-44" />
                <col />
              </colgroup>
              <thead className="sr-only">
                <tr>
                  <th scope="col">Driver</th>
                  <th scope="col">Sessions won</th>
                  <th scope="col">Team-mate</th>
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
                  <tbody key={team.matchupId}>
                    <tr>
                      {/* A heading per team, as the cards had: "ferrari h2h
                          2026" and its variants rank 5 to 7. A <th> may not
                          hold a heading, so this row is a <td>. The team name
                          doubles as the pairing's permalink. */}
                      {/* The team name is three levels down (h2 > a > text),
                          past the depth this rule looks. */}
                      {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label */}
                      <td colSpan={3} className="pt-6 pb-2">
                        <h2
                          id={headingId}
                          className="scroll-mt-20 text-center text-lg font-black text-text"
                        >
                          <a
                            href={`#${headingId}`}
                            className="underline-offset-4 hover:underline"
                          >
                            {displayTeamName(team.team)}
                            {spanLabel ? (
                              <span className="font-normal text-text-soft">
                                {' '}
                                · {spanLabel}
                              </span>
                            ) : null}
                          </a>
                        </h2>
                      </td>
                    </tr>
                    <tr className="*:border-y-4 *:border-ink *:bg-panel *:py-4">
                      <th
                        scope="row"
                        className="rounded-l-2xl border-l-4 pl-2 font-normal sm:pl-5"
                      >
                        <Racer
                          driver={lead}
                          rival={trail}
                          team={team.team}
                          side="left"
                        />
                      </th>
                      <td className="text-center">
                        <span className="block text-3xl leading-none font-black tracking-tight tabular-nums sm:text-5xl">
                          <Tally mine={lead.total} theirs={trail.total} />
                          <span className="text-text-muted">-</span>
                          <Tally mine={trail.total} theirs={lead.total} />
                        </span>
                        <span className="mt-2 block sm:mt-3">
                          <SmallTally
                            label="Quali"
                            left={lead.qualifying}
                            right={trail.qualifying}
                          />
                          <SmallTally
                            label="Race"
                            left={lead.race}
                            right={trail.race}
                          />
                        </span>
                      </td>
                      <th
                        scope="row"
                        className="rounded-r-2xl border-r-4 pr-2 font-normal sm:pr-5"
                      >
                        <Racer
                          driver={trail}
                          rival={lead}
                          team={team.team}
                          side="right"
                        />
                      </th>
                    </tr>
                  </tbody>
                );
              })}
            </table>
            <p className="mt-6 text-sm text-text-soft">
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
      </div>

      <ReadingSurface>
        <section aria-labelledby="how-records-count">
          <h2 id="how-records-count" className={READING_HEADING}>
            How records are counted
          </h2>
          <div className="gpp-reading-copy mt-4 space-y-3">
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
              <Link to="/results-policy" className={READING_LINK}>
                Results and penalties policy
              </Link>
            </p>
          </div>
        </section>
        <QuestionList
          id="common-questions"
          heading="Common questions"
          items={faqs(season)}
          className="mt-12"
        />
      </ReadingSurface>

      <PicksCallToAction className="px-4 py-12" placement="team_mate_battles" />
    </div>
  );
}
