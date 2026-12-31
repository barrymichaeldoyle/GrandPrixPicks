import { createFileRoute, Link } from '@tanstack/react-router';

import { setStaticContentCacheHeaders } from '@/lib/publicPageCacheHeaders';
import type { ReactNode } from 'react';

import { Button } from '@/components/Button/Button';
import { CodePlate } from '@/components/night/CodePlate';
import { DriverHelmet } from '@/components/night/DriverHelmet';
import { PlayerCar } from '@/components/night/PlayerCar';
import { Podium } from '@/components/night/Podium';
import { PodiumSlot } from '@/components/night/PodiumSlot';
import { PointsBall } from '@/components/night/PointsBall';
import { QuestionList } from '@/components/reading/QuestionList';
import {
  READING_HEADING,
  READING_LINK,
} from '@/components/reading/readingClasses';
import { ReadingSurface } from '@/components/reading/ReadingSurface';
import { breadcrumbSchema, pageMeta, siteConfig } from '@/lib/site';
import { PicksCallToAction } from '@/components/PicksCallToAction/PicksCallToAction';
import { useInAppView } from '@/hooks/useInAppView';

export const Route = createFileRoute('/how-to-play')({
  loader: setStaticContentCacheHeaders,
  component: HowToPlayPage,
  head: () => {
    const meta = pageMeta({
      title: 'How to Play Grand Prix Picks: F1 Prediction Game Rules',
      description:
        'Pick your top 5 for each F1 session and a winner from every team-mate pair. 5 points exact, 3 one place out, 1 in the top 5. Picks lock at session start.',
      path: '/how-to-play',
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
                '@id': `${siteConfig.url}/how-to-play#page`,
                url: `${siteConfig.url}/how-to-play`,
                name: 'How to play Grand Prix Picks',
                description:
                  'The rules of the Grand Prix Picks F1 prediction game: Top 5 scoring, Head-to-Head matchups, and session deadlines.',
                inLanguage: 'en',
                isPartOf: { '@id': `${siteConfig.url}/#app` },
              },
              breadcrumbSchema('/how-to-play', [
                { name: 'How to Play', path: '/how-to-play' },
              ]),
            ],
          }),
        },
      ],
    };
  },
});

/**
 * One set of picks that shows every way a pick can score, the P5 to P6 case
 * included. `finished` agrees across the set, so it is a possible result.
 */
const EXAMPLE_PICKS = [
  { code: 'NOR', team: 'McLaren', nationality: 'GB', finished: 1, points: 5 },
  { code: 'RUS', team: 'Mercedes', nationality: 'GB', finished: 7, points: 0 },
  { code: 'LEC', team: 'Ferrari', nationality: 'MC', finished: 4, points: 3 },
  {
    code: 'VER',
    team: 'Red Bull Racing',
    nationality: 'NL',
    finished: 2,
    points: 1,
  },
  { code: 'HAM', team: 'Ferrari', nationality: 'GB', finished: 6, points: 3 },
] as const;

const scoringRows = [
  {
    points: 5,
    title: 'Exact position',
    description: 'Your driver finishes in the position you predicted.',
  },
  {
    points: 3,
    title: 'One position away',
    description:
      'Your driver finishes one place above or below your prediction, even P5 to P6.',
  },
  {
    points: 1,
    title: 'In the actual Top 5',
    description:
      'Your driver finishes in the Top 5 but is at least two places away.',
  },
  {
    points: 0,
    title: 'No scoring match',
    description:
      'Your driver is outside the Top 5 and is not one position away.',
  },
] as const;

const sessionRows = [
  {
    weekend: 'Regular weekend',
    sessions: ['Practice 1', 'Practice 2', 'Practice 3', 'Qualifying', 'Race'],
  },
  {
    weekend: 'Sprint weekend',
    sessions: [
      'Practice 1',
      'Sprint Qualifying',
      'Sprint',
      'Qualifying',
      'Race',
    ],
  },
] as const;

const quickSteps = [
  {
    title: 'Rank your Top 5',
    copy: 'Choose five unique drivers in the order you expect them to finish.',
  },
  {
    title: 'Make your team-mate picks',
    copy: 'Choose which driver will finish ahead in each team.',
  },
  {
    title: 'Score and climb',
    copy: 'Earn points after official results are published and compare your rank.',
  },
] as const;

const SECTION = 'mt-16 sm:mt-24';

/** The picture for each step: your five, a duel, the leaderboard. */
const STEP_ART: readonly ReactNode[] = [
  <span key="five" className="flex -space-x-2">
    {EXAMPLE_PICKS.map((pick) => (
      <DriverHelmet
        key={pick.code}
        code={pick.code}
        team={pick.team}
        className="w-12"
      />
    ))}
  </span>,
  <span key="duel" className="flex items-end gap-2">
    <DriverHelmet code="NOR" team="McLaren" mood="happy" className="w-16" />
    <DriverHelmet code="PIA" team="McLaren" mood="sad" className="w-12" />
  </span>,
  <span key="climb" className="block w-36">
    <PlayerCar
      player={{ userId: 'you', carColor: 'yellow', helmetColor: 'cream' }}
      mood="happy"
    />
  </span>,
];

/**
 * The rules page. It is read by people deciding whether to play, so it teaches
 * with the game's own pieces: a scored podium, a duel, the points balls.
 */
function HowToPlayPage() {
  const inApp = useInAppView();
  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-14">
        <header>
          <h1 className="night-title">How to play Grand Prix Picks</h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-text sm:text-lg">
            Pick the drivers you think will finish ahead, score points in every
            session, and climb the leaderboard.
          </p>
          {inApp ? null : (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link to="/" hash="make-picks" data-page-cta>
                  Try the F1 picker
                </Link>
              </Button>
              <Button asChild size="md" variant="secondary">
                <Link to="/leaderboard">View leaderboard</Link>
              </Button>
            </div>
          )}
        </header>

        <section aria-labelledby="quick-start-heading" className={SECTION}>
          <h2 id="quick-start-heading" className="gpp-display-h2">
            The quick version
          </h2>
          <ol className="mt-8 grid gap-10 sm:grid-cols-3 sm:gap-6">
            {quickSteps.map((step, index) => (
              <li key={step.title}>
                <span aria-hidden className="flex h-16 items-end">
                  {STEP_ART[index]}
                </span>
                <h3 className="mt-4 text-xl font-black text-text">
                  <span className="text-accent">{index + 1}</span> {step.title}
                </h3>
                <p className="gpp-reading-copy mt-1 text-text">{step.copy}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="top-five-heading" className={SECTION}>
          <h2 id="top-five-heading" className="gpp-display-h2">
            Top 5 scoring
          </h2>
          <p className="gpp-reading-copy mt-3 max-w-2xl text-text">
            Each of your five picks is judged on its own, up to 25 points a
            session.
          </p>

          <div className="mt-8 grid items-start gap-10 md:grid-cols-2">
            <div>
              <div aria-hidden>
                <Podium>
                  {EXAMPLE_PICKS.map((pick, index) => (
                    <PodiumSlot
                      key={pick.code}
                      position={index + 1}
                      driver={pick}
                      points={pick.points}
                      mood={
                        pick.points === 5
                          ? 'happy'
                          : pick.points === 0
                            ? 'out'
                            : 'ok'
                      }
                    />
                  ))}
                </Podium>
              </div>
              <ol
                aria-label="Example picks"
                className="mt-3 grid grid-cols-5 gap-1.5 text-center text-xs leading-tight font-bold text-text sm:text-sm"
              >
                {EXAMPLE_PICKS.map((pick, index) => (
                  <li key={pick.code}>
                    <span className="sr-only">
                      {pick.code}, picked P{index + 1}, scores {pick.points}
                      :{' '}
                    </span>
                    Finished P{pick.finished}
                  </li>
                ))}
              </ol>
            </div>
            <dl className="space-y-2">
              {scoringRows.map((row) => (
                <div
                  key={row.points}
                  className="night-row flex items-center gap-4 px-4 py-3"
                >
                  <dt className="contents">
                    <PointsBall points={row.points} size="md" />
                    <span className="sr-only">
                      {row.points === 1 ? 'point' : 'points'}
                    </span>
                  </dt>
                  <dd>
                    <h3 className="text-lg leading-tight font-black text-text">
                      {row.title}
                    </h3>
                    <p className="mt-0.5 text-sm leading-snug text-text-soft">
                      {row.description}
                    </p>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section aria-labelledby="h2h-heading" className={SECTION}>
          <div className="grid gap-8 md:grid-cols-2 md:items-center">
            <div>
              <h2 id="h2h-heading" className="gpp-display-h2">
                Team-mate Head-to-Head
              </h2>
              <p className="gpp-reading-copy mt-3 max-w-xl text-text">
                After saving your Top 5, choose which driver from each team-mate
                pairing will finish ahead. Every correct matchup earns 1 point.
                An incorrect or unscorable matchup earns 0.
              </p>
            </div>
            <figure className="night-row flex items-center justify-between gap-3 px-4 py-5 sm:px-8">
              <span className="flex flex-col items-center gap-2">
                <DriverHelmet
                  code="NOR"
                  team="McLaren"
                  mood="happy"
                  className="w-20"
                />
                <CodePlate code="NOR" team="McLaren" />
              </span>
              <figcaption className="flex flex-col items-center gap-2 text-center text-sm font-bold text-text">
                <PointsBall points={1} size="md" />
                <span className="sr-only">point:</span>
                You picked Norris, and he finishes ahead
              </figcaption>
              <span className="flex flex-col items-center gap-2">
                <DriverHelmet
                  code="PIA"
                  team="McLaren"
                  mood="sad"
                  className="w-20"
                />
                <CodePlate code="PIA" team="McLaren" />
              </span>
            </figure>
          </div>
        </section>

        <section aria-labelledby="sessions-heading" className={SECTION}>
          <h2 id="sessions-heading" className="gpp-display-h2">
            Every session is its own game
          </h2>
          <p className="gpp-reading-copy mt-3 max-w-3xl text-text">
            Make a separate Top 5 and Head-to-Head prediction for each
            qualifying, sprint and race session. Practice sessions do not count.
          </p>

          <div className="mt-8 grid gap-8 sm:grid-cols-2">
            {sessionRows.map((row) => (
              <div key={row.weekend}>
                <h3 className="text-lg font-black text-text">{row.weekend}</h3>
                <ol className="mt-3 space-y-2">
                  {row.sessions.map((session) => {
                    const scored = !session.startsWith('Practice');
                    return (
                      <li
                        key={session}
                        className={`flex items-center justify-between gap-2 rounded-lg border-4 border-ink px-4 py-2.5 ${
                          scored
                            ? 'bg-panel text-text'
                            : 'bg-transparent text-text-muted'
                        }`}
                      >
                        <span className={scored ? 'font-black' : ''}>
                          {session}
                        </span>
                        <span
                          className={
                            scored
                              ? 'night-chip border-2 bg-button-accent px-2 py-0.5 text-xs text-ink'
                              : 'text-xs'
                          }
                        >
                          {scored ? 'Picks' : 'No picks'}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        </section>
      </div>

      <ReadingSurface className="max-w-4xl">
        <div className="grid gap-9 md:grid-cols-3">
          <section aria-labelledby="deadlines-heading">
            <h2 id="deadlines-heading" className={READING_HEADING}>
              Deadlines
            </h2>
            <p className="gpp-reading-copy mt-2">
              Each session locks at its scheduled start time. You can revise
              saved picks until then.
            </p>
          </section>
          <section aria-labelledby="privacy-heading">
            <h2 id="privacy-heading" className={READING_HEADING}>
              Pick privacy
            </h2>
            <p className="gpp-reading-copy mt-2">
              Your saved picks remain visible to you. Other players&apos; picks
              stay hidden until the session locks.
            </p>
          </section>
          <section aria-labelledby="leaderboards-heading">
            <h2 id="leaderboards-heading" className={READING_HEADING}>
              Leaderboards
            </h2>
            <p className="gpp-reading-copy mt-2">
              Compare total scores for a race weekend or the full season, then
              view everyone or only players you follow.{' '}
              <Link to="/leaderboard" className={READING_LINK}>
                Explore the leaderboard
              </Link>
            </p>
          </section>
        </div>

        <QuestionList
          id="questions-heading"
          heading="Good to know"
          items={QUESTIONS}
          className="mt-14"
        />
      </ReadingSurface>

      <PicksCallToAction className="px-4 py-12" placement="how_to_play" />
    </div>
  );
}

const QUESTIONS = [
  {
    question: 'Is it free?',
    answer:
      'Yes. Making predictions, earning points, and competing on the season leaderboard or in private leagues is free.',
  },
  {
    question: 'Do I need an account?',
    answer:
      'Yes. A free account is required to save your picks, earn points, and appear on the leaderboard. You can try the picker before signing up.',
  },
  {
    question: 'Is H2H required?',
    answer:
      'No. Your Top 5 is still valid if you skip H2H, but correct H2H picks add to your Combined score.',
  },
  {
    question: 'When are scores available?',
    answer:
      'Scores appear after official results for the session are published. Corrections are recalculated if results are later amended.',
  },
  {
    question: 'What about penalties?',
    answer: (
      <>
        We score the official FIA classification, which is not the same as the
        starting grid. A driver who qualifies P4 and takes a ten-place grid
        penalty is still <strong>classified P4 for qualifying</strong>, and
        starts P14 on Sunday: your qualifying pick scores against the P4.
        Post-race penalties are the other way round, because they do change the
        race classification, so those sessions are rescored.{' '}
        <Link to="/results-policy" className={READING_LINK}>
          Read the results policy
        </Link>
        .
      </>
    ),
  },
] as const;
