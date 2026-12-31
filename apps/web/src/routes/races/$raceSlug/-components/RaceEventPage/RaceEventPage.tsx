import { api } from '@convex-generated/api';
import type { Doc, Id } from '@convex-generated/dataModel';
import { useQuery } from '@/integrations/convex/query';
import { Pencil, Trophy } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { useState } from 'react';

import { Button } from '@/components/Button/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import {
  FollowXPrompt,
  hasCompletedFollowPrompt,
} from '@/components/FollowXPrompt';
import { PicksFocusOverlay } from '@/components/PicksFocusOverlay';
import { PredictionForm } from '@/components/PredictionForm/PredictionForm';
import {
  PracticeResultsButton,
  PracticeResultsModal,
} from '@/components/PracticeResultsModal';
import { ShareOnXButton } from '@/components/ShareOnXButton';
import { SharePicksButton } from '@/components/SharePicksButton';
import { StartPicksCta } from '@/components/StartPicksCta';
import { RaceScoreCard } from '@/components/RaceScoreCard/RaceScoreCard';
import type { SessionConsensusData } from '@/components/SessionConsensus';
import { SessionConsensusSections } from '@/components/SessionConsensus';
import type { WeekendCardData } from '@/components/RaceScoreCard/types';
import type { ShareCard } from '@/lib/og/shareCard';
import type { SessionType } from '@/lib/sessions';
import { SESSION_LABELS } from '@/lib/sessions';
import { buildRaceReport } from '@/lib/raceReport';
import {
  buildPicksMessageText,
  buildPicksSharePageUrl,
  buildPicksShareText,
  buildScoreShareText,
} from '@/lib/share';
import { siteConfig } from '@/lib/site';
import type { TabSwitchOption } from '@/components/TabSwitch';

import { getCircuitForRace } from '@grandprixpicks/shared/circuits';

import { H2HResultsSection } from '@/routes/races/$raceSlug/-components/H2HResultsSection';
import { NextRaceCta } from '@/routes/races/$raceSlug/-components/NextRaceCta';
import { LiveScoringBoard } from '@/routes/races/$raceSlug/-components/LiveScoringBoard';
import { H2HSection } from '@/routes/races/$raceSlug/-components/H2HSection';
import { WeekendPickEntry } from '../WeekendPickEntry';
import {
  SeasonDriverGrid,
  SignedOutRacePreview,
} from '@/routes/races/$raceSlug/-components/SignedOutRacePreview';
import type { RaceWeekendInitialResults } from '@/routes/races/$raceSlug/-hooks/useRaceWeekendData';
import { RaceEventPageLayout } from '@/routes/races/$raceSlug/-components/RaceEventPageLayout/RaceEventPageLayout';
import { WeekendBoard } from '@/routes/races/$raceSlug/-components/WeekendBoard';
import { WeekendPoints } from '@/routes/races/$raceSlug/-components/WeekendPoints';
import type {
  PicksEditingState,
  SessionSchedule,
  ViewerState,
  WeekendStatus,
} from '@/routes/races/$raceSlug/-components/types';

type PredictionFormSlotProps = {
  raceId: Id<'races'>;
  existingPicks?: Id<'drivers'>[];
  sessionType?: SessionType;
  onSuccess?: (save: { autoSaved: boolean; wasFirstSave: boolean }) => void;
  onDirtyChange?: (dirty: boolean) => void;
  hidePicksHeading?: boolean;
  mobileActionFirst?: boolean;
};

type H2HSectionSlotProps = {
  race: Doc<'races'>;
  selectedSession: SessionType;
  editingSession: SessionType | null;
  onEditingSessionChange: (session: SessionType | null) => void;
  canManagePredictions: boolean;
  showRandomizeButton: boolean;
  hasPredictions: boolean;
  hasH2HPredictions: boolean;
  onEditingDirtyChange: (dirty: boolean) => void;
  hasUnsavedEditingChanges: boolean;
  initialPicksOpen: boolean;
  onInitialPicksOpenChange: (open: boolean) => void;
  shareSlot?: ReactNode;
};

type H2HResultsSectionSlotProps = {
  race: Doc<'races'>;
  selectedSession: SessionType;
  showScores: boolean;
  picks?: ReactNode;
};

type RaceEventPageProps = {
  race: Doc<'races'>;
  isNextRace: boolean;
  /** The season's next open race, for the end-of-weekend hand-off. */
  nextRace?: Doc<'races'> | null;
  viewer: ViewerState;
  /** Full driver roster, used for the signed-out (crawlable) driver grid. */
  drivers?: Doc<'drivers'>[];
  /** Loader-seeded published results, used to SSR the finishing-order table. */
  initialResults?: RaceWeekendInitialResults;
  /**
   * How everyone picked each locked session. Loader-seeded and server-rendered
   * rather than subscribed, because a crawler is one of the readers this is
   * for. Absent for a session that has not locked. See `SessionConsensus`.
   */
  consensusBySession?: Partial<Record<SessionType, SessionConsensusData>>;
  isPredictionsLoading: boolean;
  isViewerPredictionDataLoading: boolean;
  weekendStatus: WeekendStatus;
  schedule: SessionSchedule;
  selectedSession: SessionType;
  onSelectedSessionChange: (session: SessionType) => void;
  sessionTabOptions: TabSwitchOption<SessionType>[];
  /** Selected session has saved Top 5 picks (drives the step 1 indicator). */
  top5SelectedSessionDone?: boolean;
  /** Selected session has saved H2H picks (drives the step 2 indicator). */
  h2hSelectedSessionDone?: boolean;
  cardData: WeekendCardData | null;
  liveSnapshot?: Parameters<typeof LiveScoringBoard>[0]['snapshot'];
  top5Editing: PicksEditingState;
  h2hEditing: PicksEditingState;
  existingTop5PicksBySession?: Partial<
    Record<SessionType, Id<'drivers'>[] | null>
  >;
  randomizeControl?: ReactNode;
  backLink?: ReactNode;
  leaderboardLink?: ReactNode;
  /** The sections the route builds from its own loader data. */
  sections: {
    /** Where the weekend is: "Qualifying in 2d 4h". */
    status?: string | null;
    sessions?: ReactNode;
    startingGrid?: ReactNode;
    news?: ReactNode;
    track?: ReactNode;
    /** The circuit drawing for the header. */
    picture?: ReactNode;
    context?: ReactNode;
  };
  PredictionFormComponent?: ComponentType<PredictionFormSlotProps>;
  H2HSectionComponent?: ComponentType<H2HSectionSlotProps>;
  H2HResultsSectionComponent?: ComponentType<H2HResultsSectionSlotProps>;
};

export function RaceEventPage({
  race,
  isNextRace,
  nextRace,
  viewer,
  drivers = [],
  initialResults,
  consensusBySession = {},
  isPredictionsLoading,
  isViewerPredictionDataLoading,
  weekendStatus,
  schedule,
  selectedSession,
  onSelectedSessionChange,
  sessionTabOptions,
  top5SelectedSessionDone = false,
  h2hSelectedSessionDone = false,
  cardData,
  liveSnapshot,
  top5Editing,
  h2hEditing,
  existingTop5PicksBySession,
  randomizeControl,
  backLink,
  leaderboardLink,
  sections,
  PredictionFormComponent = PredictionForm,
  H2HSectionComponent = H2HSection,
  H2HResultsSectionComponent = H2HResultsSection,
}: RaceEventPageProps) {
  const { isSignedIn } = viewer;
  const {
    hasPredictions,
    hasH2HPredictions,
    hasPublishedResults,
    allEventsScored,
    pointsSoFar,
  } = weekendStatus;
  const hasAnyPicks = weekendStatus.hasAnyPicks ?? hasPredictions;
  const {
    session: top5EditingSession,
    onSessionChange: onTop5EditingSessionChange,
    hasUnsavedChanges: top5HasUnsavedChanges,
    onDirtyChange: onTop5DirtyChange,
  } = top5Editing;
  const isPredictable = race.status === 'upcoming' && isNextRace;
  // Built from loader-seeded public results, so it is in the SSR HTML that a
  // crawler sees rather than appearing after the client subscriptions boot.
  const raceReport = buildRaceReport({
    raceName: race.name,
    season: race.season,
    circuitName: getCircuitForRace(race.slug)?.name,
    hasSprint: race.hasSprint ?? false,
    resultsBySession: initialResults?.resultsBySession ?? {},
  });
  const selectedSessionData = cardData?.sessions[selectedSession] ?? null;
  const canManagePredictions = isNextRace;
  const canEditSelectedSession = Boolean(
    canManagePredictions &&
    selectedSessionData &&
    !selectedSessionData.isLocked &&
    !selectedSessionData.hasResults,
  );

  // Top 5 picks happen in a focus overlay (full screen on mobile, modal on
  // desktop). It opens either for a fresh entry ('cascade' = all sessions,
  // 'late' = selected session only) or when an existing session is edited.
  const [top5StartTarget, setTop5StartTarget] = useState<
    'cascade' | 'late' | null
  >(null);
  const top5OverlaySession =
    top5EditingSession ?? (top5StartTarget === 'late' ? selectedSession : null);
  const top5OverlayOpen =
    top5EditingSession !== null || top5StartTarget !== null;

  // Controlled open state for the H2H first-time picks overlay (lives in
  // H2HSection) so a Top 5 save can chain straight into H2H picks.
  const [h2hInitialPicksOpen, setH2hInitialPicksOpen] = useState(false);
  const [showTop5CloseConfirm, setShowTop5CloseConfirm] = useState(false);
  const [showFollowPrompt, setShowFollowPrompt] = useState(false);
  const [showPracticeResults, setShowPracticeResults] = useState(false);

  function closeTop5Overlay() {
    setShowTop5CloseConfirm(false);
    setTop5StartTarget(null);
    onTop5EditingSessionChange(null);
    onTop5DirtyChange(false);
  }

  function handleTop5Success({ wasFirstSave }: { wasFirstSave: boolean }) {
    // Only the save that first puts a card on the board ends the overlay and
    // hands off to H2H. Editing a saved card auto-saves in the background, and
    // a background write must never close the thing the player is working in.
    if (!wasFirstSave) {
      return;
    }
    closeTop5Overlay();
    // One-time nudge to follow the brand X account, shown after the first
    // prediction ever saved on this device.
    if (!hasCompletedFollowPrompt()) {
      setShowFollowPrompt(true);
    }
    // Keep the guided flow rolling: if the user hasn't saved any H2H picks for
    // the weekend yet, open the H2H focus overlay as the next step.
    if (!hasH2HPredictions) {
      setH2hInitialPicksOpen(true);
    }
  }

  function requestCloseTop5Overlay() {
    if (top5HasUnsavedChanges) {
      setShowTop5CloseConfirm(true);
      return;
    }
    closeTop5Overlay();
  }

  const me = useQuery(api.users.me, isSignedIn ? {} : 'skip');
  const shareBy = me?.displayName || me?.username || undefined;

  // Share URLs carry the card payload so the race page can serve a per-user
  // OG image (rendered by /og/share) when the link is unfurled.
  function buildSharePageUrl(
    card: ShareCard,
    campaign: string,
    source: 'x' | 'share' = 'x',
  ) {
    return buildPicksSharePageUrl({
      raceSlug: race.slug,
      card,
      source,
      campaign,
    });
  }

  // Both halves of the selected session are saved, so the Top 5 share button
  // joins the Head-to-Head one instead of sitting under its own half.
  const entryComplete = top5SelectedSessionDone && h2hSelectedSessionDone;

  const selectedSessionPicks = selectedSessionData?.picks ?? [];
  const canSharePicks =
    isSignedIn &&
    selectedSessionData != null &&
    !selectedSessionData.isHidden &&
    !selectedSessionData.hasResults &&
    selectedSessionPicks.length === 5;
  const sharePicksText = buildPicksShareText({
    raceName: race.name,
    sessionLabel: SESSION_LABELS[selectedSession],
    picks: selectedSessionPicks,
    accountHandle: siteConfig.social.x.handle,
  });
  const sharePicksUrl = canSharePicks
    ? buildSharePageUrl(
        {
          variant: 'picks',
          session: selectedSession,
          picks: selectedSessionPicks.map((pick) => pick.code),
          by: shareBy,
        },
        'share_picks',
      )
    : '';

  // Two shares, two audiences. The sheet is where this site's players talk
  // (a group chat); X is a timeline. The group-chat one goes first because it
  // is the one that brings a friend back to the page.
  const top5ShareButton = canSharePicks ? (
    <div className="flex flex-wrap items-center gap-2">
      <SharePicksButton
        appearance="outline"
        text={buildPicksMessageText({
          raceName: race.name,
          sessionLabel: SESSION_LABELS[selectedSession],
          picks: selectedSessionPicks,
        })}
        url={buildSharePageUrl(
          {
            variant: 'picks',
            session: selectedSession,
            picks: selectedSessionPicks.map((pick) => pick.code),
            by: shareBy,
          },
          'share_picks',
          'share',
        )}
        analyticsProps={{
          race_slug: race.slug,
          session_type: selectedSession,
          surface: 'race_page',
        }}
      />
      <ShareOnXButton
        text={sharePicksText}
        url={sharePicksUrl}
        analyticsEvent="picks_shared_x"
        analyticsProps={{
          race_slug: race.slug,
          session_type: selectedSession,
        }}
        label="Share my Top 5"
      />
    </div>
  ) : null;

  const shareScoreText = buildScoreShareText({
    raceName: race.name,
    points: pointsSoFar,
    isFinal: allEventsScored,
    accountHandle: siteConfig.social.x.handle,
  });
  const shareScoreUrl = buildSharePageUrl(
    {
      variant: 'score',
      points: pointsSoFar,
      final: allEventsScored,
      by: shareBy,
    },
    'share_score',
  );

  const shareScoreButton = (
    <ShareOnXButton
      text={shareScoreText}
      url={shareScoreUrl}
      analyticsEvent="score_shared_x"
      analyticsProps={{
        race_slug: race.slug,
        all_events_scored: allEventsScored,
        points: pointsSoFar,
      }}
      label={allEventsScored ? 'Share my weekend' : 'Share my score'}
    />
  );
  const perfectSessions = schedule.weekendSessions
    .filter((session) => cardData?.sessions[session]?.points === 25)
    .map((session) => SESSION_LABELS[session]);

  const selectedSessionCardData =
    cardData == null
      ? null
      : {
          ...cardData,
          sessions: Object.fromEntries(
            Object.entries(cardData.sessions).map(([session, data]) => [
              session,
              // The finishing order is on the session's own row, so the card
              // is only told about the picks.
              session === selectedSession && data
                ? { ...data, fullClassification: null }
                : null,
            ]),
          ) as WeekendCardData['sessions'],
        };

  const isLoading = !viewer.isAuthLoaded || isPredictionsLoading;
  const canEnter =
    isPredictable && !isLoading && (!isSignedIn || !hasPredictions);
  // Earlier sessions have locked and this one has not: one way in, for it only.
  const canEnterLate =
    !isPredictable &&
    isSignedIn &&
    !hasPredictions &&
    canEditSelectedSession &&
    !isViewerPredictionDataLoading;
  const isLive =
    race.status !== 'cancelled' &&
    (isPredictable ||
      race.status === 'locked' ||
      (race.status !== 'finished' && hasPredictions));
  const showPicks =
    isSignedIn && isLive && (hasAnyPicks || canEnterLate || !isPredictable);

  const scoreCard =
    cardData && selectedSessionCardData ? (
      <ErrorBoundary>
        <RaceScoreCard
          data={selectedSessionCardData}
          variant="full"
          viewer={{ isSignedIn, isOwner: true }}
          isNextRace={isNextRace}
          onEditSession={
            canManagePredictions ? onTop5EditingSessionChange : undefined
          }
        />
      </ErrorBoundary>
    ) : null;

  const raceOrder =
    cardData?.sessions.race?.fullClassification ??
    initialResults?.resultsBySession?.race?.enrichedClassification;
  const consensusSessions = Object.entries(consensusBySession).map(
    ([session, consensus]) => ({
      session: session as SessionType,
      consensus,
      classification:
        initialResults?.resultsBySession?.[session as SessionType]
          ?.enrichedClassification,
    }),
  );
  const opensAt = cardData?.predictionOpenAt;
  // The date a round opens is the one thing a visitor who cannot play yet
  // needs. In the track's own day, so it is right in the server HTML too.
  const opensLine =
    race.status === 'upcoming' && !isNextRace && opensAt
      ? `Picks open ${new Intl.DateTimeFormat('en-GB', {
          day: 'numeric',
          month: 'long',
          timeZone: schedule.trackTimeZone,
        }).format(opensAt)}`
      : null;

  return (
    <>
      <RaceEventPageLayout
        race={race}
        viewer={viewer}
        isPredictionsLoading={isPredictionsLoading}
        weekendStatus={weekendStatus}
        schedule={schedule}
        selectedSession={selectedSession}
        onSelectedSessionChange={onSelectedSessionChange}
        sessionTabOptions={sessionTabOptions}
        showSessionTabs={
          schedule.weekendSessions.length > 1 &&
          (hasAnyPicks || hasPublishedResults)
        }
        backLink={backLink}
        leaderboardLink={leaderboardLink}
        // The button counts down to its own lock, so it needs no second line.
        statusLine={canEnter ? null : (opensLine ?? sections.status)}
        podium={raceOrder?.slice(0, 3)}
        picture={sections.picture}
        entry={
          !canEnter ? undefined : isSignedIn ? (
            <>
              <WeekendPickEntry
                race={race}
                onStartPicks={() => setTop5StartTarget('cascade')}
              />
              {randomizeControl ? (
                <div className="mt-3">{randomizeControl}</div>
              ) : null}
            </>
          ) : (
            <SignedOutRacePreview
              race={race}
              onStartPicks={() => setTop5StartTarget('cascade')}
            />
          )
        }
        sessions={
          <>
            {sections.sessions}
            {canEnter && !isSignedIn ? (
              <SeasonDriverGrid season={race.season} drivers={drivers} />
            ) : null}
          </>
        }
        liveScoring={
          <LiveScoringBoard
            race={race}
            snapshot={liveSnapshot}
            isSignedIn={isSignedIn}
            topFivePicks={
              liveSnapshot
                ? existingTop5PicksBySession?.[liveSnapshot.sessionType]
                : null
            }
          />
        }
        points={
          isSignedIn && hasAnyPicks && hasPublishedResults ? (
            <WeekendPoints
              raceId={race._id}
              points={pointsSoFar}
              perfectSessions={perfectSessions}
              isFinal={allEventsScored}
              shareSlot={shareScoreButton}
            />
          ) : null
        }
        picks={
          showPicks ? (
            // Side by side only while the board is not taking the other half.
            <div className="lg:[&_.lg\:grid-cols-2]:grid-cols-1">
              <div
                className={`grid gap-x-12 gap-y-8 ${
                  hasPublishedResults ? '' : 'lg:grid-cols-[1fr_1fr]'
                }`}
              >
                <section data-testid="race-top5-section" className="min-w-0">
                  {showFollowPrompt && (
                    <div className="mb-4">
                      <FollowXPrompt
                        onDismiss={() => setShowFollowPrompt(false)}
                      />
                    </div>
                  )}
                  {canEnterLate ? (
                    <StartPicksCta
                      icon={Trophy}
                      description={`${SESSION_LABELS[selectedSession]} is still open.`}
                      actionLabel="Pick your 5"
                      onStart={() => setTop5StartTarget('late')}
                      data-testid="top5-start-button"
                    />
                  ) : (
                    <>
                      <div className="mb-3 flex items-center gap-2.5">
                        <h3 className="text-xl font-black">Top 5</h3>
                        {/* Locked shows as the absence of Edit, not as a badge. */}
                        {canEditSelectedSession ? (
                          <Button
                            variant="text"
                            size="inline"
                            leftIcon={Pencil}
                            onClick={() =>
                              onTop5EditingSessionChange(selectedSession)
                            }
                            title={`Edit ${SESSION_LABELS[selectedSession]} Top 5 Predictions`}
                            data-testid="top5-edit-button"
                          >
                            <span className="hidden sm:inline">Edit</span>
                          </Button>
                        ) : null}
                      </div>
                      {scoreCard}
                    </>
                  )}
                  {/* Once the entry is complete this button moves into the H2H
                    section's share row, so the block ends in one cluster of
                    actions rather than one stranded under each half. */}
                  {canSharePicks && !entryComplete && (
                    <div className="mt-3">{top5ShareButton}</div>
                  )}
                </section>
                {hasH2HPredictions || hasPredictions ? (
                  <section data-testid="race-h2h-section" className="min-w-0">
                    <H2HSectionComponent
                      race={race}
                      selectedSession={selectedSession}
                      editingSession={h2hEditing.session}
                      onEditingSessionChange={h2hEditing.onSessionChange}
                      canManagePredictions={canManagePredictions}
                      onEditingDirtyChange={h2hEditing.onDirtyChange}
                      hasUnsavedEditingChanges={h2hEditing.hasUnsavedChanges}
                      showRandomizeButton={!hasH2HPredictions}
                      hasPredictions={hasPredictions}
                      hasH2HPredictions={hasH2HPredictions}
                      initialPicksOpen={h2hInitialPicksOpen}
                      onInitialPicksOpenChange={setH2hInitialPicksOpen}
                      shareSlot={
                        canSharePicks && entryComplete
                          ? top5ShareButton
                          : undefined
                      }
                    />
                  </section>
                ) : null}
              </div>
            </div>
          ) : undefined
        }
        results={
          <H2HResultsSectionComponent
            race={race}
            selectedSession={selectedSession}
            showScores={isSignedIn && hasAnyPicks}
            picks={scoreCard}
          />
        }
        board={<WeekendBoard raceId={race._id} />}
        allPicks={
          <SessionConsensusSections
            sessions={consensusSessions}
            viewer={
              me && cardData
                ? {
                    player: {
                      userId: me._id,
                      helmetColor: me.helmetColor,
                      carColor: me.carColor,
                    },
                    picksBySession: Object.fromEntries(
                      schedule.weekendSessions.map((session) => [
                        session,
                        (cardData.sessions[session]?.picks ?? []).map(
                          (pick) => pick.code,
                        ),
                      ]),
                    ),
                  }
                : undefined
            }
          />
        }
        startingGrid={sections.startingGrid}
        report={
          raceReport.length > 0 ? (
            <p className="gpp-reading-copy max-w-[68ch]">
              {raceReport.join(' ')}
            </p>
          ) : null
        }
        news={sections.news}
        track={sections.track}
        context={sections.context}
        closing={
          canEnter ? (
            <section className="mx-auto flex max-w-(--page-max) flex-col items-center gap-6 px-4 py-14 text-center md:py-20">
              <h2 className="night-title">Who&rsquo;s your five?</h2>
              <Button
                size="lg"
                className="w-full max-w-sm"
                onClick={() => setTop5StartTarget('cascade')}
              >
                Pick your 5
              </Button>
            </section>
          ) : // Only once this weekend is done, and never pointing at itself.
          allEventsScored && nextRace && nextRace._id !== race._id ? (
            <NextRaceCta nextRace={nextRace} />
          ) : null
        }
      />
      <PicksFocusOverlay
        open={top5OverlayOpen}
        onClose={requestCloseTop5Overlay}
        suspended={showTop5CloseConfirm || showPracticeResults}
        title={
          top5OverlaySession
            ? `${SESSION_LABELS[top5OverlaySession]}: Top 5`
            : 'Your Top 5'
        }
        subtitle={
          top5OverlaySession
            ? 'Applies to this session only'
            : undefined
        }
      >
        {/* The overlay body has no mobile bottom padding (see PicksFocusOverlay);
            this form has no sticky bar of its own, so pad the bottom here. */}
        <div className="pb-4 sm:pb-0">
          <div className="mb-4 flex justify-end empty:hidden">
            <PracticeResultsButton
              onClick={() => setShowPracticeResults(true)}
              raceId={race._id}
            />
          </div>
          <PredictionFormComponent
            raceId={race._id}
            hidePicksHeading
            // Same phone layout as the dashboard and write-up pickers: the
            // pool first, filled rows only. Five empty 64px slots and a
            // disabled Save filled the first screen before a single driver.
            mobileActionFirst
            sessionType={top5OverlaySession ?? undefined}
            existingPicks={
              top5EditingSession
                ? (existingTop5PicksBySession?.[top5EditingSession] ??
                  undefined)
                : undefined
            }
            onSuccess={handleTop5Success}
            onDirtyChange={onTop5DirtyChange}
          />
        </div>
      </PicksFocusOverlay>
      <PracticeResultsModal
        open={showPracticeResults}
        onClose={() => setShowPracticeResults(false)}
        raceId={race._id}
        raceSlug={race.slug}
        raceName={race.name}
        predictionSession={top5OverlaySession ?? selectedSession}
        hasSprint={Boolean(race.hasSprint)}
      />
      <ConfirmDialog
        open={showTop5CloseConfirm}
        onClose={() => setShowTop5CloseConfirm(false)}
        onConfirm={closeTop5Overlay}
        title="Close without saving?"
        description="You have unsaved Top 5 changes. We'll keep them as a draft on this device, but they won't count until you save them."
        confirmLabel="Close Without Saving"
      />
    </>
  );
}
