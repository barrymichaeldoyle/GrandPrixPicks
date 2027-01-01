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
                  'The rules of the Grand Prix Picks F1 prediction game: Top 5 scoring, team-mate picks, and session deadlines.',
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
      'Your driver finishes in the Top 5, two or more places from your pick.',
  },
  {
    points: 0,
    title: 'Anything else',
    description:
      'Your driver finishes outside the Top 5, two or more places from your pick.',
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
    copy: 'Pick five drivers in the order you think they’ll finish.',
  },
  {
    title: 'Make your team-mate picks',
    copy: 'Choose which driver will finish ahead in each team.',
  },
  {
    title: 'Score points',
    copy: 'Your points go in once the official result is published.',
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
            Predict the top five for every qualifying, sprint and race session.
            The&nbsp;closer you are, the more points you score.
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
            Each of your five picks scores on its own. The most you can score in
            a session is 25 points.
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
                Team-mate picks
              </h2>
              <p className="gpp-reading-copy mt-3 max-w-xl text-text">
                After you save your Top 5, pick which driver will finish ahead
                in each team. Each correct pick is worth 1 point. If neither
                driver starts, nobody scores.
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
            Each session scores separately
          </h2>
          <p className="gpp-reading-copy mt-3 max-w-3xl text-text">
            Every qualifying, sprint and race session has its own Top 5 and{' '}
            <span className="whitespace-nowrap">team-mate picks.</span>{' '}
            Practice&nbsp;doesn’t&nbsp;count.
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
              Each session locks at its scheduled start time. You can change
              your picks until then.
            </p>
          </section>
          <section aria-labelledby="privacy-heading">
            <h2 id="privacy-heading" className={READING_HEADING}>
              Pick privacy
            </h2>
            <p className="gpp-reading-copy mt-2">
              Nobody else can see your picks until the session locks, and you
              can’t see theirs.
            </p>
          </section>
          <section aria-labelledby="leaderboards-heading">
            <h2 id="leaderboards-heading" className={READING_HEADING}>
              Leaderboards
            </h2>
            <p className="gpp-reading-copy mt-2">
              See scores for one race weekend or the whole season, for everyone
              or only the players you follow.{' '}
              <Link to="/leaderboard" className={READING_LINK}>
                View&nbsp;the&nbsp;leaderboard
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
    answer: 'Yes, all of it, including the leaderboards and private leagues.',
  },
  {
    question: 'Do I need an account?',
    answer:
      'Yes, to save your picks. It’s free, and you can try the picker before you sign up.',
  },
  {
    question: 'What if I leave out team-mate picks?',
    answer:
      'They’re worth up to 11 points a session, so it pays to make them all. When the session locks, we fill in any you left open from your Top 5, then from your default picks.',
  },
  {
    question: 'What if I miss a weekend?',
    answer: (
      <>
        We use your default picks, so you don’t fall too far behind. They start
        as your season picks, or the first weekend you pick in full. You can{' '}
        <Link to="/settings" hash="default-picks" className={READING_LINK}>
          change your default picks
        </Link>{' '}
        at any time.
      </>
    ),
  },
  {
    question: 'When are scores available?',
    answer:
      'Once the official result for the session is published. If it changes later, we rescore it.',
  },
  {
    question: 'What about penalties?',
    answer: (
      <>
        Grid penalties don’t change qualifying results. A driver who qualifies
        P4 and takes a ten-place grid penalty still counts as P4 for your
        qualifying picks. A penalty after the race can change the race result,
        and then we rescore it.{' '}
        <Link to="/results-policy" className={READING_LINK}>
          Read the results policy
        </Link>
        .
      </>
    ),
  },
] as const;
