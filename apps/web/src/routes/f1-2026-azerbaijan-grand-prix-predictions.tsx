import { api } from '@convex-generated/api';
import { createFileRoute, notFound } from '@tanstack/react-router';

import { ExternalSource } from '@/components/race-writeups/ExternalSource';
import { BakuCrashMap } from '@/components/race-writeups/BakuCrashMap';
import { RaceFaqSection } from '@/components/race-writeups/RaceFaqSection';
import { RaceWriteupFinish } from '@/components/race-writeups/RaceWriteupFinish';
import { RaceWriteupHero } from '@/components/race-writeups/RaceWriteupHero';
import { RaceWriteupNextRound } from '@/components/race-writeups/RaceWriteupNextRound';
import { RaceWriteupOfficialResult } from '@/components/race-writeups/RaceWriteupOfficialResult';
import { RaceWriteupPage } from '@/components/race-writeups/RaceWriteupPage';
import {
  RACE_WRITEUP_CIRCUIT_ANCHOR,
  RaceWriteupFigure as Figure,
  RaceWriteupSection,
} from '@/components/race-writeups/RaceWriteupSection';
import { TyreCompoundSection } from '@/components/race-writeups/TyreCompoundSection';
import { SessionConsensusSections } from '@/components/SessionConsensus';
import { WriteUpNewsPhoto } from '@/components/WriteUpNewsPhoto';
import { lastReviewedAt } from '@/lib/lastReviewed';
import { bucketWeatherNow } from '@/lib/weatherNow';
import { setRaceDataCacheHeaders } from '@/lib/publicPageCacheHeaders';
import {
  getRaceWriteupPhase,
  isRaceWriteupLive,
  raceWriteupHeroSummary,
} from '@/lib/raceWriteupPhase';
import {
  BAKU_FERRARI_WRITEUP_IMAGE,
  BAKU_START_WRITEUP_IMAGE,
} from '@/lib/azerbaijan2026WriteUpImages';
import { bakuCrashDatasetSchema } from '@/lib/bakuDataset';
import { raceWriteupPageHead } from '@/lib/raceWriteupSeo';
import { getRaceWriteupReviewedAt } from '@/lib/raceWriteups';
import { routeQuery } from '@/lib/routeQuery';

const RACE_SLUG = 'azerbaijan-2026';

/**
 * The circuit section's heading, declared once because two places use it:
 * the section itself and the hero link that scrolls to it.
 */
const SIGNALS_HEADING = 'The Baku City Circuit';
const PATH = '/f1-2026-azerbaijan-grand-prix-predictions';
const PROSE_REVIEWED = getRaceWriteupReviewedAt(RACE_SLUG);
const PROSE_REVIEWED_AT = lastReviewedAt(PROSE_REVIEWED);

const F1_EVENT_SOURCE = 'https://www.formula1.com/en/racing/2026/azerbaijan';
const SATURDAY_SOURCE =
  'https://www.formula1.com/en/latest/article/its-race-week-5-storylines-we%27re-excited-about-ahead-of-the-2026-azerbaijan-grand-prix.6l5UWWsSVJdtKOpR8KDSzZ';
const TYRE_SOURCE =
  'https://press.pirelli.com/tyre-compound-selections-for-baku-sepang-and-singapore/';
const FORM_SOURCE =
  'https://www.formula1.com/en/latest/article/strategy-guide-what-are-the-tactical-options-for-the-azerbaijan-grand-prix.7tfp6ZvfiLy6dJ0D598abf.7tfp6ZvfiLy6dJ0D598abf';
const QUALIFYING_2025_SOURCE =
  'https://www.autosport.com/f1/news/six-shunts-azerbaijans-2025-f1-qualifying-broke-a-red-flag-record/10761064/';
const RACE_SOURCE =
  'https://www.formula1.com/en/latest/article/what-the-teams-said-race-day-in-azerbaijan-2025.6AWm00FUiNNbYWhkFqRjLH';
/**
 * The official classification, for the winning margin: the race report says
 * "one tenth", the classification says 0.196s, and a number on this page
 * follows the classification.
 */
const OFFICIAL_RESULT_SOURCE =
  'https://www.formula1.com/en/results/2026/races/1295/azerbaijan/race-result';
const RACE_REPORT_SOURCE =
  'https://www.formula1.com/en/latest/article/russell-narrowly-holds-off-verstappen-to-take-victory-over-the-line-in-chaotic-azerbaijan-gp.5J4lgNh82JDL2GM302irF0';
const COLAPINTO_PENALTY_SOURCE =
  'https://www.planetf1.com/news/fia-franco-colapinto-penalty-azerbaijan-grand-prix';

const FAQS = [
  {
    question: 'Why was the 2026 Azerbaijan Grand Prix on a Saturday?',
    answer:
      'Formula 1 and the FIA moved the race from Sunday 27 September to Saturday 26 September to avoid Azerbaijan’s Remembrance Day. Every session moved one day earlier, so practice started on Thursday and qualifying was on Friday.',
  },
  {
    question: 'When was the 2026 Azerbaijan Grand Prix?',
    answer:
      'The weekend ran from Thursday 24 to Saturday 26 September 2026 in Baku. Qualifying started at 16:00 Baku time on Friday and the 51-lap Grand Prix started at 15:00 on Saturday.',
  },
  {
    question: 'Is Baku a street circuit?',
    answer:
      'Yes. The 6.003-kilometre Baku City Circuit uses public roads, including the narrow section through the old city and the long flat-out run to Turn 1.',
  },
] as const;

export const Route = createFileRoute(
  '/f1-2026-azerbaijan-grand-prix-predictions',
)({
  component: AzerbaijanGrandPrixPredictionsPage,
  loader: async ({ context }) => {
    await setRaceDataCacheHeaders();
    const weatherNow = Date.now();
    const [race, weather, news, consensus, top5, nextRace] = await Promise.all([
      context.queryClient.ensureQueryData(
        routeQuery(api.races.getRaceBySlug, { slug: RACE_SLUG }),
      ),
      context.queryClient.ensureQueryData(
        routeQuery(api.weather.getForWriteup, {
          raceSlug: RACE_SLUG,
          now: bucketWeatherNow(weatherNow),
        }),
      ),
      context.queryClient.ensureQueryData(
        routeQuery(api.raceNews.list, { raceSlug: RACE_SLUG }),
      ),
      // Both are keyed on the slug and empty until a session locks or
      // results publish, so they have to be in the SSR HTML.
      context.queryClient.ensureQueryData(
        routeQuery(api.consensus.getWeekendConsensusForRaceSlug, {
          raceSlug: RACE_SLUG,
        }),
      ),
      context.queryClient.ensureQueryData(
        routeQuery(api.results.getEnrichedTop5BySessionForRaceSlug, {
          raceSlug: RACE_SLUG,
        }),
      ),
      context.queryClient.ensureQueryData(
        routeQuery(api.races.getNextRace, {}),
      ),
    ]);
    if (!race) {
      throw notFound();
    }
    return {
      race,
      weather,
      weatherNow,
      news,
      consensus,
      top5,
      nextRace,
    };
  },
  head: ({ loaderData, match }) =>
    raceWriteupPageHead({
      path: PATH,
      raceSlug: RACE_SLUG,
      title: '2026 Azerbaijan Grand Prix Predictions & Picks | Baku',
      description: {
        live: 'Make your 2026 Azerbaijan Grand Prix predictions. Baku races on Saturday this year, with practice starting Thursday. Pick a top 5 for every session.',
        finished:
          '2026 Azerbaijan Grand Prix predictions, scored against the official Baku classification. See your Top 5 and team-mate picks alongside the results.',
        cancelled: 'The 2026 Azerbaijan Grand Prix was called off.',
      },
      imageAlt:
        'Grand Prix Picks race card for the 2026 Azerbaijan Grand Prix at Baku City Circuit.',
      reviewedAt: PROSE_REVIEWED_AT,
      eventName: '2026 Azerbaijan Grand Prix',
      breadcrumbName: 'Azerbaijan Grand Prix predictions',
      race: loaderData?.race,
      news: loaderData?.news?.items,
      search: match.search,
      faqs: FAQS,
      extraGraph: [bakuCrashDatasetSchema(PATH)],
    }),
});

function AzerbaijanGrandPrixPredictionsPage() {
  const { race, weather, weatherNow, consensus, top5, nextRace } =
    Route.useLoaderData();
  const phase = getRaceWriteupPhase(race, weatherNow);
  const isLive = isRaceWriteupLive(phase);
  const archiveSessions = (['quali', 'race'] as const).map((session) => ({
    session,
    classification: top5[session] ?? [],
    consensus: consensus[session] ?? null,
  }));
  const consensusSessions = archiveSessions.flatMap((entry) =>
    entry.consensus
      ? [
          {
            session: entry.session,
            consensus: entry.consensus,
            classification: entry.classification,
          },
        ]
      : [],
  );

  return (
    <RaceWriteupPage
      hero={
        <RaceWriteupHero
          flagCode="AZ"
          eyebrow={`24–26 Sep · Baku · Round ${race.round}`}
          title="Azerbaijan Grand Prix 2026 predictions"
          summary={raceWriteupHeroSummary(
            phase,
            'The Azerbaijan Grand Prix',
            'The Grand Prix moved to Saturday this year, so practice starts on Thursday and qualifying is on Friday.',
          )}
          phase={phase}
          raceSlug={RACE_SLUG}
          venueName="Baku"
          signalsHeading={SIGNALS_HEADING}
          schedule={{
            race,
            timeZone: 'Asia/Baku',
            timeZoneLabel: 'Baku time',
            weather,
            now: weatherNow,
          }}
        />
      }
      storeLinkInFooter
      reviewedAt={PROSE_REVIEWED_AT}
      sources={
        <>
          Schedule and circuit:{' '}
          <ExternalSource href={F1_EVENT_SOURCE}>Formula 1</ExternalSource>.
          Saturday change:{' '}
          <ExternalSource href={SATURDAY_SOURCE}>Formula 1</ExternalSource>.
          Tyres: <ExternalSource href={TYRE_SOURCE}>Pirelli</ExternalSource>.
          2025 form:{' '}
          <ExternalSource href={FORM_SOURCE}>
            Formula 1 strategy guide
          </ExternalSource>{' '}
          and{' '}
          <ExternalSource href={RACE_SOURCE}>
            Formula 1 team quotes
          </ExternalSource>
          . 2025 qualifying:{' '}
          <ExternalSource href={QUALIFYING_2025_SOURCE}>
            Autosport
          </ExternalSource>
          .
        </>
      }
    >
      {/* The result leads a finished page: a reader arriving after the race
          came for the classification, then how the field picked it. */}
      {phase === 'finished' ? (
        <>
          <RaceWriteupOfficialResult
            sessions={archiveSessions}
            venueName="Baku"
          />
          <SessionConsensusSections sessions={consensusSessions} />
          <RaceReport />
        </>
      ) : null}

      <Circuit />
      <BakuCrashMap />
      <TyreChoice />

      <RaceFaqSection faqs={FAQS} />

      {phase === 'finished' ? (
        <RaceWriteupNextRound nextRace={nextRace} />
      ) : null}

      <RaceWriteupFinish
        isLive={isLive}
        phase={phase}
        raceId={race._id}
        round={race.round}
        season={race.season}
        raceSlug={RACE_SLUG}
        venueName="Baku"
        nextRace={phase === 'finished' ? undefined : nextRace}
      />
    </RaceWriteupPage>
  );
}

/**
 * What decided the race, on the finished page only. Every figure is from the
 * official classification; the incident is from the race report and the
 * stewards' decision.
 */
function RaceReport() {
  return (
    <RaceWriteupSection id="race-report" heading="What decided the race">
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Russell converted pole into the win and beat Verstappen by{' '}
        <Figure>0.196 seconds</Figure>, with Hadjar a further 10.5 seconds back
        in third for a Red Bull double podium.{' '}
        <ExternalSource href={OFFICIAL_RESULT_SOURCE}>
          The official race result
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Albon&rsquo;s error brought out the Safety Car. On the restart Colapinto
        locked up and took out his Alpine team-mate Gasly and Norris, and the
        stewards gave him a five-place grid penalty for the next race.{' '}
        <ExternalSource href={RACE_REPORT_SOURCE}>
          Read the F1 race report
        </ExternalSource>{' '}
        and{' '}
        <ExternalSource href={COLAPINTO_PENALTY_SOURCE}>
          the penalty decision
        </ExternalSource>
        .
      </p>
    </RaceWriteupSection>
  );
}

/**
 * The circuit's figures, written into the prose in bold rather than set as a
 * four-up strip: a reader got the numbers without what they mean. The start
 * time is in the hero's schedule card and is not repeated here.
 */
function Circuit() {
  return (
    <RaceWriteupSection
      id={RACE_WRITEUP_CIRCUIT_ANCHOR}
      heading={SIGNALS_HEADING}
      aside={<WriteUpNewsPhoto {...BAKU_START_WRITEUP_IMAGE} />}
    >
      <p className="gpp-reading-copy mt-4 text-text-muted">
        Baku is a street circuit of <Figure>6.003 km</Figure> and{' '}
        <Figure>20 corners</Figure>, and the Grand Prix runs for{' '}
        <Figure>51 laps</Figure>. The cars are flat out for{' '}
        <Figure>2.2 km</Figure> between Turn 16 and Turn 1, along the shoreline
        and down the start/finish straight, and then brake from around{' '}
        <Figure>350 km/h</Figure> for the 90-degree Turn 1, where most of the
        overtaking happens.{' '}
        <ExternalSource href={F1_EVENT_SOURCE}>
          Formula 1&rsquo;s circuit guide
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Away from the straight, the lap winds through the old town. Turns 8 to
        10 run past the medieval city walls on the narrowest part of the track.
        Teams have to choose between downforce for the slow corners and low drag
        for the straight.
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Qualifying in 2025 was stopped <Figure>six times</Figure>, a Formula 1
        record, and six different drivers crashed.{' '}
        <ExternalSource href={QUALIFYING_2025_SOURCE}>
          Autosport on the record
        </ExternalSource>
        .
      </p>
    </RaceWriteupSection>
  );
}

function TyreChoice() {
  return (
    <TyreCompoundSection
      heading="Baku gets the softest three tyres"
      venue="Baku"
      hardest="C3"
      aside={<WriteUpNewsPhoto {...BAKU_FERRARI_WRITEUP_IMAGE} />}
    >
      <p className="gpp-reading-copy mt-7 text-text-muted">
        Degradation was low in 2025, and Verstappen won with a single stop from
        hard to medium after an early Safety Car.{' '}
        <ExternalSource href={RACE_SOURCE}>
          What the teams said after the 2025 race
        </ExternalSource>
        .
      </p>
    </TyreCompoundSection>
  );
}
