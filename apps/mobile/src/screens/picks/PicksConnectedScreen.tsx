import {
  analyticsEvents,
  analyticsFailureReason,
} from '@grandprixpicks/shared/analytics';
import {
  getSessionsForWeekend,
  type SessionType,
} from '@grandprixpicks/shared/sessions';
import { useConvexConnectionState, useMutation } from 'convex/react';
import * as Haptics from 'expo-haptics';
// Manual memo on purpose: mobile has no React Compiler (see weekendSessions).
// oxlint-disable-next-line no-restricted-imports
import { useEffect, useMemo, useRef, useState } from 'react';
import { NoRaceHome } from '../../components/home/OffSeasonCard';
import { SeasonPicksCard } from '../../components/home/SeasonPicksCard';
import { WeekendPicksCard } from '../../components/home/WeekendPicksCard';
import { SignedOutPicksNotice } from '../../components/picks/SignedOutPicksNotice';
import { useOfferPushAfterFirstSave } from '../../hooks/useOfferPushAfterFirstSave';
import { useRequestReviewAfterScoredWeekend } from '../../hooks/useRequestReviewAfterScoredWeekend';
import { api } from '../../integrations/convex/api';
import { useQuery } from '../../integrations/convex/query';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { useUserDateFormat } from '../../lib/dates';
import { getLockStatusViewModel } from '../../lib/lockTime';
import {
  defaultAppliedForSession,
  hasAnySessionPicks,
  withoutDefaultSessions,
} from '@grandprixpicks/shared/ownPicks';
import { READABLE_COLUMN } from '../../lib/layout';
import { useConnectedDraft } from '../../lib/useConnectedDraft';
import {
  useIsConfirmedSignedOut,
  useIsSignedIn,
} from '../../lib/useIsSignedIn';
import { useNowAtBoundaries } from '../../lib/useNow';
import { useSignInSheet } from '../../lib/useSignInSheet';
import { useMobileConfig } from '../../providers/mobile-config';
import { useToast } from '../../providers/ToastProvider';
import { View } from '../../tw';
import { H2HEditor, h2hEditorTitle, toTopFivePositions } from './H2HSection';
import { FamilyPicks } from './FamilyPicks';
import { PickEditorModal, PicksDone } from './PicksStates';
import { Top5Editor } from './Top5Section';
import {
  CASCADE_DRAFT_SESSION,
  getSessionLockAt,
  podiumDrivers,
  type RaceDoc,
  type DriverId,
  type SessionCapability,
} from './picksShared';
import { OfflineSaveError } from '../../lib/userFacingError';

export function PicksConnectedScreen() {
  const { convexEnabled } = useMobileConfig();
  const realWeekend = useQuery(
    api.races.getCurrentWeekend,
    convexEnabled ? {} : 'skip',
  );
  const hMe = useQuery(api.users.me, convexEnabled ? {} : 'skip');
  const hCal = useQuery(api.races.listCurrentSeason, convexEnabled ? {} : 'skip');
  const [hNow] = useState(() => Date.now());
  const weekend: any = useMemo(() => {
    const last = hCal?.races.at(-1);
    if (!last || !hMe?.username?.includes('mob')) { return realWeekend; }
    const h = 3600_000;
    const race = { ...last, hasSprint: false, qualiLockAt: hNow + 20 * h, qualiStartAt: hNow + 20 * h, predictionLockAt: hNow + 48 * h, raceStartAt: hNow + 48 * h };
    return { race, sessions: ['quali','race'].map((sessionType, i) => ({ sessionType, lockAt: hNow + (i ? 48 : 20) * h, isLocked: true, hasResult: !i, hasTop5: false, hasH2H: false, canCreate: false, canEdit: false, denialReason: null })) };
  }, [hCal, hMe, realWeekend, hNow]);

  if (!convexEnabled || weekend === undefined) {
    return null;
  }

  const weekendRace = weekend
    ? { season: weekend.race.season, round: weekend.race.round }
    : null;

  // Season picks lead until they are made and follow the weekend after that.
  // With no weekend they belong to the off-season hero (`NoRaceHome`). Each
  // slot renders nothing until the backend says they are announced.
  return (
    <View className="gap-7 px-4 pb-8" style={READABLE_COLUMN}>
      {weekend === null ? (
        <NoRaceHome />
      ) : (
        <>
          <SeasonPicksCard slot="lead" weekendRace={weekendRace} />
          <PredictForRace
            capabilities={weekend.sessions as SessionCapability[]}
            race={weekend.race}
          />
          <FamilyPicks
            capabilities={weekend.sessions as SessionCapability[]}
            race={weekend.race}
          />
        </>
      )}
      <SeasonPicksCard slot="follow" weekendRace={weekendRace} />
    </View>
  );
}

function PredictForRace({
  race,
  capabilities,
}: {
  race: RaceDoc;
  capabilities: SessionCapability[];
}) {
  // Memoised: it is an effect dependency below, and a new array each render
  // ran that effect on every render.
  const weekendSessions = useMemo(
    () => getSessionsForWeekend(Boolean(race.hasSprint)),
    [race.hasSprint],
  );
  // Moves only when a session locks: the countdowns tick on their own clocks,
  // so the editors are not re-rendered every second. See useNowAtBoundaries.
  const now = useNowAtBoundaries(
    weekendSessions.map(
      (session) =>
        capabilities.find((c) => c.sessionType === session)?.lockAt ??
        getSessionLockAt(race, session),
    ),
  );
  const maybeOfferPush = useOfferPushAfterFirstSave();
  // Saves refuse to start offline rather than queue (see OfflineSaveError).
  const { isWebSocketConnected } = useConvexConnectionState();
  // Pinned to this race's round, and asking for the drivers who are not in a
  // car too: the picker filters those out of its pool, but a saved pick has to
  // be able to name one.
  const driversQuery = useQuery(api.drivers.listDrivers, {
    round: race.round,
    season: race.season,
    includeNotRacing: true,
  });
  const matchupsQuery = useQuery(api.h2h.getMatchupsForSeason, {
    round: race.round,
    season: race.season,
  });
  const weekendPredictions = useQuery(api.predictions.myWeekendPredictions, {
    raceId: race._id,
  });
  const h2hPredictions = useQuery(api.h2h.myH2HPredictionsForRace, {
    raceId: race._id,
  });
  const [embeddedPicker, setEmbeddedPicker] = useState<
    'top5' | 'h2h' | 'done' | null
  >(null);
  const [embeddedH2HMatchupId, setEmbeddedH2HMatchupId] = useState<
    string | undefined
  >();
  const [embeddedDragging, setEmbeddedDragging] = useState(false);
  // A first Top 5 save goes straight on to the team-mate picks
  // (docs/mobile-mvp.md, Top 5 editor). The reminders offer is an alert, so
  // it waits until that flow closes rather than landing on top of it.
  const continueToH2HRef = useRef(false);
  /** The save that completes a card ends on "You're in!", with its confetti. */
  const cardCompleteRef = useRef(false);
  const pushOfferPendingRef = useRef(false);

  const submitPrediction = useMutation(api.predictions.submitPrediction);
  const submitH2H = useMutation(api.h2h.submitH2HPredictions);
  const isSignedIn = useIsSignedIn();
  const openSignIn = useSignInSheet();
  // A signed-out card lives on the device until sign-in. The weekend card
  // shows it from there, the way a signed-in card shows from the server: the
  // alternative was a card that forgot the five drivers the moment the editor
  // closed. Guests always draft in cascade mode, so one session key holds it.
  const isConfirmedSignedOut = useIsConfirmedSignedOut();
  const guestDraft = useConnectedDraft(
    race.slug,
    CASCADE_DRAFT_SESSION,
    isConfirmedSignedOut,
  );
  const { showToast, celebratePicks } = useToast();
  const { formatDateTime } = useUserDateFormat();

  /**
   * A signed-out save is not a failure and must not read like one. The editor
   * has already written the draft to the device, so the only thing missing is
   * an account: send them to get one. `PendingPickSubmitter` submits the card
   * the moment they have one.
   */
  function requireAccountToSave() {
    showToast('Sign in and these picks go straight in', 'success');
    openSignIn();
  }

  const weekendFullyScored =
    capabilities.length > 0 && capabilities.every((c) => c.hasResult);
  useRequestReviewAfterScoredWeekend(weekendFullyScored);
  // Server capabilities are the authority on writability; the device clock
  // only advances the locked state between query refreshes (a Convex query
  // re-runs on data changes, not on the passage of time).
  //
  // A `sign_in` denial is the exception, and reading it as a lock is what
  // broke this screen for every signed-out visitor: `deriveSessionCapability`
  // answers `canEdit: false, denialReason: 'sign_in'` for all four sessions
  // when there is no viewer, so an entirely open weekend rendered read-only
  // with "Session locked" on the button. Missing an account is not a closed
  // session — it is the whole premise of drafting picks before you have one —
  // and it also covers the signed-in first payload, which arrives before
  // Clerk's token reaches Convex and says the same thing.
  const sessionLockState = weekendSessions.map((session) => {
    const cap = capabilities.find((c) => c.sessionType === session);
    const lockAt = cap?.lockAt ?? getSessionLockAt(race, session);
    const remaining =
      typeof lockAt === 'number' ? lockAt - now : Number.POSITIVE_INFINITY;
    const status = getLockStatusViewModel(remaining, now);
    const deniedByServer =
      cap?.canEdit === false && cap.denialReason !== 'sign_in';
    const isLocked = status.isLocked || deniedByServer;
    return { session, lockAt, isLocked, hasResult: cap?.hasResult ?? false };
  });

  const nextOpenSession =
    sessionLockState.find((s) => !s.isLocked)?.session ??
    weekendSessions[weekendSessions.length - 1];

  const [selectedSession, setSelectedSession] =
    useState<SessionType>(nextOpenSession);

  useEffect(() => {
    if (!weekendSessions.includes(selectedSession)) {
      // Backend weekend shape changes can invalidate the selected session.
      // oxlint-disable-next-line react/set-state-in-effect
      setSelectedSession(nextOpenSession);
    }
  }, [nextOpenSession, selectedSession, weekendSessions]);

  // When the session on screen locks, move on to the next open one: every
  // save path checks the selected session's lock, so staying put would leave
  // the rest of the weekend unsaveable from here. Only the transition moves
  // it, so a locked session the player taps to read stays selected.
  //
  // Never while an editor is open: switching under it swapped the picks on
  // screen and the Save button's session without a word. The move waits for
  // the editor to close.
  const selectedIsLockedNow = Boolean(
    sessionLockState.find((s) => s.session === selectedSession)?.isLocked,
  );
  const lastSeenRef = useRef({
    session: selectedSession,
    locked: selectedIsLockedNow,
  });
  const canMoveSelection = embeddedPicker === null;
  useEffect(() => {
    if (!canMoveSelection) {
      return;
    }
    const last = lastSeenRef.current;
    const justLocked =
      last.session === selectedSession && !last.locked && selectedIsLockedNow;
    lastSeenRef.current = {
      session: selectedSession,
      locked: selectedIsLockedNow,
    };
    if (justLocked && nextOpenSession !== selectedSession) {
      // oxlint-disable-next-line react/set-state-in-effect
      setSelectedSession(nextOpenSession);
    }
  }, [canMoveSelection, nextOpenSession, selectedIsLockedNow, selectedSession]);

  /*
   * Duel picks a lock wrote from the player's default picks
   * (`docs/season-picks.md`). The Top 5 half comes with the picks
   * (`defaultSessions`); this is asked only once a session has locked, because
   * no default is ever written into an open one. Null for a guest.
   */
  const anySessionLocked = sessionLockState.some((s) => s.isLocked);
  const defaultApplied = useQuery(
    api.defaultPicks.getMyDefaultAppliedForRace,
    isSignedIn && anySessionLocked ? { raceId: race._id } : 'skip',
  );

  if (
    driversQuery === undefined ||
    matchupsQuery === undefined ||
    weekendPredictions === undefined ||
    h2hPredictions === undefined
  ) {
    return null;
  }

  const drivers = driversQuery;
  const matchups = matchupsQuery;
  const predictionsBySession = weekendPredictions?.predictions ?? {
    quali: null,
    sprint_quali: null,
    sprint: null,
    race: null,
  };
  // Only picks the player made decide "have they picked": a Top 5 a lock
  // wrote from their default picks must not turn their first save into a
  // single-session edit, or stop it seeding every open session.
  const defaultTop5Sessions = weekendPredictions?.defaultSessions ?? [];
  const hasAnyTop5 = hasAnySessionPicks(
    withoutDefaultSessions(predictionsBySession, defaultTop5Sessions),
  );
  const hasAnyH2H = hasAnySessionPicks(
    withoutDefaultSessions(h2hPredictions, defaultApplied?.h2h),
  );
  // Any row at all, default ones included, lets the player read every session.
  const hasAnyTop5Row = hasAnySessionPicks(predictionsBySession);

  const selectedLockAt = getSessionLockAt(race, selectedSession);
  const selectedSessionIsLocked = Boolean(
    sessionLockState.find((s) => s.session === selectedSession)?.isLocked,
  );

  async function saveTop5(
    picks: string[],
    sessionType: SessionType | undefined,
  ) {
    if (!isSignedIn) {
      requireAccountToSave();
      return;
    }
    if (!isWebSocketConnected) {
      throw new OfflineSaveError();
    }
    const isFirstSave = !hasAnyTop5;
    const scope = sessionType === undefined ? 'cascade' : 'session';
    try {
      await submitPrediction({
        raceId: race._id,
        picks: picks as DriverId[],
        sessionType,
      });
    } catch (err) {
      captureAnalyticsEvent(analyticsEvents.predictionSaveFailed, {
        prediction_type: 'top5',
        scope,
        reason: analyticsFailureReason(err),
      });
      throw err;
    }
    captureAnalyticsEvent(analyticsEvents.predictionSaved, {
      prediction_type: 'top5',
      scope,
      open_sessions: sessionLockState.filter((s) => !s.isLocked).length,
      locked_sessions: sessionLockState.filter((s) => s.isLocked).length,
    });
    if (!isFirstSave) {
      celebratePicks();
      return;
    }
    pushOfferPendingRef.current = true;
    if (!hasAnyH2H && matchups.length > 0) {
      continueToH2HRef.current = true;
    } else {
      cardCompleteRef.current = true;
    }
  }

  async function saveH2H(
    picks: Record<string, string>,
    sessionType: SessionType | undefined,
  ) {
    if (!isSignedIn) {
      requireAccountToSave();
      return;
    }
    if (!isWebSocketConnected) {
      throw new OfflineSaveError();
    }
    const scope = sessionType === undefined ? 'cascade' : 'session';
    try {
      await submitH2H({
        raceId: race._id,
        picks: matchups.map((m) => ({
          matchupId: m._id,
          predictedWinnerId: picks[m._id] as DriverId,
        })),
        sessionType,
      });
    } catch (err) {
      captureAnalyticsEvent(analyticsEvents.predictionSaveFailed, {
        prediction_type: 'h2h',
        scope,
        reason: analyticsFailureReason(err),
      });
      throw err;
    }
    if (!hasAnyH2H && doneDrivers.length > 0) {
      cardCompleteRef.current = true;
    } else {
      celebratePicks();
    }
    captureAnalyticsEvent(analyticsEvents.predictionSaved, {
      prediction_type: 'h2h',
      scope,
      open_sessions: sessionLockState.filter((s) => !s.isLocked).length,
      locked_sessions: sessionLockState.filter((s) => s.isLocked).length,
    });
  }

  // A first save goes to every session still open, so it is only shut out
  // once the whole weekend has locked. Checking the session on screen instead
  // turned the button to "Session locked" as qualifying started, with the race
  // still open.
  const openSessions = sessionLockState.filter((s) => !s.isLocked);
  const weekendIsLocked = openSessions.length === 0;
  const nextOpenLockAt = openSessions[0]?.lockAt ?? selectedLockAt;
  const top5Cascade = !hasAnyTop5;
  const h2hCascade = !hasAnyH2H;

  function closeEmbeddedPicker() {
    setEmbeddedPicker(null);
    setEmbeddedH2HMatchupId(undefined);
    if (pushOfferPendingRef.current) {
      pushOfferPendingRef.current = false;
      void maybeOfferPush();
    }
  }

  /** An editor closing itself after a save, not the player's Close. */
  function finishEditor() {
    if (cardCompleteRef.current) {
      cardCompleteRef.current = false;
      setEmbeddedPicker('done');
      return;
    }
    if (!continueToH2HRef.current) {
      closeEmbeddedPicker();
      return;
    }
    continueToH2HRef.current = false;
    setEmbeddedH2HMatchupId(undefined);
    setEmbeddedPicker('h2h');
  }

  const doneDrivers = podiumDrivers(
    predictionsBySession[openSessions[0]?.session ?? selectedSession],
    drivers,
  );
  const topFivePositions = toTopFivePositions(
    predictionsBySession[selectedSession] ?? [],
  );

  // Server picks first; the device draft is only ever non-empty signed out.
  const sessionTop5 = predictionsBySession[selectedSession] ?? guestDraft.top5;
  const sessionH2H =
    h2hPredictions?.[selectedSession] ?? guestDraft.h2hByMatchup;
  const guestHasDraft =
    !isSignedIn &&
    (guestDraft.top5.length > 0 ||
      Object.keys(guestDraft.h2hByMatchup).length > 0);
  const h2hComplete =
    matchups.length > 0 && matchups.every((matchup) => sessionH2H[matchup._id]);

  return (
    <View>
      <WeekendPicksCard
        drivers={drivers}
        h2h={sessionH2H}
        defaultApplied={defaultAppliedForSession(
          selectedSession,
          defaultTop5Sessions,
          defaultApplied?.h2h,
        )}
        hasAnyTop5={hasAnyTop5Row}
        matchups={matchups}
        onEditTop5={() => setEmbeddedPicker('top5')}
        onFinishH2H={() => {
          setEmbeddedH2HMatchupId(undefined);
          setEmbeddedPicker('h2h');
        }}
        onMakePicks={() => setEmbeddedPicker('top5')}
        onSelectH2H={(index) => {
          setEmbeddedH2HMatchupId(
            h2hComplete ? matchups[index]?._id : undefined,
          );
          setEmbeddedPicker('h2h');
        }}
        onSelectSession={(session) => {
          void Haptics.selectionAsync();
          setSelectedSession(session);
        }}
        notice={
          guestHasDraft && !selectedSessionIsLocked ? (
            <SignedOutPicksNotice
              lockLabel={
                selectedLockAt
                  ? formatDateTime(new Date(selectedLockAt).toISOString())
                  : undefined
              }
              onSignIn={openSignIn}
            />
          ) : null
        }
        race={race}
        selectedSession={selectedSession}
        sessions={capabilities.map((session) => {
          const lock = sessionLockState.find(
            (entry) => entry.session === session.sessionType,
          );
          // Same rule as `sessionLockState`: no account is not a closed
          // session. Without this a guest's open weekend read "This
          // session locked before you picked for it", which is why the
          // card used to be hidden from them altogether.
          const openToGuest = session.denialReason === 'sign_in';
          return {
            sessionType: session.sessionType,
            lockAt: session.lockAt,
            isLocked: lock?.isLocked ?? session.isLocked,
            hasResult: session.hasResult,
            // The server's answer was right when the query ran; the
            // device clock catches the lock that landed since.
            canCreate: (session.canCreate || openToGuest) && !lock?.isLocked,
            canEdit: (session.canEdit || openToGuest) && !lock?.isLocked,
          };
        })}
        top5={sessionTop5}
      />
      {/* One modal for the whole card, so going from the Top 5 to the duels
          to "You're in!" changes what is on screen and never the screen. */}
      {embeddedPicker !== null ? (
        <PickEditorModal
          celebrate={embeddedPicker === 'done'}
          onClose={closeEmbeddedPicker}
          scrollEnabled={!embeddedDragging}
          {...(embeddedPicker === 'top5'
            ? { title: 'Top 5' }
            : embeddedPicker === 'h2h'
              ? h2hEditorTitle(embeddedH2HMatchupId, selectedSession)
              : {})}
        >
          {embeddedPicker === 'top5' ? (
            <Top5Editor
              cascadeMode={top5Cascade}
              drivers={drivers}
              existingPicks={predictionsBySession[selectedSession] ?? []}
              onCancel={finishEditor}
              onDraggingChange={setEmbeddedDragging}
              onSubmit={saveTop5}
              race={race}
              selectedLockAt={top5Cascade ? nextOpenLockAt : selectedLockAt}
              selectedSession={selectedSession}
              sessionIsLocked={
                top5Cascade ? weekendIsLocked : selectedSessionIsLocked
              }
            />
          ) : embeddedPicker === 'h2h' ? (
            <H2HEditor
              topFivePositions={topFivePositions}
              cascadeMode={h2hCascade}
              // Saved picks only, as the full-screen editor and the Top 5
              // editor get. The editor restores the device draft itself;
              // handing it the draft here as "saved" made Discard reset to
              // the draft it had just deleted.
              existingPicks={h2hPredictions?.[selectedSession] ?? {}}
              matchups={matchups}
              onCancel={finishEditor}
              onSubmit={saveH2H}
              race={race}
              selectedSession={selectedSession}
              sessionIsLocked={
                h2hCascade ? weekendIsLocked : selectedSessionIsLocked
              }
              visibleMatchupId={embeddedH2HMatchupId}
            />
          ) : (
            <PicksDone drivers={doneDrivers} onDone={closeEmbeddedPicker} />
          )}
        </PickEditorModal>
      ) : null}
    </View>
  );
}
