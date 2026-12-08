import { api } from '@convex-generated/api';
import type { DriverStatus } from '@grandprixpicks/shared/driverStatus';
import type { Id } from '@convex-generated/dataModel';
import { arrayMove } from '@dnd-kit/sortable';
import { createFileRoute, Link, useBlocker } from '@tanstack/react-router';
import { useAction, useMutation } from 'convex/react';
import { useQuery } from '@/integrations/convex/query';
import { ArrowLeft, CircleAlert, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/Button/Button';
import { PageLoader } from '@/components/PageLoader';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { toUserFacingMessage } from '@/lib/userFacingError';

import type { SessionType } from '@/lib/sessions';
import {
  getMissingEarlierSessions,
  getSessionsForWeekend,
  SESSION_LABELS,
} from '@/lib/sessions';
import { NotFoundPage } from '@/routes/__root';

import { ClassificationGrid } from './$raceId/-components/ClassificationGrid';
import { findNextEmptyLane } from './$raceId/-components/laneUtils';
import type { LivePreviewResult } from './$raceId/-components/LivePreviewCard';
import { OpenF1FallbackPanel } from './$raceId/-components/OpenF1FallbackPanel';
import { PracticeSocialPanel } from './$raceId/-components/PracticeSocialPanel';
import { PublishActions } from './$raceId/-components/PublishActions';
import { ResultShareActions } from './$raceId/-components/ResultShareActions';
import { SessionOrderWarning } from './$raceId/-components/SessionOrderWarning';
import { SessionTabs } from './$raceId/-components/SessionTabs';
import { SocialCardsPanel } from './$raceId/-components/SocialCardsPanel';
import { RaceStatusHeader } from './$raceId/-components/RaceStatusHeader';
import { UpdateModeSelector } from './$raceId/-components/UpdateModeSelector';
import {
  useAdminAction,
  useSessionAction,
} from './$raceId/-hooks/useAdminAction';
import { useAmendmentForm } from './$raceId/-hooks/useAmendmentForm';

export const Route = createFileRoute('/admin/races/$raceId')({
  component: AdminRaceDetailPage,
  head: () => ({
    meta: [
      { title: 'Admin Race Detail | Grand Prix Picks' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
});

/**
 * Existing results may predate per-driver statuses, in which case the old
 * "did not classify" list means a plain DNF.
 */
function toStatusMap(
  result: {
    dnfDriverIds?: Id<'drivers'>[];
    driverStatuses?: { driverId: Id<'drivers'>; status: DriverStatus }[];
  } | null,
): Record<string, DriverStatus> {
  if (!result) {
    return {};
  }
  if (result.driverStatuses && result.driverStatuses.length > 0) {
    return Object.fromEntries(
      result.driverStatuses.map((entry) => [entry.driverId, entry.status]),
    );
  }
  return Object.fromEntries(
    (result.dnfDriverIds ?? []).map((driverId) => [driverId, 'dnf' as const]),
  );
}

function AdminRaceDetailPage() {
  const { raceId } = Route.useParams();
  const typedRaceId = raceId as Id<'races'>;
  const isAdmin = useQuery(api.users.amIAdmin);
  const race = useQuery(api.races.getRace, { raceId: typedRaceId });
  // The grid for this round, ordered by it, but including drivers who are not
  // in a car: publishing must record who actually finished, and reality can
  // differ from the lineup we declared (a late reserve call-up). An admin
  // being unable to enter the true classification is worse than an extra name
  // in the search box.
  const drivers = useQuery(
    api.drivers.listDrivers,
    race
      ? { round: race.round, season: race.season, includeNotRacing: true }
      : 'skip',
  );
  const submittedSessions = useQuery(api.results.getAllResultsForRace, {
    raceId: typedRaceId,
  });
  const practiceSummary = useQuery(
    api.practiceResults.getPracticeSessionSummariesForRace,
    { raceId: typedRaceId },
  );
  const practiceOperations = useQuery(
    api.practiceResults.getAdminPracticeOperations,
    { raceId: typedRaceId },
  );

  const [selectedSession, setSelectedSession] = useState<SessionType>('race');

  const existingResult = useQuery(api.results.getResultForRace, {
    raceId: typedRaceId,
    sessionType: selectedSession,
  });
  const openF1Fallback = useQuery(api.openF1Results.getAdminPollStatus, {
    raceId: typedRaceId,
    sessionType: selectedSession,
  });
  const h2hResults = useQuery(api.h2h.getH2HResultsForRace, {
    raceId: typedRaceId,
    sessionType: selectedSession,
  });

  /** Per-position driver selection; length = drivers.length, null = empty slot */
  const [selectedDrivers, setSelectedDrivers] = useState<
    (Id<'drivers'> | null)[]
  >([]);
  /** Only non-classified drivers appear here; absent = a ranked finisher. */
  const [driverStatuses, setDriverStatuses] = useState<
    Record<string, DriverStatus>
  >({});
  const publishResults = useMutation(api.results.adminPublishResults);
  const setUnattended = useMutation(api.openF1Results.adminSetUnattended);
  const fetchResultsNow = useAction(api.openF1Results.adminFetchResultsNow);
  const previewLiveResults = useAction(
    api.openF1Results.adminPreviewLiveResults,
  );
  const cancelRace = useMutation(api.races.adminCancelRace);
  const restoreRace = useMutation(api.races.adminRestoreRace);
  const publishAction = useAdminAction();
  const unattendedAction = useAdminAction();
  // Call off and restore share one spinner.
  const cancelAction = useAdminAction();
  // The outcome of the last manual fetch and the last live-timing preview,
  // each kept per session so switching tabs never shows one session's answer
  // under another's heading.
  const fetchNowAction = useSessionAction<{ ok: boolean; message: string }>(
    selectedSession,
  );
  const livePreviewAction =
    useSessionAction<LivePreviewResult>(selectedSession);
  // The last publish, cancel or restore that failed. These used to log to the
  // console only, so a rejected publish looked exactly like nothing happening.
  const [actionError, setActionError] = useState<string | null>(null);
  const amendment = useAmendmentForm({ hasResult: Boolean(existingResult) });
  const resetAmendment = amendment.reset;

  // One lane per driver actually in a car this round. `drivers` deliberately
  // carries the ones who are not, so an admin can enter a reserve who really
  // took the start, but sizing the grid off that list asks for a P23 nobody
  // can fill the moment a mid-season swap retires a seat. A saved
  // classification wins when it is longer, so a published result that already
  // records more finishers stays editable.
  const racingDriverCount =
    drivers?.filter((driver) => driver.racing).length ?? 0;
  const driverCount = Math.max(
    racingDriverCount,
    existingResult?.classification?.length ?? 0,
  );
  const availableSessions = getSessionsForWeekend(race?.hasSprint ?? false);
  const availableSessionsKey = availableSessions.join(',');
  const submittedSessionsKey = submittedSessions?.join(',') ?? '';

  // Results must go in weekend order (quali before race, etc.). Republishing
  // an already-submitted session is always fine — only first-time publishes
  // for a session are blocked while earlier sessions are missing.
  const missingEarlierSessions =
    submittedSessions === undefined ||
    submittedSessions.includes(selectedSession)
      ? []
      : getMissingEarlierSessions(
          race?.hasSprint ?? false,
          selectedSession,
          submittedSessions,
        );
  const sessionOrderBlocked = missingEarlierSessions.length > 0;

  useEffect(() => {
    if (race === undefined || submittedSessions === undefined) {
      return;
    }

    const firstUnsubmittedSession = availableSessions.find(
      (session) => !submittedSessions.includes(session),
    );
    const defaultSession =
      firstUnsubmittedSession ??
      availableSessions[availableSessions.length - 1];

    setSelectedSession((currentSession) =>
      currentSession === defaultSession ? currentSession : defaultSession,
    );
    // The array deps are keyed by content, not identity: `availableSessions`
    // and `submittedSessions` are derived fresh every render, so listing them
    // would re-run this on every render and fight the reader's session choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableSessionsKey, race?.hasSprint, submittedSessionsKey]);

  // Initialize/reset when session or existing result changes
  useEffect(() => {
    if (driverCount === 0) {
      return;
    }
    if (
      existingResult?.classification &&
      existingResult.classification.length
    ) {
      const classification = existingResult.classification;
      const grid: (Id<'drivers'> | null)[] = Array.from(
        { length: driverCount },
        (_, i) => classification[i] ?? null,
      );
      setSelectedDrivers(grid);
      setDriverStatuses(toStatusMap(existingResult));
    } else {
      setSelectedDrivers(Array.from({ length: driverCount }, () => null));
      setDriverStatuses({});
    }
    resetAmendment();
    setActionError(null);
  }, [existingResult, selectedSession, driverCount, resetAmendment]);

  // Search inputs per lane (only mounted while the lane is empty), so we can
  // move focus to the next open position after a pick.
  const laneInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [focusLaneIndex, setFocusLaneIndex] = useState<number | null>(null);

  useEffect(() => {
    if (focusLaneIndex == null) {
      return;
    }
    laneInputRefs.current[focusLaneIndex]?.focus();
    setFocusLaneIndex(null);
  }, [focusLaneIndex]);

  function registerLaneInput(index: number, el: HTMLInputElement | null) {
    laneInputRefs.current[index] = el;
  }

  function setPosition(index: number, driverId: Id<'drivers'> | null) {
    const wasEmpty = selectedDrivers[index] == null;
    const next = [...selectedDrivers];
    next[index] = driverId;
    if (driverId != null) {
      for (let j = 0; j < next.length; j++) {
        if (j !== index && next[j] === driverId) {
          next[j] = null;
        }
      }
    }
    setSelectedDrivers(next);

    // Filling an open slot advances focus to the next open slot (preferring
    // the ones below). Edits to an already-filled lane keep focus where it is.
    if (driverId != null && wasEmpty) {
      setFocusLaneIndex(findNextEmptyLane(next, index));
    }
  }

  function setDriverStatus(
    driverId: Id<'drivers'>,
    status: DriverStatus | null,
  ) {
    setDriverStatuses((current) => {
      const next = { ...current };
      if (status === null) {
        delete next[driverId];
      } else {
        next[driverId] = status;
      }
      return next;
    });
  }

  function moveDriver(oldIndex: number, newIndex: number) {
    setSelectedDrivers((prev) => arrayMove(prev, oldIndex, newIndex));
  }

  // Detect whether the form has changes compared to the saved result
  function computeHasChanges() {
    if (!existingResult) {
      // New result: dirty once any driver is selected
      return selectedDrivers.some((id) => id != null);
    }
    // Compare classification order
    const savedClassification = existingResult.classification;
    const currentClassification = selectedDrivers.filter(
      (id): id is Id<'drivers'> => id != null,
    );
    if (currentClassification.length !== savedClassification.length) {
      return true;
    }
    for (let i = 0; i < currentClassification.length; i++) {
      if (currentClassification[i] !== savedClassification[i]) {
        return true;
      }
    }
    // Compare per-driver statuses (order-independent)
    const saved = toStatusMap(existingResult);
    const savedIds = Object.keys(saved);
    const currentIds = Object.keys(driverStatuses);
    if (savedIds.length !== currentIds.length) {
      return true;
    }
    return savedIds.some((id) => saved[id] !== driverStatuses[id]);
  }
  const hasChanges = computeHasChanges();
  // The stored shape is a list; the editor works with a map for lookups.
  const driverStatusEntries = Object.entries(driverStatuses).map(
    ([driverId, status]) => ({ driverId: driverId as Id<'drivers'>, status }),
  );
  const dnfDriverIds = driverStatusEntries.map((entry) => entry.driverId);

  // Warn before navigating away with unsaved changes
  const blocker = useBlocker({
    shouldBlockFn: () => hasChanges,
    enableBeforeUnload: true,
    withResolver: true,
    disabled: !hasChanges,
  });

  useEffect(() => {
    if (blocker.status !== 'blocked') {
      return;
    }
    const confirmLeave = window.confirm(
      'You have unsaved changes to the results. Leave this page?',
    );
    if (confirmLeave) {
      blocker.proceed();
    } else {
      blocker.reset();
    }
  }, [blocker]);

  const allFilledForHooks =
    selectedDrivers.length === driverCount &&
    selectedDrivers.every((id) => id != null);

  // Must be before early returns - hooks cannot run conditionally
  let classificationOrderError: string | null = null;
  if (allFilledForHooks && dnfDriverIds.length > 0) {
    let lastDnfIndex = -1;
    for (let i = 0; i < selectedDrivers.length; i++) {
      const driverId = selectedDrivers[i];
      const isDnf = dnfDriverIds.includes(driverId);
      if (isDnf) {
        lastDnfIndex = i;
      } else if (lastDnfIndex !== -1) {
        classificationOrderError = `A classified driver (P${i + 1}) is placed below an unclassified driver (P${lastDnfIndex + 1}). All unclassified (DNF/DNS/DSQ) drivers must be at the bottom of the grid.`;
        break;
      }
    }
  }

  if (isAdmin === false) {
    return <NotFoundPage />;
  }

  // `drivers` is skipped while there is no race, and a skipped query stays
  // undefined: waiting on it for an unknown id spun forever.
  if (
    isAdmin === undefined ||
    race === undefined ||
    (race !== null && drivers === undefined)
  ) {
    return <PageLoader />;
  }

  // `drivers` cannot be undefined past the loader above; this is for the types.
  if (!race || drivers === undefined) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900">
        <div className="mx-auto max-w-4xl px-4 py-6">
          <p className="text-white">Race not found</p>
        </div>
      </div>
    );
  }

  const classification = selectedDrivers.filter(
    (id): id is Id<'drivers'> => id != null,
  );

  const scoringStatus = existingResult?.scoringStatus;

  async function handleCancelRace() {
    if (
      race &&
      !window.confirm(
        `Mark "${race.name}" as called off? This will cancel any scheduled reminders.`,
      )
    ) {
      return;
    }
    setActionError(null);
    await cancelAction.run(() => cancelRace({ raceId: typedRaceId }), {
      onError: (error) => {
        console.error('Failed to cancel race:', error);
        setActionError(errorText(error, 'The race was not called off.'));
      },
    });
  }

  async function handleRestoreRace() {
    if (race && !window.confirm(`Restore "${race.name}" to upcoming?`)) {
      return;
    }
    setActionError(null);
    await cancelAction.run(() => restoreRace({ raceId: typedRaceId }), {
      onError: (error) => {
        console.error('Failed to restore race:', error);
        setActionError(errorText(error, 'The race was not restored.'));
      },
    });
  }

  const { isAmendment, amendmentNoteMissing, amendmentSourceUrlInvalid } =
    amendment;

  async function handlePublish() {
    if (classificationOrderError || sessionOrderBlocked) {
      return;
    }
    if (
      !allFilledForHooks ||
      amendmentNoteMissing ||
      amendmentSourceUrlInvalid
    ) {
      return;
    }
    const confirmMessage = isAmendment
      ? `Publish an OFFICIAL AMENDMENT to ${SESSION_LABELS[selectedSession]} results for "${race?.name}"? Everyone who predicted this session will be rescored and notified with your note.`
      : existingResult
        ? `Silently correct ${SESSION_LABELS[selectedSession]} results for "${race?.name}"? Scores are recalculated but players are not notified.`
        : `Publish ${SESSION_LABELS[selectedSession]} results for "${race?.name}"? This will trigger scoring for all users.`;
    if (race && !window.confirm(confirmMessage)) {
      return;
    }
    function analyticsProps() {
      return {
        race_id: typedRaceId,
        race_slug: race?.slug,
        session_type: selectedSession,
        classification_count: classification.length,
        dnf_count: dnfDriverIds.length,
        is_update: Boolean(existingResult),
        is_amendment: isAmendment,
      };
    }
    setActionError(null);
    await publishAction.run(
      async () => {
        await publishResults({
          raceId: typedRaceId,
          classification,
          sessionType: selectedSession,
          dnfDriverIds,
          driverStatuses: driverStatusEntries,
          ...amendment.publishArgs,
        });
        captureAnalyticsEvent('admin_results_published', analyticsProps());
      },
      {
        onError: (error) => {
          captureAnalyticsEvent(
            'admin_results_publish_failed',
            analyticsProps(),
          );
          console.error('Failed to publish:', error);
          setActionError(errorText(error, 'The results were not published.'));
        },
      },
    );
  }

  /**
   * Load what live timing currently says into the picker, without publishing.
   *
   * The point is the verification step: OpenF1's official classification can
   * lag the flag by over an hour, and the live order is right far more often
   * than not, but "far more often than not" is not a thing to publish
   * unattended. So this fills the form and leaves the existing publish button
   * (and its confirm) to do what it always does.
   */
  async function handlePreviewLive() {
    await livePreviewAction.run({
      perform: (sessionType) =>
        previewLiveResults({ raceId: typedRaceId, sessionType }),
      toFailure: (error) => ({ ok: false, message: errorMessage(error) }),
      // The admin may have switched session while this was in flight. The
      // preview card already hides itself then; the grid has to stay out of
      // it too, or one session's order is sitting ready to publish as another.
      applyIfStillSelected: (preview) => {
        if (!preview.ok || !preview.order) {
          return;
        }
        const order = preview.order;
        setSelectedDrivers((current) => {
          // Clear every lane the preview is about to claim a driver from, as
          // `setPosition` does, so a hand-entered driver below the preview's
          // rows cannot end up in two lanes.
          const previewed = new Set(order.map((entry) => entry.driverId));
          const next = current.map((id) =>
            id && previewed.has(id) ? null : id,
          );
          order.forEach((entry, index) => {
            next[index] = entry.driverId;
          });
          return next;
        });
        // Live timing carries no DNF/DSQ flags, so anything previously marked
        // would be a leftover from a different source.
        setDriverStatuses({});
      },
    });
  }

  async function handleFetchResultsNow() {
    // This can publish, and publishing scores and notifies every player, so
    // it asks first like the Publish button does.
    if (
      race &&
      !window.confirm(
        `Fetch ${SESSION_LABELS[selectedSession]} results for "${race.name}" from OpenF1? If the classification is there it is published straight away and every player is scored and notified.`,
      )
    ) {
      return;
    }
    await fetchNowAction.run({
      perform: async (sessionType) => {
        const outcome = await fetchResultsNow({
          raceId: typedRaceId,
          sessionType,
        });
        return { ok: outcome.ok, message: outcome.message };
      },
      // Only the gate and lookup failures reach here: the fetch itself
      // reports OpenF1's own answer through `outcome`.
      toFailure: (error) => ({ ok: false, message: errorMessage(error) }),
    });
  }

  async function handleUnattendedChange(enabled: boolean) {
    await unattendedAction.run(
      async () => {
        await setUnattended({
          raceId: typedRaceId,
          sessionType: selectedSession,
          enabled,
        });
      },
      {
        onError: (error) => {
          console.error('Failed to update unattended result setting:', error);
        },
      },
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900">
      <div className="mx-auto max-w-4xl px-4 py-6">
        <Button
          asChild
          size="sm"
          variant="text"
          leftIcon={ArrowLeft}
          className="mb-8"
        >
          <Link to="/admin">Back to Admin</Link>
        </Button>

        <RaceStatusHeader
          race={race}
          isCancelling={cancelAction.isPending}
          onCancel={() => void handleCancelRace()}
          onRestore={() => void handleRestoreRace()}
        />

        {actionError ? (
          <p
            role="alert"
            className="mb-6 rounded-lg border border-error/40 bg-error-muted px-4 py-3 text-sm text-error"
          >
            {actionError}
          </p>
        ) : null}

        <div className="rounded-xl border border-slate-700 bg-slate-800/50 p-6">
          <div className="mb-4 flex items-center gap-2">
            <Trophy className="h-5 w-5 text-yellow-400" />
            <h2 className="text-xl font-semibold text-white">
              {existingResult ? 'Update Results' : 'Publish Results'}
            </h2>
          </div>

          <SessionTabs
            sessions={availableSessions}
            selectedSession={selectedSession}
            onSelect={setSelectedSession}
          />

          {sessionOrderBlocked && (
            <SessionOrderWarning
              missingEarlierSessions={missingEarlierSessions}
              selectedSession={selectedSession}
            />
          )}

          {openF1Fallback && !existingResult && (
            <OpenF1FallbackPanel
              openF1Fallback={openF1Fallback}
              isUpdatingUnattended={unattendedAction.isPending}
              onUnattendedChange={(enabled) =>
                void handleUnattendedChange(enabled)
              }
              isFetchingNow={fetchNowAction.isPending}
              onFetchNow={() => void handleFetchResultsNow()}
              fetchNowOutcome={fetchNowAction.outcome}
              isPreviewingLive={livePreviewAction.isPending}
              onPreviewLive={() => void handlePreviewLive()}
              livePreview={livePreviewAction.outcome}
            />
          )}

          <p className="mb-4 text-slate-400">
            Enter the full classification for {SESSION_LABELS[selectedSession]}{' '}
            (P1 to P{driverCount}). Type to search, or drag the grip to reorder
            (e.g. after a penalty).
          </p>

          <ClassificationGrid
            driverCount={driverCount}
            selectedDrivers={selectedDrivers}
            drivers={drivers}
            setPosition={setPosition}
            onMove={moveDriver}
            driverStatuses={driverStatuses}
            setDriverStatus={setDriverStatus}
            registerLaneInput={registerLaneInput}
          />

          {classificationOrderError && (
            <div className="mb-4 flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4">
              <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
              <p className="text-sm text-red-300">{classificationOrderError}</p>
            </div>
          )}

          {existingResult && (
            <UpdateModeSelector
              updateMode={amendment.updateMode}
              onUpdateModeChange={amendment.setUpdateMode}
              amendmentNote={amendment.amendmentNote}
              onAmendmentNoteChange={amendment.setAmendmentNote}
              amendmentSourceUrl={amendment.amendmentSourceUrl}
              onAmendmentSourceUrlChange={amendment.setAmendmentSourceUrl}
              amendmentSourceUrlInvalid={amendmentSourceUrlInvalid}
              amendedAt={existingResult.amendedAt}
              previousAmendmentNote={existingResult.amendmentNote}
              pauseRecheck={amendment.pauseRecheck}
              onPauseRecheckChange={amendment.setPauseRecheck}
            />
          )}

          <PublishActions
            selectedSession={selectedSession}
            onPublish={() => void handlePublish()}
            disabled={
              !allFilledForHooks ||
              publishAction.isPending ||
              scoringStatus === 'scoring' ||
              !!classificationOrderError ||
              sessionOrderBlocked ||
              amendmentNoteMissing ||
              amendmentSourceUrlInvalid ||
              (!!existingResult && !hasChanges)
            }
            isPublishing={publishAction.isPending}
            scoringStatus={scoringStatus}
            isAmendment={isAmendment}
            hasResult={Boolean(existingResult)}
            allFilled={allFilledForHooks}
            driverCount={driverCount}
            amendmentNoteMissing={amendmentNoteMissing}
          >
            <ResultShareActions
              key={selectedSession}
              race={race}
              raceId={typedRaceId}
              selectedSession={selectedSession}
              existingResult={existingResult}
              h2hResults={h2hResults}
            />
          </PublishActions>
        </div>
        <PracticeSocialPanel
          operations={practiceOperations}
          summary={practiceSummary}
        />
        <SocialCardsPanel
          practiceSessions={(practiceSummary?.sessions ?? []).map(
            (session) => session.sessionType,
          )}
          raceSlug={race?.slug}
          resultSessions={submittedSessions ?? []}
        />
      </div>
    </div>
  );
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** "The results were not published. <the backend's reason>" */
function errorText(error: unknown, fallback: string) {
  const reason = toUserFacingMessage(error, fallback);
  return reason === fallback ? fallback : `${fallback} ${reason}`;
}
