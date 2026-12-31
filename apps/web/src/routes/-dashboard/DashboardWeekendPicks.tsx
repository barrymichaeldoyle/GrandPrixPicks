import { api } from '@convex-generated/api';
import type { Doc, Id } from '@convex-generated/dataModel';
import type { FunctionReturnType } from 'convex/server';
import { useQuery } from '@/integrations/convex/query';
import {
  defaultAppliedForSession,
  withoutDefaultSessions,
} from '@grandprixpicks/shared/ownPicks';
import { formatLockCountdown } from '@grandprixpicks/shared/picks';
import {
  BarChart3,
  ChevronLeft,
  Flag,
  Lock,
  Pencil,
  Trophy,
} from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { Suspense, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/Button/Button';
import { H2HDuelFormGuide } from '@/components/H2HDuelFormGuide';
import { H2HPickerSkeleton } from '@/components/H2HPickerSkeleton';
import type { H2HMatchup } from '@/components/H2HMatchupGrid';
import { NoticeCard } from '@/components/NoticeCard';
import { PicksDone } from '@/components/PicksDone';
import { PicksFocusOverlay } from '@/components/PicksFocusOverlay';
import { picksOverlayHeading } from '@/lib/picksOverlayHeading';
import { PicksFormActionRow } from '@/components/PicksSaveStatus';
import { PracticeResultsModal } from '@/components/PracticeResultsModal';
import { PredictionForm } from '@/components/PredictionForm/PredictionForm';
import { RaceFlag } from '@/components/RaceFlag';
import { TopFivePicksBar } from '@/components/TopFivePicksBar';
import { TopFivePodium } from '@/components/TopFivePodium';
import { UsernamePrompt } from '@/components/UsernamePrompt';
import { WeatherSessionLine } from '@/components/weather/WeatherSessionLine';
import { WeekendCardSkeleton } from '@/components/WeekendCardSkeleton';
import { deferUntilAfterLoad } from '@/lib/deferUntilAfterLoad';
import { usePicksFunnel } from '@/hooks/usePicksFunnel';
import {
  initialPicksFunnelState,
  type PicksFunnelStep,
} from '@/lib/picksFunnel';
import { topFivePositions } from '@/lib/topFivePositions';
import { getCountryCodeForRace } from '@/lib/raceCountries';
import type { SessionType } from '@/lib/sessions';
import type { RaceWeather } from '@/lib/weatherPresentation';
import { SESSION_LABELS, SESSION_LABELS_SHORT } from '@/lib/sessions';
import {
  curtainGateName,
  useAuthCurtainGate,
} from '@/integrations/clerk/auth-curtain';
import { useNow } from '@/lib/testing/now';

import { DashboardPicksSummary, SharedTopFive } from './DashboardPicksSummary';
import {
  getDashboardWeekendAction,
  getSessionClockState,
  liveOrSsr,
  nextSessionTabIndex,
  weekendPicksReady,
  type DashboardSessionState,
} from './dashboardState';
import {
  LazyH2HPredictionForm,
  loadH2HPredictionForm,
} from '@/components/LazyH2HPredictionForm';

type CurrentWeekend = NonNullable<
  FunctionReturnType<typeof api.races.getCurrentWeekend>
>;

type MyWeekendPredictions = FunctionReturnType<
  typeof api.predictions.myWeekendPredictions
>;
type MyH2HPredictions = FunctionReturnType<
  typeof api.h2h.myH2HPredictionsForRace
>;

/**
 * The strip announced itself as a tab strip but controlled nothing: no
 * `aria-controls`, and no element carrying `role="tabpanel"`. A screen reader
 * got "tab 1 of 2" and no way to reach what the tab had switched.
 *
 * There is one panel, not one per tab — the summary below is re-keyed on the
 * active session rather than four panels being toggled — so every tab points at
 * the same id, and the panel names itself after whichever tab is selected.
 * That is the documented shape for a single-panel tab strip and it keeps the
 * ids stable across a session change.
 */
const SESSION_TABPANEL_ID = 'dashboard-session-panel';

function sessionTabId(sessionType: SessionType) {
  return `dashboard-session-tab-${sessionType}`;
}

export function DashboardWeekendPicks({
  weekend,
  weather,
  initialDrivers,
  initialMatchups,
  initialPredictions,
  initialH2H,
}: {
  weekend: CurrentWeekend | null | undefined;
  weather: RaceWeather | null | undefined;
  initialDrivers: Doc<'drivers'>[];
  initialMatchups?: H2HMatchup[];
  /** The viewer's saved picks as read during SSR, so a server render shows the
   *  card filled in rather than an empty one. See `./ssr`. */
  initialPredictions?: MyWeekendPredictions;
  initialH2H?: MyH2HPredictions;
}) {
  // `undefined` (no answer yet) and the pre-auth payload both land here:
  // everything below reads the weekend's per-session capabilities, and
  // rendering the pre-auth one would open the card on the wrong session and
  // show it as locked. Hold the skeleton the extra beat instead.
  if (!weekendPicksReady(weekend)) {
    return <WeekendCardSkeleton />;
  }

  if (weekend === null) {
    return (
      <NoticeCard
        level="section"
        icon={Flag}
        title="No prediction window is open"
        action={
          <Button asChild size="sm" variant="secondary">
            <Link to="/races">View race calendar</Link>
          </Button>
        }
      />
    );
  }

  return (
    <DashboardWeekendPicksReady
      weekend={weekend}
      weather={weather}
      initialDrivers={initialDrivers}
      initialMatchups={initialMatchups}
      initialPredictions={initialPredictions}
      initialH2H={initialH2H}
    />
  );
}

export function DashboardWeekendPicksReady({
  weekend,
  weather,
  initialDrivers,
  initialMatchups,
  initialPredictions,
  initialH2H,
  onModalClose,
}: {
  weekend: CurrentWeekend;
  weather: RaceWeather | null | undefined;
  initialDrivers: Doc<'drivers'>[];
  initialMatchups?: H2HMatchup[];
  initialPredictions?: MyWeekendPredictions;
  initialH2H?: MyH2HPredictions;
  /** Render only the picker, initially open, for entry points outside Home. */
  onModalClose?: () => void;
}) {
  const now = useNow(1_000, weekend.serverNow);
  const action = getDashboardWeekendAction(weekend.sessions);
  // Same `!== undefined` rule as `DashboardPage`: null is "no picks saved",
  // undefined is "not answered yet", and only the second falls back to the
  // value SSR read. Every step below derives from these, so without the
  // fallback a server render has a weekend but no picks and opens the card on
  // step 1 — telling a player who has already picked to pick again.
  const myPredictions = liveOrSsr(
    useQuery(api.predictions.myWeekendPredictions, {
      raceId: weekend.race._id,
    }),
    initialPredictions,
  );
  const myH2H = liveOrSsr(
    useQuery(api.h2h.myH2HPredictionsForRace, { raceId: weekend.race._id }),
    initialH2H,
  );
  // Everyone, not just the racing subset: this array feeds the saved-picks
  // summaries as well as the picker, and a summary has to be able to name a
  // driver who has since lost their seat. `PredictionForm` filters it down to
  // the pool it offers.
  const liveDrivers = useQuery(api.drivers.listDrivers, {
    round: weekend.race.round,
    season: weekend.race.season,
    includeNotRacing: true,
  });
  const drivers = liveDrivers ?? initialDrivers;

  /**
   * Holds the sign-in curtain until this card knows which card it is.
   *
   * `DashboardPage`'s gate stops at the weekend, which is only enough to render
   * the *skeleton*: that reserves a full 22-driver grid, because on a first
   * entry the picker is what fills it. A player who has already picked gets the
   * short saved-picks summary instead, and the step that decides between them
   * is derived from these three reads. Lifting the curtain before they land put
   * the tall card on screen for a beat and then collapsed it under the thumb of
   * someone who had just arrived.
   *
   * On a normal signed-in load the SSR seeds answer all three on the first
   * render, so this is only ever held on a handoff, where SSR had no viewer to
   * read as. See `./ssr`.
   */
  const curtainWaiting = {
    predictions: myPredictions === undefined,
    h2h: myH2H === undefined,
    drivers: liveDrivers === undefined,
  };
  useAuthCurtainGate(
    Boolean(onModalClose) || !Object.values(curtainWaiting).some(Boolean),
    curtainGateName('weekendPicks', curtainWaiting),
  );

  /*
   * Sessions whose picks a lock wrote from the player's default picks
   * (`docs/season-picks.md`). The Top 5 half comes with the picks; the duel
   * half is its own read, asked only once a session has locked, because no
   * default is ever written into an open one.
   */
  const defaultTop5Sessions = myPredictions?.defaultSessions ?? [];
  const defaultApplied = useQuery(
    api.defaultPicks.getMyDefaultAppliedForRace,
    weekend.sessions.some((session) => session.isLocked)
      ? { raceId: weekend.race._id }
      : 'skip',
  );
  // A default is not a pick the player made, so it never seeds their picker.
  const existingTop5 = firstWeekendTop5(
    withoutDefaultSessions(myPredictions?.predictions, defaultTop5Sessions),
  );
  const existingH2H = firstWeekendH2H(myH2H, action?.sessionType);

  const [funnel, { dispatch, setTopFiveComplete, setTopFivePicks }] =
    usePicksFunnel(() => {
      const initialStep = resolveInitialStep(action?.kind);
      return initialPicksFunnelState({
        step: initialStep,
        topFiveComplete:
          Boolean(existingTop5?.length === 5) ||
          action?.kind === 'finish_h2h' ||
          action?.kind === 'review',
        topFivePicks: existingTop5 ?? [],
        h2hVisited: initialStep === 'h2h' || initialStep === 'summary',
      });
    });
  const { step, topFiveComplete, topFivePicks, h2hVisited, pickerGeneration } =
    funnel;
  const [pickerOpen, setPickerOpen] = useState(Boolean(onModalClose));
  const [showResults, setShowResults] = useState(false);
  /**
   * Which session's saved card is on screen. Null follows the weekend's own
   * answer (the next session that still wants something from you); once the
   * player picks a tab, that choice sticks.
   */
  const [selectedSession, setSelectedSession] = useState<SessionType | null>(
    null,
  );
  /**
   * Read by the capability sync effect, which deliberately does not depend on
   * the open state — a ref keeps the value fresh there without re-running the
   * sync every time the overlay is toggled.
   */
  const pickerOpenRef = useRef(false);
  pickerOpenRef.current = pickerOpen;

  const actionKind = action?.kind;
  const existingTop5Key = existingTop5?.join(',') ?? '';

  // Advance with backend capabilities (e.g. after auto-save). Never pull the
  // player back from a summary they just reached — Edit owns that direction.
  // Back to Top 5 sticks even when the backend already says "finish H2H", and
  // while the picker is open the player drives the steps: the Top 5 saves the
  // instant it is complete, so advancing on that save would snatch the
  // finished card away and make the Continue button they were reaching for
  // vanish under their thumb. Both rules live in `picksFunnelReducer`.
  //
  // `action` / `existingTop5` are new references most renders, so this syncs
  // on the capability kind and the pick signature, and rebuilds both from them.
  useEffect(() => {
    dispatch({
      type: 'capabilitiesChanged',
      next: resolveInitialStep(actionKind),
      pickerOpen: pickerOpenRef.current,
      savedTopFive: existingTop5Key
        ? (existingTop5Key.split(',') as Id<'drivers'>[])
        : null,
    });
  }, [dispatch, actionKind, existingTop5Key]);

  // The last duel saves itself, and that save (or the form's `onSuccess`,
  // whichever lands first) ends the entry on "You're in!" rather than closing
  // the overlay under the player.
  const [duelsSaved, setDuelsSaved] = useState(false);
  const entrySaved =
    duelsSaved ||
    weekend.sessions.some((session) => session.hasTop5 && session.hasH2H);
  const showDone =
    pickerOpen && (duelsSaved || (step === 'summary' && entrySaved));

  // The other way to reach the summary with the picker open is every session
  // locking first. Nothing was finished, so it just closes.
  useEffect(() => {
    if (step === 'summary' && pickerOpen && !entrySaved) {
      setPickerOpen(false);
      onModalClose?.();
    }
  }, [step, pickerOpen, entrySaved, onModalClose]);

  useEffect(() => {
    return deferUntilAfterLoad(() => void loadH2HPredictionForm());
  }, []);

  const liveMatchups = useQuery(
    api.h2h.getMatchupsForSeason,
    h2hVisited || step === 'h2h' || step === 'summary'
      ? { round: weekend.race.round, season: weekend.race.season }
      : 'skip',
  );
  const matchups = liveMatchups ?? initialMatchups;

  const countryCode = getCountryCodeForRace(weekend.race);
  const openSessions = weekend.sessions.filter(
    (session) => session.canCreate || session.canEdit,
  );

  const showInteractive = step === 'top5' || step === 'h2h';

  // The card on screen. During first entry there is no choice to make (picks
  // cascade), so the header only offers session tabs once there is a saved card
  // to switch between.
  const defaultSession =
    weekend.sessions.find((s) => s.sessionType === action?.sessionType) ??
    openSessions[0] ??
    weekend.sessions.at(-1) ??
    null;
  const activeSession =
    (selectedSession
      ? weekend.sessions.find((s) => s.sessionType === selectedSession)
      : null) ?? defaultSession;
  const defaultSessionType = defaultSession?.sessionType;

  const tabStripRef = useRef<HTMLDivElement>(null);

  /**
   * Home/End/arrows across the strip, per the APG tabs pattern. Focus is moved
   * by hand because the roving tabindex has already left every unselected chip
   * at -1: selecting alone would update `aria-selected` and leave the browser's
   * focus on a chip that is no longer the tab stop.
   *
   * The DOM is the source of order rather than `weekend.sessions`, so a chip
   * that stops rendering cannot desynchronise the index from what is on screen.
   */
  function handleTabKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const tabs = [
      ...(tabStripRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="tab"]',
      ) ?? []),
    ];
    const next = nextSessionTabIndex(
      event.key,
      tabs.findIndex((tab) => tab === document.activeElement),
      tabs.length,
    );
    if (next === null) {
      return;
    }
    event.preventDefault();
    tabs[next].focus();
    // Focus follows selection: the panel below is one summary re-keyed on the
    // session, so selecting as you arrow costs nothing and saves a keystroke.
    tabs[next].click();
  }

  // On a phone the strip scrolls, and it opened scrolled to the left: on a
  // sprint weekend the selected Race tab sat clipped to "R" beside the clock.
  // Only the strip moves, never the page, so this is not `scrollIntoView`.
  const activeSessionType = activeSession?.sessionType;
  useEffect(() => {
    const strip = tabStripRef.current;
    const chip = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!strip || !chip) {
      return;
    }
    const stripRect = strip.getBoundingClientRect();
    const chipRect = chip.getBoundingClientRect();
    if (chipRect.right > stripRect.right) {
      strip.scrollLeft += chipRect.right - stripRect.right;
    } else if (chipRect.left < stripRect.left) {
      strip.scrollLeft -= stripRect.left - chipRect.left;
    }
  }, [activeSessionType]);

  // Countdown, tabs and card all describe the same session: switching a tab
  // moves the clock with it rather than leaving the header talking about a
  // session the card below is no longer showing.
  const clockSession = showInteractive ? defaultSession : activeSession;

  const topFiveSlots = topFivePositions(topFivePicks);

  /**
   * Latch the tab the first time a saved card is on screen.
   *
   * `action` is derived from live capability flags, so leaving the tab bound to
   * it means anything that moves the weekend's "next thing to do" swaps the card
   * out from under whoever is reading it: a session locking, or (as happened in
   * review) the round trip of a write landing on all four sessions at once. The
   * default still decides which session opens; after that the choice is the
   * player's, whether they made it or we did.
   */
  useEffect(() => {
    if (showInteractive || selectedSession !== null || !defaultSessionType) {
      return;
    }
    setSelectedSession(defaultSessionType);
  }, [showInteractive, selectedSession, defaultSessionType]);

  function continueToH2H() {
    dispatch({ type: 'continueToH2H' });
  }

  function goBackToTop5() {
    dispatch({ type: 'backToTop5' });
  }

  function openPicker() {
    setPickerOpen(true);
    if (step === 'h2h') {
      dispatch({ type: 'h2hVisited' });
    }
  }

  /**
   * Closing is always safe: both forms save themselves the moment their set is
   * complete, so there is never an unsaved card to lose here. Remounting the
   * pickers on the next open is what keeps a half-finished attempt from being
   * restored into a card that has since been saved from another device.
   */
  function closePicker() {
    setPickerOpen(false);
    setDuelsSaved(false);
    dispatch({ type: 'remountPickers' });
    onModalClose?.();
  }

  const picker = (
    <PicksFocusOverlay
      open={pickerOpen}
      onClose={closePicker}
      {...(showDone
        ? { title: weekend.race.name }
        : picksOverlayHeading(step === 'h2h' ? 'h2h' : 'top5'))}
    >
      <div className="pb-4 sm:pb-0">
        {showDone ? (
          <PicksDone
            picks={topFivePicks}
            drivers={drivers}
            onDone={closePicker}
            share={
              defaultSession ? (
                <SharedTopFive
                  raceSlug={weekend.race.slug}
                  raceName={weekend.race.name}
                  session={defaultSession}
                  picks={topFivePicks}
                  drivers={drivers}
                />
              ) : null
            }
          />
        ) : null}
        {!showDone && step === 'h2h' && topFiveComplete ? (
          <button
            type="button"
            className="night-link mb-3 inline-flex min-h-9 items-center gap-0.5 text-sm"
            onClick={goBackToTop5}
          >
            <ChevronLeft className="size-3.5" aria-hidden />
            Back to your Top 5
          </button>
        ) : null}

        {step === 'top5' ? (
          <PredictionForm
            key={`picker-${pickerGeneration}`}
            raceId={weekend.race._id}
            initialDrivers={drivers}
            hidePicksHeading
            inlineSaveStatus
            // Server truth only. Seeding this from the live `topFivePicks`
            // tells the form its current picks are already saved, so `dirty`
            // goes false on the fifth tap and the auto-save never fires —
            // the picks then exist nowhere but this component's state.
            existingPicks={existingTop5 ?? undefined}
            enableNavigationBlocker={false}
            mobileActionFirst
            onCompletionStateChange={setTopFiveComplete}
            onPicksChange={setTopFivePicks}
            renderActionArea={({ complete, saveState, saveNow }) => (
              <PicksFormActionRow
                complete={complete}
                saveState={saveState}
                primaryLabel="Continue to team-mate picks"
                showSaveStatus={false}
                onPrimary={async () => {
                  // Step 2 unmounts this form, which cancels any debounced
                  // edit save with it. The first save is immediate and has
                  // already landed by now; a reorder made just before
                  // tapping Continue has not.
                  await saveNow();
                  continueToH2H();
                }}
              />
            )}
          />
        ) : null}

        {!showDone && step === 'h2h' && h2hVisited ? (
          matchups === undefined ? (
            <H2HPickerSkeleton variant="overlay" />
          ) : (
            <Suspense fallback={<H2HPickerSkeleton variant="overlay" />}>
              <LazyH2HPredictionForm
                key={`h2h-${pickerGeneration}`}
                raceId={weekend.race._id}
                matchups={matchups}
                existingPicks={existingH2H ?? undefined}
                entryMethod="top5_handoff"
                topFivePositions={topFiveSlots}
                onSuccess={() => setDuelsSaved(true)}
                onExitPrevious={goBackToTop5}
                renderInsight={(matchup) => (
                  <H2HDuelFormGuide
                    matchup={matchup}
                    raceId={weekend.race._id}
                  />
                )}
                renderCardIntro={() => (
                  <TopFiveStrip
                    topFivePicks={topFivePicks}
                    drivers={drivers}
                    // Editing the Top 5 from step 2 rewinds this overlay
                    // rather than stacking a second one on top of it.
                    onEditTopFive={goBackToTop5}
                  />
                )}
              />
            </Suspense>
          )
        ) : null}
      </div>
    </PicksFocusOverlay>
  );

  if (onModalClose) {
    return picker;
  }

  return (
    // No card: the race is the page, so its name, clock and picks sit straight
    // on the night.
    <section
      id="dashboard-weekend-picks"
      className="scroll-mt-28 pb-8 text-center md:pb-4"
      aria-labelledby="dashboard-weekend-title"
      data-testid="dashboard-weekend-hero"
    >
      {/* `h1`: this weekend's race is the subject of the page. */}
      <h1 id="dashboard-weekend-title" className="night-title">
        {weekend.race.name}
      </h1>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        {countryCode ? <RaceFlag countryCode={countryCode} size="lg" /> : null}
        {/* Countdown, tabs and picks all describe the same session. */}
        <SessionClockLine session={clockSession} now={now} />
        <WeatherSessionLine
          race={weekend.race}
          weather={weather}
          sessionKey={clockSession?.sessionType}
        />
        <WeekendResultsButton
          raceId={weekend.race._id}
          onClick={() => setShowResults(true)}
        />
      </div>

      {/* One row, two jobs. While the picks are still being made it is status
          only, because one entry covers every session. Once there is a saved
          card it is the tab strip for it. It never wraps: a long set of
          sessions scrolls. Arrow keys move along it (`handleTabKeyDown`). */}
      <div className="mt-5 flex justify-center">
        <div
          ref={tabStripRef}
          className="flex max-w-full [scrollbar-width:none] gap-1 overflow-x-auto p-1 [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          role={showInteractive ? undefined : 'tablist'}
          aria-label={showInteractive ? undefined : 'Weekend sessions'}
          onKeyDown={showInteractive ? undefined : handleTabKeyDown}
        >
          {weekend.sessions.map((session) => (
            <SessionChip
              key={session.sessionType}
              session={session}
              selected={
                !showInteractive &&
                session.sessionType === activeSession?.sessionType
              }
              onSelect={
                showInteractive
                  ? undefined
                  : () => setSelectedSession(session.sessionType)
              }
            />
          ))}
        </div>
      </div>

      {/* Only a panel while the strip above is actually a tab strip. */}
      <div
        className="mt-5"
        id={showInteractive ? undefined : SESSION_TABPANEL_ID}
        role={showInteractive ? undefined : 'tabpanel'}
        aria-labelledby={
          showInteractive || !activeSession
            ? undefined
            : sessionTabId(activeSession.sessionType)
        }
      >
        {showInteractive ? (
          <PicksInvitation
            step={step}
            topFivePicks={topFivePicks}
            drivers={drivers}
            onOpen={openPicker}
          />
        ) : activeSession ? (
          <DashboardPicksSummary
            key={activeSession.sessionType}
            raceId={weekend.race._id}
            raceSlug={weekend.race.slug}
            raceName={weekend.race.name}
            session={activeSession}
            picks={{
              top5:
                myPredictions?.predictions?.[activeSession.sessionType] ??
                (topFivePicks.length === 5 ? topFivePicks : null),
              h2h: myH2H?.[activeSession.sessionType] ?? null,
            }}
            drivers={drivers}
            matchups={matchups}
            defaultApplied={defaultAppliedForSession(
              activeSession.sessionType,
              defaultTop5Sessions,
              defaultApplied?.h2h,
            )}
          />
        ) : null}
      </div>

      {picker}
      <PracticeResultsModal
        open={showResults}
        onClose={() => setShowResults(false)}
        raceId={weekend.race._id}
        raceSlug={weekend.race.slug}
        raceName={weekend.race.name}
        // Always the widest set the weekend has: this button is the "what has
        // happened so far" summary, not scoped to whichever session the card
        // above is picking or showing. `race` is what unlocks every published
        // competitive session (quali, and sprint quali/sprint on a sprint
        // weekend) in `getVisibleCompetitiveSessions`.
        predictionSession="race"
        hasSprint={Boolean(weekend.race.hasSprint)}
      />
    </section>
  );
}

function resolveInitialStep(
  actionKind:
    | NonNullable<ReturnType<typeof getDashboardWeekendAction>>['kind']
    | undefined,
): PicksFunnelStep {
  if (!actionKind) {
    return 'summary';
  }
  if (actionKind === 'make_top5') {
    return 'top5';
  }
  if (actionKind === 'finish_h2h') {
    return 'h2h';
  }
  return 'summary';
}

/** The first full Top 5 among the player's own picks. */
function firstWeekendTop5(
  predictions: Partial<Record<SessionType, Id<'drivers'>[] | null>>,
): Id<'drivers'>[] | null {
  for (const picks of Object.values(predictions)) {
    if (picks && picks.length === 5) {
      return picks;
    }
  }
  return null;
}

function firstWeekendH2H(
  bySession:
    | Record<string, Record<string, Id<'drivers'>> | null>
    | null
    | undefined,
  preferredSession?: string,
): Record<string, Id<'drivers'>> | null {
  if (!bySession) {
    return null;
  }
  if (preferredSession && bySession[preferredSession]) {
    return bySession[preferredSession];
  }
  for (const picks of Object.values(bySession)) {
    if (picks && Object.keys(picks).length > 0) {
      return picks;
    }
  }
  return null;
}

/**
 * When the selected session locks. The tabs name the session, so this only
 * says when, and it always says something: a line that vanished under a locked
 * session would shift the page mid-comparison.
 */
function SessionClockLine({
  session,
  now,
}: {
  session: DashboardSessionState | null;
  now: number;
}) {
  const clock = getSessionClockState(session, now);

  return (
    <p
      className="night-chip min-h-10 px-3 text-lg whitespace-nowrap tabular-nums"
      suppressHydrationWarning
    >
      {session ? (
        clock?.kind === 'countdown' ? (
          <>Locks in {formatLockCountdown(clock.msRemaining)}</>
        ) : clock?.kind === 'locking' ? (
          <>Locking now</>
        ) : clock?.kind === 'results' ? (
          <>Results in</>
        ) : (
          <>Locked</>
        )
      ) : null}
    </p>
  );
}

/**
 * Opens the same session-results modal the race page's picker offers, but
 * from the dashboard hero, where there is no picker to hang it off — this is
 * the only way in from here. Hidden rather than disabled before anything is
 * published: an FP1-less Friday morning has nothing to show yet, and a dead
 * button in the header is worse than no button.
 */
function WeekendResultsButton({
  raceId,
  onClick,
}: {
  raceId: Id<'races'>;
  onClick: () => void;
}) {
  const results = useQuery(api.practiceResults.getPracticeResultsForRace, {
    raceId,
  });
  if (!results || results.length === 0) {
    return null;
  }
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      leftIcon={BarChart3}
      onClick={onClick}
    >
      Results
    </Button>
  );
}

/** One session: its state as an icon, and the tab for its picks once saved. */
function SessionChip({
  session,
  selected = false,
  onSelect,
}: {
  session: DashboardSessionState;
  selected?: boolean;
  /** Omit to render status only (no session choice during first entry). */
  onSelect?: () => void;
}) {
  const isOpen = session.canCreate || session.canEdit;
  const status = session.hasResult ? 'Results' : isOpen ? 'Open' : 'Locked';
  const Icon = session.hasResult ? Trophy : isOpen ? null : Lock;
  const label = (
    <>
      {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      <span className="sm:hidden">
        {SESSION_LABELS_SHORT[session.sessionType]}
      </span>
      <span className="hidden sm:inline">
        {SESSION_LABELS[session.sessionType]}
      </span>
      <span className="sr-only">· {status}</span>
    </>
  );

  if (!onSelect) {
    return <span className="night-tog-option">{label}</span>;
  }

  return (
    <button
      type="button"
      role="tab"
      id={sessionTabId(session.sessionType)}
      aria-selected={selected}
      aria-controls={SESSION_TABPANEL_ID}
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      data-active={selected}
      data-testid={`session-tab-${session.sessionType}`}
      className="night-tog-option shrink-0"
    >
      {label}
    </button>
  );
}

/**
 * While there is still picking to do: what is already down, and one button
 * into the full-screen picker.
 */
function PicksInvitation({
  step,
  topFivePicks,
  drivers,
  onOpen,
}: {
  step: PicksFunnelStep;
  topFivePicks: Id<'drivers'>[];
  drivers: Doc<'drivers'>[];
  onOpen: () => void;
}) {
  const onH2H = step === 'h2h';
  const hasTopFive = topFivePicks.length === 5;

  return (
    <div data-testid="dashboard-picks-invitation">
      {hasTopFive ? (
        <TopFivePodium
          picks={topFivePicks}
          drivers={drivers}
          className="mb-6"
        />
      ) : null}
      <Button
        variant="primary"
        size="lg"
        className="w-full max-w-md px-3! max-sm:text-xl!"
        onClick={onOpen}
        data-testid="open-picks-picker"
      >
        {onH2H
          ? 'Make your team-mate picks'
          : hasTopFive
            ? 'Edit your Top 5'
            : 'Make your picks'}
      </Button>
      {/* A saved Top 5 is the first point the picks are safe, which is when
          a new player is asked for the name the boards will show. */}
      {hasTopFive ? (
        <div className="text-left">
          <UsernamePrompt surface="dashboard_invitation" />
        </div>
      ) : null}
    </div>
  );
}

function TopFiveStrip({
  topFivePicks,
  drivers,
  onEditTopFive,
}: {
  topFivePicks: Id<'drivers'>[];
  drivers: Doc<'drivers'>[];
  onEditTopFive?: () => void;
}) {
  if (topFivePicks.length === 0) {
    return null;
  }

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-lg font-black text-text">Your Top 5</p>
        {onEditTopFive ? (
          <Button
            variant="secondary"
            size="sm"
            leftIcon={Pencil}
            onClick={onEditTopFive}
          >
            Edit
          </Button>
        ) : null}
      </div>
      <TopFivePicksBar picks={topFivePicks} drivers={drivers} />
    </div>
  );
}
