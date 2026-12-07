import { api } from '@convex-generated/api';
import { createFileRoute, notFound } from '@tanstack/react-router';

import { ExternalSource } from '@/components/race-writeups/ExternalSource';
import { RaceFaqSection } from '@/components/race-writeups/RaceFaqSection';
import { TyreCompoundScale } from '@/components/race-writeups/TyreCompoundSection';
import { RaceWriteupFinish } from '@/components/race-writeups/RaceWriteupFinish';
import { RaceWriteupHero } from '@/components/race-writeups/RaceWriteupHero';
import { RaceWriteupOfficialResult } from '@/components/race-writeups/RaceWriteupOfficialResult';
import { RaceWriteupPage } from '@/components/race-writeups/RaceWriteupPage';
import { RaceWriteupPhotoSection } from '@/components/race-writeups/RaceWriteupPhotoLayout';
import {
  RACE_WRITEUP_CIRCUIT_ANCHOR,
  RaceWriteupFigure as Figure,
  RaceWriteupSection,
} from '@/components/race-writeups/RaceWriteupSection';
import { RaceWriteupTrackMap } from '@/components/race-writeups/RaceWriteupTrackMap';
import { RACE_WRITEUP_PICKS_ANCHOR } from '@/components/race-writeups/DeferredRaceWriteupPicks';
import { RaceWriteupNextRound } from '@/components/race-writeups/RaceWriteupNextRound';
import { SessionConsensusSections } from '@/components/SessionConsensus';
import { WriteUpNewsPhoto } from '@/components/WriteUpNewsPhoto';
import { lastReviewedAt } from '@/lib/lastReviewed';
import { bucketWeatherNow } from '@/lib/weatherNow';
import { setRaceDataCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { routeQuery } from '@/lib/routeQuery';
import {
  getRaceWriteupPhase,
  isRaceWriteupLive,
  raceWriteupHeroSummary,
} from '@/lib/raceWriteupPhase';
import { getRaceWriteupReviewedAt } from '@/lib/raceWriteups';
import { raceWriteupPageHead } from '@/lib/raceWriteupSeo';
import {
  MONZA_HEAT_WRITEUP_IMAGE,
  MONZA_TRACKSIDE_WRITEUP_IMAGE,
  PIRELLI_COMPOUND_WRITEUP_IMAGE,
} from '@/lib/italy2026WriteUpImages';

/** The date the hand-written prose on this page was last checked. */
const PROSE_REVIEWED = getRaceWriteupReviewedAt('italy-2026');

const PROSE_REVIEWED_AT = lastReviewedAt(PROSE_REVIEWED);

const PATH = '/f1-2026-italian-grand-prix-predictions';
const RACE_SLUG = 'italy-2026';

/**
 * The circuit section's heading, declared once because two places use it:
 * the section itself and the hero link that scrolls to it.
 */
const SIGNALS_HEADING = 'Autodromo Nazionale Monza';
const HADJAR_AUTOSPORT_SOURCE =
  'https://www.autosport.com/f1/news/red-bull-to-keep-dutch-gp-driver-line-up-for-monza/10851595/';
const TYRE_SOURCE =
  'https://press.pirelli.com/tyre-compounds-selected-for-zandvoort-monza-and-madrid/';
/** Pirelli's own Monza preview: the rebuilt kerbs, the Turn 5 run-off, the rears. */
const PIRELLI_MONZA_SOURCE =
  'https://press.pirelli.com/pirelli-headlines-italian-grand-prix-weekend-at-monza/';
const HEAT_HAZARD_SOURCE =
  'https://www.motorsport.com/f1/news/fia-declares-heat-hazard-for-f1s-italian-gp-in-monza/10851743/';
/** The three post-race sources, one per paragraph of the archive's report. */
const RACE_REPORT_SOURCE =
  'https://www.planetf1.com/news/italian-grand-prix-2026-race-report';
const RACE_FINISH_SOURCE =
  'https://www.formula1.com/en/latest/article/antonelli-beats-russell-to-italian-grand-prix-win-with-stunning-comeback-drive.15WtFEBT5JEe4drdeO88t2';
const FINAL_CLASSIFICATION_SOURCE =
  'https://www.gpfans.com/en/f1-news/1089963/f1-italian-grand-prix-2026-results-final-classification-late-penalties-applied/';
const POST_MONZA_STANDINGS_SOURCE =
  'https://www.motorsport.com/f1/news/standings-antonelli-unstoppable-at-the-top/10853059/';

const F1_EVENT_SOURCE = 'https://www.formula1.com/en/racing/2026/italy';

/*
 * Durable questions only.
 *
 * Two entries were removed for restating something already on the page: one
 * put the forecast component's own opening paragraph into question form, and
 * one repeated the Antonelli news item almost word for word.
 *
 * The line to hold is that anything which is *news* belongs in `raceNews`,
 * where it retires with the weekend. An FAQ is hard-coded, so a question about
 * this weekend's events is stale the moment the weekend ends, while the same
 * fact published as news simply stops being shown. What stays here are
 * questions whose answers outlive the race: when it runs, how scoring works,
 * and what a grid penalty does to a classification.
 */
const FAQS = [
  {
    question: 'Who won the 2026 Italian Grand Prix?',
    answer:
      'Kimi Antonelli, from 19th on the grid, ahead of George Russell and Max Verstappen. He is the first Italian to win at Monza since Ludovico Scarfiotti in 1966.',
  },
  {
    question: 'When was the 2026 Italian Grand Prix?',
    answer:
      'The Italian Grand Prix ran from 4 to 6 September 2026 at Monza, over 53 laps.',
  },
  {
    question:
      'If a driver qualifies P4 and a grid penalty drops him to P14, what does my qualifying pick score?',
    answer:
      'The P4. Qualifying picks use the official qualifying classification. The grid penalty is applied afterwards, so a driver classified P4 counts as P4 for your qualifying picks even when they start P14 on Sunday.',
  },
  {
    question: 'Are other players’ picks visible before the session?',
    answer:
      'No. Picks stay private until the relevant session locks, so nobody can copy another player’s Top 5 before making their own call.',
  },
  {
    question: 'How are Italian Grand Prix predictions scored?',
    answer:
      'An exact Top 5 position earns 5 points, one position away earns 3, and selecting a driver who finishes elsewhere in the actual Top 5 earns 1 point.',
  },
] as const;

export const Route = createFileRoute('/f1-2026-italian-grand-prix-predictions')(
  {
    component: ItalianGrandPrixPredictionsPage,
    loader: async ({ context }) => {
      await setRaceDataCacheHeaders();
      const weatherNow = Date.now();
      const [race, weather, news, top5, consensus, nextRace] =
        await Promise.all([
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
          // The archive half of the page, and the reason it joins this wave
          // rather than waiting to learn the race is finished: both queries are
          // keyed on the slug alone, both answer empty while the weekend is
          // still ahead, and a second wave would cost every preview reader a
          // round trip to be told nothing. What they must not be is a client
          // subscription — this is the content a crawler arrives for, so it has
          // to be in the SSR HTML.
          context.queryClient.ensureQueryData(
            routeQuery(api.results.getEnrichedTop5BySessionForRaceSlug, {
              raceSlug: RACE_SLUG,
            }),
          ),
          context.queryClient.ensureQueryData(
            routeQuery(api.consensus.getWeekendConsensusForRaceSlug, {
              raceSlug: RACE_SLUG,
            }),
          ),
          // Only read on a finished page, but fetched on every one, because it
          // is keyed on nothing and so costs this wave no round trip it was not
          // already making.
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
        top5,
        consensus,
        nextRace,
      };
    },
    head: ({ loaderData, match }) =>
      raceWriteupPageHead({
        title: '2026 Italian Grand Prix Predictions & Picks',
        eventName: '2026 Italian Grand Prix',
        path: PATH,
        raceSlug: RACE_SLUG,
        breadcrumbName: 'Italian Grand Prix predictions',
        race: loaderData?.race,
        news: loaderData?.news?.items,
        search: match.search,
        reviewedAt: PROSE_REVIEWED_AT,
        faqs: FAQS,
        imageAlt:
          'Grand Prix Picks race card for the 2026 Italian Grand Prix at Monza.',
        description: {
          live: '2026 Italian Grand Prix predictions at Monza. Pick a top 5 for qualifying and the race, with the form, tyre choice and driver news that decide a Monza result.',
          finished:
            '2026 Italian Grand Prix predictions scored against the official Monza classification. See who called the top 5 for qualifying and the race.',
          cancelled: 'The 2026 Italian Grand Prix was called off.',
        },
      }),
  },
);

function ItalianGrandPrixPredictionsPage() {
  const { race, weather, weatherNow, top5, consensus, nextRace } =
    Route.useLoaderData();
  const phase = getRaceWriteupPhase(race, weatherNow);
  const isLive = isRaceWriteupLive(phase);
  // Only point the hero at the picker once this round is the next on the
  // calendar, as the standard write-ups do: a pick button on a round whose
  // picks have not opened leads nowhere.
  const canPick = isLive && (!nextRace || nextRace.slug === RACE_SLUG);
  // Monza is a regular weekend, so the archive is qualifying and the race, in
  // the order they ran. Both queries answer empty until something is
  // published, which is what keeps this list empty on a preview page rather
  // than needing its own gate.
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
          flagCode="IT"
          eyebrow={`04–06 Sep · Monza · Round ${race.round}`}
          title="Italian Grand Prix 2026 predictions"
          summary={raceWriteupHeroSummary(
            phase,
            'The Italian Grand Prix',
            'Straight-line speed, braking into the chicanes, and long-run pace decide a Monza Top 5.',
            'The Italian Grand Prix is complete.',
          )}
          phase={phase}
          raceSlug={RACE_SLUG}
          venueName="Monza"
          signalsHeading={SIGNALS_HEADING}
          primaryActionTargetId={
            canPick ? RACE_WRITEUP_PICKS_ANCHOR : undefined
          }
          schedule={{
            race,
            timeZone: 'Europe/Rome',
            timeZoneLabel: 'Monza time',
            weather,
            now: weatherNow,
          }}
        />
      }
      storeLinkInFooter
      reviewedAt={PROSE_REVIEWED_AT}
      sources={
        <>
          Race facts and schedule:{' '}
          <ExternalSource href={F1_EVENT_SOURCE}>Formula 1</ExternalSource>.
          Driver line-up:{' '}
          <ExternalSource href={HADJAR_AUTOSPORT_SOURCE}>
            Autosport
          </ExternalSource>
          .
        </>
      }
    >
      {/* The result leads a finished page. A reader arriving after Sunday
            came for the classification, and everything below this point is
            either the geography that was always here or the reasoning that
            preceded a race that has now been run. */}
      {phase === 'finished' ? (
        <>
          <RaceWriteupOfficialResult
            sessions={archiveSessions}
            venueName="Monza"
          />
          <SessionConsensusSections sessions={consensusSessions} />
          <RaceReport />
        </>
      ) : null}
      <HeatHazard />
      <Circuit />
      <TrackMap />
      <TyreChoice />

      <RaceFaqSection faqs={FAQS} />

      {/* At the end, where a reader finished with this weekend looks for the
          next one, as on Madrid. */}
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
        venueName="Monza"
      />
    </RaceWriteupPage>
  );
}

/**
 * What decided the race, on the finished page only.
 *
 * The lifecycle doc asks a finished write-up for "a short account of the facts
 * that decided the result", and it was the one part of the archive still
 * missing: the page carried the classification and the player consensus, and
 * nothing joining them. A reader who arrives after Sunday can see that the two
 * tables disagree; this says why.
 *
 * It sits between them and the next round for that reason. The last paragraph
 * is the only one that could not be written by any other site, so it closes
 * the section: three named divergences between the order the field expected
 * and the order that happened.
 *
 * Styled as an archive block rather than one of the big prose sections above.
 * Those are the preview, at the preview's scale; this belongs with the result
 * and the consensus it sits between.
 *
 * One source per paragraph, the standard the rest of the page and `raceNews`
 * both hold to. The stewards paragraph exists because the Monday pass has to
 * be visible: a reader whose score moved wants to know whether the numbers
 * they see are final, and here they are.
 */
function RaceReport() {
  return (
    <RaceWriteupSection id="race-report" heading="What decided the race">
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Leclerc was out on lap 2. He put a left-rear wheel on a drain cover at
        Parabolica, spun through the gravel and hit the barrier hard enough to
        red-flag the race, and climbed out unaided.{' '}
        <ExternalSource href={RACE_REPORT_SOURCE}>
          Read the race report
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Antonelli started 19th, after the power unit change this page previewed
        on Thursday. He was sixth by lap 4 of the restarted race and led by lap
        18, and Mercedes let the two cars swap from there.
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        A virtual safety car on lap 28, for Stroll&rsquo;s hydraulic failure,
        settled it. Antonelli pitted for fresh mediums and Russell stayed out on
        used hards that faded over the closing stint. Antonelli ran wide through
        the gravel with five laps left, lost a second and a half, and passed
        Russell on lap 50 of 53 to win by 3.8s. He is the first Italian to win
        at Monza since Ludovico Scarfiotti in 1966.{' '}
        <ExternalSource href={RACE_FINISH_SOURCE}>
          Read the F1 race report
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        The classification above is final. Russell was investigated for a yellow
        flag while leading and Tsunoda for his position at the restart, and both
        were cleared. The one penalty applied after the flag was five seconds
        for Perez, for failing to follow the race director&rsquo;s instructions,
        which moved him from 18th to 19th.{' '}
        <ExternalSource href={FINAL_CLASSIFICATION_SOURCE}>
          Read the final classification
        </ExternalSource>
        .
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Antonelli leaves Monza on 267 points, 66 clear of Russell.{' '}
        <ExternalSource href={POST_MONZA_STANDINGS_SOURCE}>
          Read the championship standings
        </ExternalSource>
        .
      </p>
    </RaceWriteupSection>
  );
}

/**
 * The circuit's figures, written into the prose in bold rather than set as a
 * four-up strip above four signal rows. The chicanes are the track map's
 * subject, below.
 */
function Circuit() {
  return (
    <RaceWriteupSection
      id={RACE_WRITEUP_CIRCUIT_ANCHOR}
      heading={SIGNALS_HEADING}
    >
      <p className="gpp-reading-copy mt-4 text-text-muted">
        Monza is <Figure>5.793 km</Figure> long and the Grand Prix runs for{' '}
        <Figure>53 laps</Figure>. The cars are at full throttle for about{' '}
        <Figure>80%</Figure> of the lap and reach their top speed on the{' '}
        <Figure>1.1 km</Figure> start/finish straight. Norris&rsquo;s pole lap
        in 2024 averaged <Figure>263 km/h</Figure>.{' '}
        <ExternalSource href={F1_EVENT_SOURCE}>
          Formula 1&rsquo;s circuit guide
        </ExternalSource>
        .
      </p>
    </RaceWriteupSection>
  );
}

/**
 * The map earns its place by answering a question the prose above cannot: not
 * what to watch, but *where*. Everything it marks is geography that outlives
 * the weekend, so nothing in here needs bumping when the entry list changes.
 *
 * It is a raster rather than the drawn SVG it replaces, recoloured onto the
 * design tokens: the artwork arrived on a purple ground, and a picture is not
 * exempt from the palette just because it is a picture. The three sector lines
 * keep the F1 sector colours the SVG used, on the same grounds the SVG kept
 * them — those are data about the sport rather than palette choices.
 *
 * `CORNERS` is the bridge between the numbers on the map and the names used in
 * the prose on this page. Any corner named anywhere on the page appears here
 * with the number that identifies it on the artwork.
 */
const CORNERS = [
  ['1–2', 'Rettifilo'],
  ['3', 'Curva Grande'],
  ['4–5', 'Roggia'],
  ['6–7', 'Lesmo'],
  ['8–10', 'Ascari'],
  ['11', 'Parabolica'],
] as const;

function TrackMap() {
  return (
    <RaceWriteupSection
      id="track-map"
      heading="Where overtakes happen"
      extra={
        <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.9fr)] lg:items-start">
          <RaceWriteupTrackMap
            src="/media/monza-track-map-1600.webp"
            srcSet="/media/monza-track-map-800.webp 800w, /media/monza-track-map-1600.webp 1600w"
            sizes="(min-width: 1024px) 38rem, 100vw"
            width={1600}
            height={893}
            circuitName="Monza"
            corners={CORNERS}
            alt="Monza lap map. Turns are numbered 1 to 11 clockwise from the end of the main straight, with the three sectors, four straight-mode zones, the speed trap on the main straight, and the Overtake detection and activation points either side of Turn 11."
          />

          <div className="border-t border-border pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7">
            <p className="gpp-reading-copy text-text-muted">
              The fourth ends at Parabolica (Turn 11), which is quicker and
              lighter on the brakes than the three chicanes. Overtake detection
              sits just before it, so a driver who gets through there close
              behind keeps the tow onto the main straight and can use Overtake
              down it, into Rettifilo. That is where most passes happen.
            </p>
            {/* The one line the deleted "Before you lock your Top 5" section
                carried that nothing else on the page did: what the geography
                above means for the order of a pick. It belongs here, beside
                the corner it is about, rather than in a list of method steps
                that restated the tow, the long runs and the practice sessions
                the sections above had already covered. */}
            <p className="gpp-reading-copy mt-3 text-text-muted">
              Rettifilo compresses the field into one heavy stop on lap one, so
              a driver at the back of your Top 5 carries more opening-lap risk
              here than at most circuits.
            </p>
            {/* The drawn lap and the real thing, in one column. The map is the
                taller element by a long way, so this side ended a third of the
                way down it and left the rest of the column empty; a photograph
                of the kerbs the map draws as lines is the one picture that
                belongs next to it. Landscape, unlike every other photo on the
                page: a portrait here would stand taller than the map it is
                explaining. */}
            <WriteUpNewsPhoto {...MONZA_TRACKSIDE_WRITEUP_IMAGE} />
          </div>
        </div>
      }
    >
      <p className="gpp-reading-copy mt-3 text-text-muted">
        Monza has four straight-mode zones. Three end in heavy braking:
        Rettifilo (Turns 1–2), Roggia (Turns 4–5) and Ascari (Turns 8–10).
      </p>
      {/* Geography, so it belongs with the map rather than in the news feed:
          it is the braking point of all three chicanes and it holds for the
          season. The Turn 5 change is the half a reader can act on. Gravel
          ended a lap that ran wide there; asphalt hands the time back and
          leaves track limits to do the punishing. */}
      <p className="gpp-reading-copy mt-3 text-text-muted">
        The kerbs at Turns 1, 4 and 8 have been rebuilt for 2026, and the gravel
        on the exit of Roggia is now asphalt run-off.{' '}
        <ExternalSource href={PIRELLI_MONZA_SOURCE}>
          Read Pirelli&rsquo;s Monza preview
        </ExternalSource>
        .
      </p>
    </RaceWriteupSection>
  );
}

/**
 * The whole 2026 slick range, hardest first, not just the three nominated here.
 *
 * Five compounds is the entire scale: Pirelli dropped the C6 for 2026 on the
 * grounds that it sat too close to the C5, so C1 to C5 is all there is and the
 * page's claim that Monza gets the soft end of the range is something the strip
 * can now show rather than assert. `role` is the tyre's job *at this race* and
 * is therefore relative: C3 is the hard tyre at Monza while sitting in the
 * middle of the range, which is the distinction the scale exists to make.
 *
 * A null `role` means the compound is not nominated for this race. Its band is
 * null with it, because the white / yellow / red sidewall is painted on the
 * three tyres that turn up, not on a place in the range.
 *
 * The colours are Pirelli's sidewall bands, which makes them data about the
 * sport rather than palette decisions: the same standing as a team's livery in
 * `tokens.ts`, and read the same way, as a thin band and never as a fill. They
 * are local to this page because nothing else in the app names a compound yet;
 * the second surface that does should move them into the shared tokens beside
 * `teams`.
 */
function TyreChoice() {
  return (
    <RaceWriteupPhotoSection
      id="tyre-choice"
      heading="Monza gets the three softest tyres"
      mirrored
      photo={<WriteUpNewsPhoto {...PIRELLI_COMPOUND_WRITEUP_IMAGE} />}
    >
      <TyreCompoundScale venue="Monza" hardest="C3" />

      <p className="gpp-reading-copy mt-7 text-text-muted">
        Tyres wear most in fast corners. Monza has few of those, so the C5 can
        last longer here than it usually does.
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        A stop at Monza costs more time than at almost any other race, so teams
        aim to one-stop, and heat is the usual reason that fails. Before the
        race, Pirelli expected the rears to overheat under traction rather than
        wear out, which made a one-stop the most likely strategy.{' '}
        <ExternalSource href={PIRELLI_MONZA_SOURCE}>
          Read Pirelli&rsquo;s Monza preview
        </ExternalSource>
        . In the race, Leclerc&rsquo;s crash brought out a red flag on lap 2,
        and most drivers restarted on the hard.{' '}
        <ExternalSource href={RACE_FINISH_SOURCE}>
          Read the F1 race report
        </ExternalSource>
        .
      </p>
      {/* "Friday long runs will settle it" opened this paragraph and was
          the fourth time the page sent the reader to Friday: the hero, the
          signal table's long-run row and the heat section's FP2 read all
          say it, and the heat section says which session and why. What is
          left here is the part only this section can say, which is what
          each strategy does to a Top 5. */}
      <p className="gpp-reading-copy mt-3 text-text-muted">
        A one-stop puts the weight on qualifying and track position. A second
        stop favours the drivers who look after their tyres over the ones who
        are only quick over a single lap.{' '}
        <ExternalSource href={TYRE_SOURCE}>
          Read Pirelli&rsquo;s selection
        </ExternalSource>
        .
      </p>
    </RaceWriteupPhotoSection>
  );
}

/**
 * The heat hazard, as a write-up section rather than as `raceNews`.
 *
 * It is declared for the meeting, so it lands on all twenty-two cars at once
 * and `affectsSessions` would be answering for the whole grid. It carries no
 * team bar for the same reason: it belongs to nobody on the grid.
 *
 * What it deliberately does not do is repeat the forecast. The schedule card
 * in the hero above serves live numbers that move, and a hand-typed 36°C
 * beside a component saying 33°C is the page arguing with itself. The threshold
 * and the regulation are what the component cannot say, so they are what is
 * here.
 *
 * A heat hazard is half the explanation of the result, so a reader arriving
 * at the finished page to work out why a one-stop turned into two still needs
 * it.
 */
function HeatHazard() {
  return (
    <RaceWriteupPhotoSection
      id="heat-hazard"
      heading="The FIA declared a heat hazard"
      photo={<WriteUpNewsPhoto {...MONZA_HEAT_WRITEUP_IMAGE} />}
    >
      <p className="gpp-reading-copy mt-4 text-text-muted">
        The official forecast put the heat index above 31°C for the race, which
        is the threshold in Article B1.5.10. Austria in June was the
        season&rsquo;s first heat hazard.
      </p>
      <p className="gpp-reading-copy mt-3 text-text-muted">
        A heat hazard makes the driver cooling system mandatory and raises the
        minimum weight by 5kg to cover the kit and its battery. Wearing the vest
        is still the driver&rsquo;s choice, and anyone who leaves it off carries
        0.5kg of ballast instead.{' '}
        <ExternalSource href={HEAT_HAZARD_SOURCE}>
          Read the race director&rsquo;s notice
        </ExternalSource>
        .
      </p>
    </RaceWriteupPhotoSection>
  );
}
