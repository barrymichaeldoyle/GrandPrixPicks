import { api } from '@convex-generated/api';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import type { FunctionReturnType } from 'convex/server';

import { DriverBadge } from '@/components/DriverBadge';
import { Flag } from '@/components/Flag';
import { ExternalSource } from '@/components/race-writeups/ExternalSource';
import { RaceFaqSection } from '@/components/race-writeups/RaceFaqSection';
import { RaceWriteupChampionshipContext } from '@/components/race-writeups/RaceWriteupChampionshipContext';
import { RaceWriteupFinish } from '@/components/race-writeups/RaceWriteupFinish';
import { RaceWriteupHero } from '@/components/race-writeups/RaceWriteupHero';
import { RaceWriteupNextRound } from '@/components/race-writeups/RaceWriteupNextRound';
import { RaceWriteupOfficialResult } from '@/components/race-writeups/RaceWriteupOfficialResult';
import { RaceWriteupPage } from '@/components/race-writeups/RaceWriteupPage';
import {
  RaceWriteupFigure as Figure,
  RaceWriteupSection,
} from '@/components/race-writeups/RaceWriteupSection';
import { RaceWriteupTrackMap } from '@/components/race-writeups/RaceWriteupTrackMap';
import { TyreCompoundSection } from '@/components/race-writeups/TyreCompoundSection';
import { SessionConsensusSections } from '@/components/SessionConsensus';
import { WeekendNewsSection } from '@/components/WeekendNewsSection';
import { WeekendPracticeSection } from '@/components/WeekendPracticeSection';
import { WriteUpNewsPhoto } from '@/components/WriteUpNewsPhoto';
import { lastReviewedAt } from '@/lib/lastReviewed';
import { bucketWeatherNow } from '@/lib/weatherNow';
import { setRaceDataCacheHeaders } from '@/lib/publicPageCacheHeaders';
import {
  getRaceWriteupPhase,
  isRaceWriteupLive,
  raceWriteupHeroSummary,
} from '@/lib/raceWriteupPhase';
import { raceWriteupPageHead } from '@/lib/raceWriteupSeo';
import {
  FORMULA_THREE_WRITEUP_IMAGE,
  JARAMA_WRITEUP_IMAGE,
  PIRELLI_MEDIUM_WRITEUP_IMAGE,
} from '@/lib/madrid2026WriteUpImages';
import { getRaceWriteupReviewedAt } from '@/lib/raceWriteups';
import { routeQuery } from '@/lib/routeQuery';

import { RACE_WRITEUP_PICKS_ANCHOR } from '@/components/race-writeups/DeferredRaceWriteupPicks';

/** The date the hand-written prose on this page was last checked. */
const PROSE_REVIEWED = getRaceWriteupReviewedAt('madrid-2026');

const PROSE_REVIEWED_AT = lastReviewedAt(PROSE_REVIEWED);

const PATH = '/f1-2026-madrid-grand-prix-predictions';
const RACE_SLUG = 'madrid-2026';

/**
 * The circuit section's heading, declared once because two places use it:
 * the section itself and the hero link that scrolls to it.
 */
const F1_EVENT_SOURCE = 'https://www.formula1.com/en/racing/2026/spain';
const CORNER_SOURCE =
  'https://www.the-race.com/formula-1/madrid-f1-track-spanish-gp-standout-corner-la-monumental-our-verdict/';
const VERSTAPPEN_SIM_SOURCE =
  'https://racingnews365.com/max-verstappen-predicts-big-shunts-at-madrid-f1-weekend';
const SAINZ_WEDNESDAY_SOURCE =
  'https://www.tsn.ca/motorsports/formula-1/article/sainz-expects-fun-but-intense-new-track-as-spanish-gp-returns-to-sold-out-crowd-in-madrid/';
const MADRID_ATTENDANCE_SOURCE =
  'https://www.madring.com/notas-prensa/madring-ya-esta-listo';
const WILLIAMS_UPGRADE_SOURCE =
  'https://cadenaser.com/nacional/2026/09/09/carlos-sainz-tengo-ganas-de-probar-el-madring-que-diria-que-es-parecido-a-baku-y-a-yeda-cadena-ser/';
const TEST_SOURCE =
  'https://www.grandprix.com/news/madring-praise-red-flags-first-formula-3-test-2026.html';
const TYRE_SOURCE =
  'https://press.pirelli.com/the-madring-makes-its-world-championship-debut-with-the-challenge-of-the-monumental/';
const F3_OFFICIAL_SOURCE =
  'https://www.fiaformula3.com/en/latest/article/fia-formula-3-to-hold-official-tests-at-madring-in-august-as-the-2026-f3-season-finale-expands-with-additional-feature-race.1VGQYdEuNMGEGVM51PyEDH';
const RED_FLAG_SOURCE =
  'https://www.planetf1.com/news/madring-spanish-grand-prix-2026-red-flags';
const VOWLES_SOURCE =
  'https://www.grandprix.com/news/vowles-warns-madring-could-be-car-wrecking.html';
const SAINZ_LABEL_SOURCE =
  'https://www.grandprix.com/news/sainz-questions-madring-car-killer-description.html';
const LAP_TIME_SOURCE =
  'https://www.pitdebrief.com/post/2026-f3-in-season-testing-madrid-2/';
const THEFT_SOURCE =
  'https://www.grandprix.com/news/police-investigate-cable-theft-at-madring.html';
const BUILD_SOURCE =
  'https://www.racingcircuits.info/europe/spain/madring.html';
const WILLIAMS_LIVERY_SOURCE =
  'https://www.williamsf1.com/articles/10ecea73-d25f-42fe-9208-6728bb35f0bd/atlassian-and-williams-f1-team-drive-a-legacy-of-teamwork-forwards-with-special-madrid-race';
const JARAMA_SOURCE =
  'https://www.motorsportmagazine.com/articles/single-seaters/f1/gilles-villeneuves-1981-spanish-caravan-he-won-with-a-dog-of-a-car/';
const LAYOUT_SOURCE =
  'https://www.the-race.com/formula-1/madrid-f1-circuit-layout-revealed/';
const SAINZ_SOURCE =
  'https://www.planetf1.com/news/carlos-sainz-lands-new-role-ahead-of-key-f1-2026-arrival';
const MONZA_RESULT_SOURCE =
  'https://www.formula1.com/en/latest/article/antonelli-beats-russell-to-italian-grand-prix-win-with-stunning-comeback-drive.15WtFEBT5JEe4drdeO88t2';
const F1_STANDINGS_SOURCE = 'https://www.formula1.com/en/results/2026/drivers';
const FP1_SOURCE =
  'https://www.motorsport.com/f1/news/f1-spanish-gp-fp1-report/10854498/';
const FP2_SOURCE =
  'https://www.pitdebrief.com/post/f1-2026-spanish-gp-fp2-report/';
/** The post-race sources: what happened, then the classification it produced. */
/**
 * The official result, for the winning margin: Formula 1's race report says
 * 4.2s, the classification 4.351s, and the page follows the classification.
 */
const OFFICIAL_RESULT_SOURCE =
  'https://www.formula1.com/en/results/2026/races/1294/spain/race-result';
const RACE_REPORT_SOURCE =
  'https://www.formula1.com/en/latest/article/antonelli-clinches-victory-over-verstappen-and-norris-in-spanish-gp.644ZZfPzRPEaUh2JBHcB9';
const FINAL_CLASSIFICATION_SOURCE =
  'https://www.gpfans.com/en/f1-news/1090243/f1-spanish-grand-prix-2026-results-final-classification-all-penalties-applied-at-madring/';
/** Motor Sport's verdict on the race, for the tyre wear that never came. */
const RACE_VERDICT_SOURCE =
  'https://www.motorsportmagazine.com/articles/single-seaters/f1/the-worst-f1-race-of-2026-why-madring-got-it-so-wrong/';
const QUALIFYING_SOURCE =
  'https://www.skysports.com/f1/news/12040/13584719/spanish-gp-lando-norris-beats-kimi-antonelli-to-first-pole-position-at-madring-after-thrilling-qualifying-finale';
const NORRIS_FINE_SOURCE =
  'https://www.fia.com/system/files/decision-document/2026_spanish_grand_prix_-_infringement_-_car_1_-_pit_lane_speeding.pdf';
const STROLL_PENALTY_SOURCE =
  'https://www.formula1.com/en/latest/article/stroll-set-for-grid-penalty-at-spanish-grand-prix.2OrPCm6GyFhTJRocmnNzWP';

type Championship = FunctionReturnType<
  typeof api.f1Standings.getF1Championship
>;
type StandingsDriver = Championship['drivers'][number];

/*
 * Durable questions only. Weekend analysis belongs in the sections above, and
 * news belongs in `raceNews`, where it retires with the weekend.
 *
 * Two entries were removed for being about the game rather than about this
 * race: how scoring works, and whether picks are visible before a session
 * locks. Both are answered on `/how-to-play` and `/results-policy`, both are
 * linked from the sections that raise them, and repeating them here on every
 * write-up is the cross-page duplication `docs/seo-content-policy.md` exists
 * to stop. Six questions this page can answer beat eight where two belong to
 * another page.
 */
function faqs(finished: boolean) {
  return [
    // Only on the archive: before Sunday the honest answer is that nobody
    // knows. The FAQ schema is built from this same list, so the two describe
    // the same page in every phase.
    ...(finished
      ? [
          {
            question: 'Who won the 2026 Spanish Grand Prix?',
            answer:
              'Kimi Antonelli, ahead of Max Verstappen and Lando Norris. Norris started from pole and led until a Virtual Safety Car let Antonelli pit cheaply and a slow tyre change dropped Norris to fifth.',
          },
        ]
      : []),
    {
      question: finished
        ? 'When was the 2026 Spanish Grand Prix in Madrid?'
        : 'When is the 2026 Spanish Grand Prix in Madrid?',
      answer: finished
        ? 'The Spanish Grand Prix ran from 11 to 13 September 2026 at the Madring in Madrid, over 57 laps.'
        : 'The Spanish Grand Prix runs from 11 to 13 September 2026 at the Madring in Madrid. Qualifying is on Saturday and the 57-lap Grand Prix is on Sunday.',
    },
    {
      question:
        'Is the Madrid Grand Prix the same race as the Spanish Grand Prix?',
      answer:
        'Yes. Madrid Grand Prix is the common shorthand for the 2026 Spanish Grand Prix at the Madring. It is separate from the Barcelona-Catalunya Grand Prix, which was held in June.',
    },
    {
      question: finished
        ? 'Had Formula 1 raced at the Madring before 2026?'
        : 'Has Formula 1 raced at the Madring before?',
      answer: finished
        ? 'No. The 2026 Spanish Grand Prix was the circuit’s debut. Madrid’s previous Grand Prix was at Jarama in 1981.'
        : 'No. This is the circuit’s debut. Madrid last held a Grand Prix at Jarama in 1981.',
    },
    // Whether the circuit would be ready stopped being a question once the
    // race ran, so the archive drops it rather than answering it in the past.
    ...(finished
      ? []
      : [
          {
            question: 'Is the Madring ready for the Spanish Grand Prix?',
            answer:
              'The circuit was signed off by the FIA for Formula 1 on 23 June 2026, and Formula 3 completed a two-day test on it in August. Around 300 metres of cable was stolen from a tunnel section on Sunday 30 August and Spanish police are investigating, but the race schedule is unchanged.',
          },
        ]),
    {
      question: 'What did the Formula 3 test show about the Madring?',
      answer:
        'Formula 3 ran at the Madring on 24 and 25 August and the test produced 19 red flags, 11 of them cars in the barriers. Ugo Ugochukwu set the fastest lap at 1:49.034.',
    },
    finished
      ? {
          question: 'Was there a safety car in the 2026 Spanish Grand Prix?',
          answer:
            'One Virtual Safety Car, when Lance Stroll stopped his Aston Martin at Turn 20 with a brake problem. Mercedes and Red Bull pitted Antonelli, Russell and Verstappen under it, and it ended before Norris could do the same.',
        }
      : {
          question: 'How likely is a safety car at the Madring?',
          answer:
            'There is no Formula 1 race history here to base a probability on. Barriers line much of the lap, and the Formula 3 test had frequent stoppages. Safety cars are a possibility, but that test does not tell us how often they will be needed in a Grand Prix.',
        },
  ];
}

export const Route = createFileRoute('/f1-2026-madrid-grand-prix-predictions')({
  component: MadridGrandPrixPredictionsPage,
  loader: async ({ context }) => {
    await setRaceDataCacheHeaders();
    const weatherNow = Date.now();
    const [
      race,
      championship,
      weather,
      news,
      season,
      practice,
      consensus,
      top5,
      nextRace,
    ] = await Promise.all([
      context.queryClient.ensureQueryData(
        routeQuery(api.races.getRaceBySlug, { slug: RACE_SLUG }),
      ),
      // Live. This weekend is a week after Monza, so a table written before
      // that race is scored would be wrong by the time anyone reads it.
      context.queryClient.ensureQueryData(
        routeQuery(api.f1Standings.getF1Championship, {}),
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
      context.queryClient.ensureQueryData(
        routeQuery(api.races.listCurrentSeason, {}),
      ),
      context.queryClient.ensureQueryData(
        routeQuery(api.practiceResults.getPracticeResultsForRaceSlug, {
          raceSlug: RACE_SLUG,
        }),
      ),
      // How the field picked each session that has locked: the one thing on
      // this page no other publication can print. It joins this wave rather
      // than waiting to learn a session has locked, because it is keyed on
      // the slug alone, answers empty all week, and has to be in the SSR
      // HTML — a client subscription would hide it from the crawler that
      // this page exists for. The backend returns nothing before a lock, so
      // it can never become an answer sheet.
      context.queryClient.ensureQueryData(
        routeQuery(api.consensus.getWeekendConsensusForRaceSlug, {
          raceSlug: RACE_SLUG,
        }),
      ),
      // The official top five per session, for the archive. Keyed on the slug
      // and empty until results publish, so it joins this wave for the same
      // reason the consensus does: it has to be in the SSR HTML.
      context.queryClient.ensureQueryData(
        routeQuery(api.results.getEnrichedTop5BySessionForRaceSlug, {
          raceSlug: RACE_SLUG,
        }),
      ),
      // Read only once this weekend is done, but keyed on nothing, so it
      // costs this wave no round trip it was not already making.
      context.queryClient.ensureQueryData(
        routeQuery(api.races.getNextRace, {}),
      ),
    ]);
    if (!race) {
      throw notFound();
    }
    return {
      race,
      championship,
      weather,
      weatherNow,
      news,
      season,
      practice,
      consensus,
      top5,
      nextRace,
    };
  },
  head: ({ loaderData, match }) =>
    raceWriteupPageHead({
      path: PATH,
      raceSlug: RACE_SLUG,
      title: '2026 Spanish Grand Prix Predictions | Madrid',
      description: {
        live: '2026 Spanish Grand Prix predictions at the Madring in Madrid. Pick a top 5 for qualifying and the race at the circuit\u2019s Formula 1 debut.',
        finished:
          '2026 Spanish Grand Prix predictions scored against the official Madring classification. See who called the top 5 for qualifying and the race.',
        cancelled: 'The 2026 Spanish Grand Prix was called off.',
      },
      imageAlt:
        'Grand Prix Picks race card for the 2026 Spanish Grand Prix at the Madring in Madrid.',
      reviewedAt: PROSE_REVIEWED_AT,
      eventName: '2026 Spanish Grand Prix',
      eventAlternateName: '2026 Madrid Grand Prix',
      breadcrumbName: 'Spanish Grand Prix predictions',
      race: loaderData?.race,
      news: loaderData?.news?.items,
      search: match.search,
      faqs: faqs(loaderData?.race?.status === 'finished'),
    }),
});

function MadridGrandPrixPredictionsPage() {
  const {
    race,
    championship,
    weather,
    weatherNow,
    news,
    season,
    practice,
    consensus,
    top5,
    nextRace,
  } = Route.useLoaderData();
  const phase = getRaceWriteupPhase(race, weatherNow);
  const isLive = isRaceWriteupLive(phase);
  // Only point the hero at the picker once this round is the next on the
  // calendar, as the standard write-ups do: a pick button on a round whose
  // picks have not opened leads nowhere.
  const canPick = isLive && (!nextRace || nextRace.slug === RACE_SLUG);
  // Madrid is a regular weekend, so the sessions that can carry a consensus
  // are qualifying and the race, in the order they run. Each one appears the
  // moment it locks rather than waiting for the race to be scored: a reader
  // picking their race Top 5 on Saturday evening can see what the field did
  // with qualifying, which is the half of the game their own entry cannot
  // show them.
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
  // Read off the standings rather than hard-coded, so a seat change during the
  // season cannot leave this section naming a driver at their old team.
  const spanishDrivers = championship.drivers.filter(
    (driver) => driver.nationality === 'ES',
  );

  return (
    <RaceWriteupPage
      hero={
        // No secondary action. The hero's second link was the heading of
        // "What to watch in practice", the driest section on the page, and
        // that section came off on 2026-09-21: its figures moved into the
        // lap section's prose.
        <RaceWriteupHero
          flagCode="ES"
          eyebrow={`11–13 Sep · Madring · Round ${race.round}`}
          title="2026 Spanish Grand Prix predictions"
          summary={raceWriteupHeroSummary(
            phase,
            'The Spanish Grand Prix',
            'Norris is on pole for the first Spanish Grand Prix at the Madring, 0.011 seconds ahead of Antonelli. The race is on Sunday.',
            'Antonelli won the first Grand Prix at the Madring, after a Virtual Safety Car and a slow McLaren stop cost pole-sitter Norris the lead.',
          )}
          phase={phase}
          raceSlug={RACE_SLUG}
          venueName="Madrid"
          primaryActionTargetId={
            canPick ? RACE_WRITEUP_PICKS_ANCHOR : undefined
          }
          schedule={{
            race,
            timeZone: 'Europe/Madrid',
            timeZoneLabel: 'Madrid time',
            weather,
            now: weatherNow,
          }}
        />
      }
      storeLinkInFooter={!(isLive && news.items.length > 0)}
      reviewedAt={PROSE_REVIEWED_AT}
      sources={
        <>
          Race facts and schedule:{' '}
          <ExternalSource href={F1_EVENT_SOURCE}>Formula 1</ExternalSource>.
          Corner detail:{' '}
          <ExternalSource href={CORNER_SOURCE}>The Race</ExternalSource>. Lap
          layout: <ExternalSource href={LAYOUT_SOURCE}>The Race</ExternalSource>
          . F3 test:{' '}
          <ExternalSource href={TEST_SOURCE}>Grandprix.com</ExternalSource>.
          Tyres: <ExternalSource href={TYRE_SOURCE}>Pirelli</ExternalSource>. F3
          test format:{' '}
          <ExternalSource href={F3_OFFICIAL_SOURCE}>
            FIA Formula 3
          </ExternalSource>
          . Test red flags:{' '}
          <ExternalSource href={RED_FLAG_SOURCE}>PlanetF1</ExternalSource>. Test
          times:{' '}
          <ExternalSource href={LAP_TIME_SOURCE}>Pit Debrief</ExternalSource>.
          Ambassador role:{' '}
          <ExternalSource href={SAINZ_SOURCE}>PlanetF1</ExternalSource>.
          {/* The sections these support render only while the weekend is
              live, so an archive listing them cited facts it no longer
              shows. */}
          {isLive ? (
            <>
              {' '}
              Cable theft:{' '}
              <ExternalSource href={THEFT_SOURCE}>Grandprix.com</ExternalSource>
              . Construction and homologation:{' '}
              <ExternalSource href={BUILD_SOURCE}>
                RacingCircuits.info
              </ExternalSource>
              . Qualifying:{' '}
              <ExternalSource href={QUALIFYING_SOURCE}>
                Sky Sports
              </ExternalSource>
              . Pit-lane fine:{' '}
              <ExternalSource href={NORRIS_FINE_SOURCE}>FIA</ExternalSource>.
              Stroll&rsquo;s grid penalty:{' '}
              <ExternalSource href={STROLL_PENALTY_SOURCE}>
                Formula 1
              </ExternalSource>
              .
            </>
          ) : null}
        </>
      }
    >
      {/* The result leads a finished page: a reader arriving after Sunday
          came for the classification, then how the field picked it and why
          the two differ. */}
      {phase === 'finished' ? (
        <>
          <RaceWriteupOfficialResult
            sessions={archiveSessions}
            venueName="Madrid"
          />
          <SessionConsensusSections sessions={consensusSessions} />
          <RaceReport />
        </>
      ) : null}
      <FormulaThreeTest />
      {/* What changed this week, then what the cars did, then what the field
          made of it. All three date from this weekend, and all three used to
          sit below five sections of circuit analysis that will read the same
          in a year: a reader on Friday met 1981 before they met today. The
          durable material follows, which is also the order it stops
          mattering in. */}
      {isLive ? (
        <>
          <WeekendNewsSection items={news.items} storePage={RACE_SLUG} />
          <SaturdayAtMadring />
          <WeekendPracticeSection
            results={practice}
            raceSlug={RACE_SLUG}
            schedule={race}
          />
          <FridayPractice />
        </>
      ) : null}
      {/* Not gated on the phase. It appears session by session as each one
          locks and it is still the best thing on the page once the race is
          done, so the gate it needs is "has anything locked", which is the
          question the empty list already answers. */}
      {phase === 'finished' ? null : (
        <SessionConsensusSections sessions={consensusSessions} />
      )}
      <TrackMap />
      <LaMonumental />
      <TyreChoice />
      {/* The build and the theft answer "will this happen at all", which
          stops being a question the moment the race runs. The F3 test and
          the Spanish drivers stay: both are still true in the archive. */}
      {isLive ? <TrackReadiness /> : null}
      <SpanishDrivers drivers={spanishDrivers} />
      {isLive ? (
        <>
          <MonzaRecap />
          <RaceWriteupChampionshipContext
            championship={championship}
            races={season.races}
            thisRound={race.round}
            venueName="Madrid"
            sourceUrl={F1_STANDINGS_SOURCE}
          />
        </>
      ) : null}

      <RaceFaqSection faqs={faqs(phase === 'finished')} />

      {/* At the end, where a reader who has finished with this weekend looks
          for the next one. It sat between the race story and the preview
          material, a one-line section breaking the page in two. */}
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
        venueName="Madrid"
        nextRace={phase === 'finished' ? undefined : nextRace}
      />
    </RaceWriteupPage>
  );
}

/** Qualifying classification and the grid changes that follow it. */
function SaturdayAtMadring() {
  return (
    <RaceWriteupSection
      id="saturday-update"
      heading="Norris takes pole in Madrid"
    >
      <p className="gpp-reading-copy mt-4 text-text-muted">
        Norris took the first Formula 1 pole at the Madring in 1:31.824, beating
        Antonelli by 0.011 seconds. Verstappen qualified third, ahead of
        Hamilton, who had crashed in final practice. Leclerc was fifth and
        Russell sixth. Sainz and Alonso were both eliminated in Q1, in 17th and
        18th. Bearman and Stroll set no time.{' '}
        <ExternalSource href={QUALIFYING_SOURCE}>
          Sky Sports&rsquo; qualifying timesheet
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        The stewards recorded Norris at 88.5 km/h in the 80 km/h pit lane during
        qualifying and fined McLaren €900. The decision lists no grid drop, so
        he keeps pole.{' '}
        <ExternalSource href={NORRIS_FINE_SOURCE}>
          FIA stewards&rsquo; decision
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Stroll takes a 40-place grid penalty after Aston Martin fitted new power
        unit parts, which puts him at the back of the field. He also set no time
        in qualifying after a water pressure issue.{' '}
        <ExternalSource href={STROLL_PENALTY_SOURCE}>
          Formula 1&rsquo;s report on the penalty
        </ExternalSource>
        .
      </p>
    </RaceWriteupSection>
  );
}

/** The story behind Friday's classifications. */
function FridayPractice() {
  return (
    <RaceWriteupSection
      id="friday-practice"
      heading="What Friday practice showed"
    >
      <p className="gpp-reading-copy mt-4 text-text-muted">
        Russell led the first Formula 1 session at the Madring in 1:34.077, with
        Antonelli 0.286 seconds behind and Leclerc third. Hamilton and
        Verstappen completed the top five. Heavy traffic disrupted several laps,
        but the session ran without a red flag. Tsunoda stopped early with a
        power-steering problem.{' '}
        <ExternalSource href={FP1_SOURCE}>
          Motorsport.com&rsquo;s FP1 report
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Lindblad crashed at Turn 13 in FP2 and brought out Friday&rsquo;s only
        Formula 1 red flag. He was unhurt, and the session resumed after the
        TecPro barrier was repaired. Norris completed two laps before McLaren
        found a gearbox problem that required a change, so he set no time.
        Alonso joined the session late while Aston Martin repaired a clutch
        problem carried over from practice starts in FP1.{' '}
        <ExternalSource href={FP2_SOURCE}>
          Pit Debrief&rsquo;s FP2 report
        </ExternalSource>
        .
      </p>
    </RaceWriteupSection>
  );
}

/** Formula 3 test findings and drivers’ first impressions. */
function FormulaThreeTest() {
  return (
    <RaceWriteupSection
      id="f3-test"
      heading="What Formula 3 testing showed"
      aside={<WriteUpNewsPhoto {...FORMULA_THREE_WRITEUP_IMAGE} />}
    >
      <p className="gpp-reading-copy mt-4 text-text-muted">
        Formula 3 tested at the Madring on 24 and 25 August. The two days
        produced <Figure>19 red flags</Figure>, including{' '}
        <Figure>11 crashes</Figure> into the barriers.{' '}
        <ExternalSource href={RED_FLAG_SOURCE}>
          PlanetF1&rsquo;s test report
        </ExternalSource>
        . Ugo Ugochukwu set the fastest lap, a <Figure>1:49.034</Figure> on the
        second morning.{' '}
        <ExternalSource href={LAP_TIME_SOURCE}>
          Pit Debrief on the test times
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Most of the crashes happened around Turns 5 to 7 and at Turn 17. Drivers
        also hit the barriers at the exit of Turn 3 and at Turn 14.{' '}
        <ExternalSource href={RED_FLAG_SOURCE}>
          Where the test was interrupted
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Williams counted three broken chassis and six damaged suspensions in the
        test data. Team principal James Vowles said the circuit could be
        particularly hard on the cars.{' '}
        <ExternalSource href={VOWLES_SOURCE}>
          Vowles on the test damage
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Speaking at the Italian Grand Prix, Sainz was more cautious. He said it
        was too early to judge how Formula 1 cars would handle the circuit from
        the Formula 3 test alone.{' '}
        <ExternalSource href={SAINZ_LABEL_SOURCE}>
          Sainz on the Formula 3 comparison
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Speaking in Madrid on Wednesday 9 September, Sainz said simulator laps
        and Formula 3 footage suggested an intense circuit, with &ldquo;turn
        after turn, wall after wall&rdquo;. He compared it with Baku and Jeddah,
        two tracks he enjoys racing on.{' '}
        <ExternalSource href={SAINZ_WEDNESDAY_SOURCE}>
          Sainz on the Madrid lap
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        After driving the circuit in the simulator, Verstappen compared it with
        Jeddah and warned that mistakes could lead to heavy crashes. He also
        said it was difficult to put a clean lap together.{' '}
        <ExternalSource href={VERSTAPPEN_SIM_SOURCE}>
          Verstappen&rsquo;s first impressions
        </ExternalSource>
        .
      </p>
    </RaceWriteupSection>
  );
}

/** Construction status and surface preparation. */
function TrackReadiness() {
  return (
    <RaceWriteupSection id="track-readiness" heading="Circuit preparations">
      <p className="gpp-reading-copy mt-5 text-text-muted">
        Around 300 metres of cable was stolen on Sunday 30 August from
        generators serving a tunnel section of the circuit. Spanish police are
        investigating. The race schedule is unchanged.{' '}
        <ExternalSource href={THEFT_SOURCE}>
          Report on the cable theft
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        The final layer of asphalt was laid on 31 May, and the FIA approved the
        circuit for Formula 1 on 23 June. Work since then has focused on
        grandstands, hospitality and temporary facilities.{' '}
        <ExternalSource href={BUILD_SOURCE}>
          Circuit construction timeline
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        With little running on the new surface, grip was expected to improve as
        Formula 1, Formula 2 and Formula 3 laid down rubber over the weekend,
        which would make lap times from different sessions harder to compare.
      </p>
    </RaceWriteupSection>
  );
}

/** Turn numbers as printed on the lap map, paired with the name in the prose. */
const CORNERS = [
  ['5–6', 'Chicane'],
  ['12', 'La Monumental'],
  ['16–22', 'Exhibition halls'],
] as const;

/**
 * What decided the race, on the finished page only, between the result and
 * the next round. The Monza archive's block, for the same reason: a reader can
 * see the classification and the player consensus disagree, and this says why.
 * The last paragraph is the part no other site can write.
 */
function RaceReport() {
  return (
    <RaceWriteupSection id="race-report" heading="What decided the race">
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Norris led from pole while Antonelli twice went off track trying to pass
        him in the opening laps. Hamilton was out after seven laps, when Ferrari
        retired his car due to a brake problem.
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Stroll then stopped at Turn 20, also with brake trouble, and the Virtual
        Safety Car let Mercedes and Red Bull pit Antonelli, Russell and
        Verstappen. The VSC ended before Norris could stop, and a slow tyre
        change held him for seven seconds, so he rejoined fifth. Leclerc stayed
        out until lap 48 hoping for a Safety Car, and Antonelli led from there
        to beat Verstappen by 4.351 seconds, with Norris a further 0.738 seconds
        back.{' '}
        <ExternalSource href={OFFICIAL_RESULT_SOURCE}>
          Read the official result
        </ExternalSource>
        . His championship lead grew to 81 points.{' '}
        <ExternalSource href={RACE_REPORT_SOURCE}>
          Read the F1 race report
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        The classification above is final. The one penalty applied after the
        flag was five seconds for Gasly, for speeding in the pit lane, and he
        stayed 12th.{' '}
        <ExternalSource href={FINAL_CLASSIFICATION_SOURCE}>
          Read the final classification
        </ExternalSource>
        .
      </p>
    </RaceWriteupSection>
  );
}

/**
 * The corner numbers the rest of the page uses, drawn once.
 *
 * Three sections name turns by number (the F3 crash corners, La Monumental,
 * the tight run through the halls) and no reader has ever seen this lap, so
 * the map goes above the section that leans on it hardest rather than at the
 * foot of the page. La Monumental is the one corner here with a name anybody
 * has published; the other two legend entries describe a stretch of lap the
 * prose already talks about, rather than inventing names nobody will use on
 * Sunday.
 */
function TrackMap() {
  return (
    <RaceWriteupSection
      id="track-map"
      heading="What the lap looks like"
      extra={
        // Full width rather than beside a column of copy. The other write-up
        // runs a photograph next to its map; the only picture this page has is
        // Jarama, and it belongs with 1981.
        <div className="mt-7">
          <RaceWriteupTrackMap
            src="/media/madrid-track-map-1600.webp"
            srcSet="/media/madrid-track-map-800.webp 800w, /media/madrid-track-map-1600.webp 1600w"
            sizes="(min-width: 1024px) 60rem, 100vw"
            width={1600}
            height={893}
            circuitName="Madring"
            corners={CORNERS}
            controlCorner="bottom-right"
            alt="Madring lap map. Turns are numbered 1 to 22, with the three sectors, the start/finish line between Turn 22 and Turn 1, the two straight mode zones, the speed trap in sector 1, and the Overtake detection and activation points at the end of the lap."
          />
        </div>
      }
    >
      <p className="gpp-reading-copy mt-3 text-text-muted">
        The Madring has <Figure>22 corners</Figure>, and the Grand Prix is{' '}
        <Figure>57 laps</Figure>.{' '}
        <ExternalSource href={F1_EVENT_SOURCE}>
          Formula 1&rsquo;s circuit guide
        </ExternalSource>
        . Sector 1 is the long run from Turn 1 to Turn 5. Sector 2 carries the
        banking at Turn 12. Sector 3 is the tight section through the exhibition
        halls.
      </p>
    </RaceWriteupSection>
  );
}

/** Banking is expressed as both a percentage gradient and an angle. */
function LaMonumental() {
  return (
    <RaceWriteupSection
      id="la-monumental"
      heading="La Monumental: Madrid&rsquo;s banked Turn 12"
    >
      <p className="gpp-reading-copy mt-4 text-text-muted">
        La Monumental is a 550-metre right-hander with 24% banking, equivalent
        to an angle of about 13.5 degrees. The circuit&rsquo;s chief operations
        officer compares it with Zandvoort&rsquo;s banking, stretched over a
        longer corner.{' '}
        <ExternalSource href={CORNER_SOURCE}>
          The Race&rsquo;s guide to La Monumental
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        James Vowles said the Formula 3 test showed cars staying under load
        through the banking for roughly four and a half seconds. That puts
        sustained stress on the car as well as the tyres.{' '}
        <ExternalSource href={VOWLES_SOURCE}>
          Vowles on the banking
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Teams need enough ground clearance to keep the floor from scraping
        through the banking. Raising the ride height helps there, but can cost
        aerodynamic performance elsewhere on the lap. If the plank underneath
        the car wears beyond the permitted limit, the car can be disqualified.
      </p>
    </RaceWriteupSection>
  );
}

function TyreChoice() {
  return (
    <TyreCompoundSection
      heading="Tyres for Madrid"
      venue="Madrid"
      hardest="C2"
      aside={<WriteUpNewsPhoto {...PIRELLI_MEDIUM_WRITEUP_IMAGE} />}
    >
      <p className="gpp-reading-copy mt-7 text-text-muted">
        Before the race, Pirelli rated Madrid one of the five most demanding
        circuits of the season for the tyres, with cornering forces similar to
        Barcelona and Silverstone and the highest vertical load of the year at
        La Monumental.{' '}
        <ExternalSource href={TYRE_SOURCE}>
          Pirelli&rsquo;s Madrid preview
        </ExternalSource>
        . In the end there was next to no degradation or graining all weekend.{' '}
        <ExternalSource href={RACE_VERDICT_SOURCE}>
          Motor Sport&rsquo;s race verdict
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Pirelli described the new asphalt as smooth, with relatively little
        grip, after it was cleaned with high-pressure water jets to remove dust
        and oily residues.
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        The race start split the field three ways. The front row started on
        Mediums, Verstappen and Hamilton on Softs, and Leclerc, Russell, Piastri
        and Lawson on Hards.{' '}
        <ExternalSource href={RACE_REPORT_SOURCE}>
          Formula 1&rsquo;s race report
        </ExternalSource>
        .
      </p>
    </TyreCompoundSection>
  );
}

/** The previous round’s result, with a link to its full write-up. */
function MonzaRecap() {
  return (
    <RaceWriteupSection
      id="monza-recap"
      heading="Antonelli won Monza from 19th"
    >
      <p className="gpp-reading-copy mt-4 text-text-muted">
        Antonelli recovered from 19th on the grid to win at Monza after a power
        unit penalty. Leclerc&rsquo;s crash at Parabolica brought out a red flag
        on lap 2. Russell finished second ahead of Verstappen, Norris, Piastri
        and Hamilton. Gasly had taken pole for Alpine.{' '}
        <ExternalSource href={MONZA_RESULT_SOURCE}>
          The Monza race report
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        <Link
          to="/f1-2026-italian-grand-prix-predictions"
          className="font-semibold text-text underline decoration-border-strong underline-offset-4 hover:text-accent"
        >
          Monza results and predictions
        </Link>
      </p>
    </RaceWriteupSection>
  );
}

/** Madrid’s racing history, event news and home drivers. */
function SpanishDrivers({ drivers }: { drivers: readonly StandingsDriver[] }) {
  if (drivers.length === 0) {
    return null;
  }

  return (
    <RaceWriteupSection
      id="spanish-drivers"
      heading="Villeneuve won Madrid’s previous Grand Prix, in 1981"
      aside={
        <>
          <div className="border border-border bg-surface">
            {/* The positions are championship places, read live from the
                standings. Unlabelled, "P16" beside prose saying Sainz retired
                in this race read as his finishing position. */}
            <div className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-3">
              <h3 className="font-title flex items-center gap-2 font-medium text-text">
                <Flag code="ES" size="sm" />
                Spanish drivers
              </h3>
              <span className="text-xs text-text-muted">Championship</span>
            </div>
            <ul aria-label="Spanish drivers on the 2026 grid">
              {drivers.map((driver) => (
                <li
                  key={driver.driverId}
                  className="flex items-center gap-2 border-b border-border/60 px-4 py-3 last:border-b-0"
                >
                  <DriverBadge
                    code={driver.code}
                    team={driver.team}
                    displayName={driver.displayName}
                    number={driver.number}
                    nationality={driver.nationality}
                    size="sm"
                    prerenderTooltip={false}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-text">
                    {driver.displayName}
                  </span>
                  <span className="gpp-mono text-xs text-text-muted">
                    P{driver.position}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <WriteUpNewsPhoto {...JARAMA_WRITEUP_IMAGE} />
        </>
      }
    >
      <p className="gpp-reading-copy mt-4 text-text-muted">
        Gilles Villeneuve won at Jarama in June 1981 by holding off four faster
        cars. His Ferrari&rsquo;s straight-line speed helped him defend the lead
        despite its poor handling through the corners. He finished 0.22 seconds
        ahead of Jacques Laffite, with the top five separated by just 1.24
        seconds.{' '}
        <ExternalSource href={JARAMA_SOURCE}>
          Motor Sport&rsquo;s account of the 1981 race
        </ExternalSource>
        .
      </p>
      <h3 className="font-title mt-6 text-xl font-medium text-text">
        Williams brings back its 1981 colours
      </h3>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Williams revealed a special white, green and navy livery on Tuesday 8
        September. It is based on the FW07C driven by Alan Jones and Carlos
        Reutemann at Jarama in 1981, the year Williams won the
        constructors&rsquo; championship. Sainz unveiled the car at
        Madrid&rsquo;s Plaza del Callao.{' '}
        <ExternalSource href={WILLIAMS_LIVERY_SOURCE}>
          See the Williams livery
        </ExternalSource>
        .
      </p>
      <h3 className="font-title mt-6 text-xl font-medium text-text">
        A home race for Sainz and Alonso
      </h3>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Formula 1 did not return to Madrid for 45 years. Barcelona held the
        Spanish Grand Prix from 1991 until last season and now runs as the{' '}
        <Link
          to="/races/$raceSlug"
          params={{ raceSlug: 'spain-2026' }}
          className="font-semibold text-text underline decoration-border-strong underline-offset-4 hover:text-accent"
        >
          Barcelona-Catalunya Grand Prix
        </Link>
        , so Spain had two rounds in 2026.
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Organisers announced on 9 September that the debut had sold out, and
        expected a total attendance of nearly 350,000 across the three days,
        with more than 60% of the audience coming from Spain.{' '}
        <ExternalSource href={MADRID_ATTENDANCE_SOURCE}>
          Madring&rsquo;s attendance announcement
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Madrid-born Carlos Sainz has been the circuit&rsquo;s ambassador since
        April 2025 and joined the organisers for the start of construction. He
        and Fernando Alonso are the two Spanish drivers on the grid.{' '}
        <ExternalSource href={SAINZ_SOURCE}>
          Sainz&rsquo;s role at the Madring
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Sainz expected a difficult weekend for Williams. He said on the
        Wednesday that the team&rsquo;s next upgrade was due at Baku and that
        scoring points in Madrid would be a challenge.{' '}
        <ExternalSource href={WILLIAMS_UPGRADE_SOURCE}>
          Sainz on Williams&rsquo; prospects
        </ExternalSource>
        . Neither home driver scored. The stewards gave Sainz a five-second
        penalty for squeezing Alonso into the wall at Turn 5.{' '}
        <ExternalSource href={RACE_REPORT_SOURCE}>
          Formula 1&rsquo;s race report
        </ExternalSource>
        . Sainz retired on lap 46 and Alonso finished 17th.{' '}
        <ExternalSource href={FINAL_CLASSIFICATION_SOURCE}>
          The final classification
        </ExternalSource>
        .
      </p>
    </RaceWriteupSection>
  );
}
