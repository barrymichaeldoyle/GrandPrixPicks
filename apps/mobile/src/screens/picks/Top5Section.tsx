import {
  SESSION_LABELS,
  SESSION_LABELS_SHORT,
  type SessionType,
} from '@grandprixpicks/shared/sessions';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { DraggableTop5 } from '../../components/predict/DraggableTop5';
import { PrimaryButton } from '../../components/ui/PrimaryButton';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { useUserDateFormat } from '../../lib/dates';
import { loadConnectedDraft, patchConnectedDraft } from '../../lib/picksDrafts';
import { useIsSignedIn } from '../../lib/useIsSignedIn';
import { useToast } from '../../providers/ToastProvider';
import { Pressable, Text, View } from '../../tw';
import {
  MAX_TOP5,
  CASCADE_DRAFT_SESSION,
  type RaceDoc,
  type DriverDoc,
} from './picksShared';
import { userFacingMessage } from '../../lib/userFacingError';

export function Top5Editor({
  race,
  draftScope,
  drivers,
  selectedSession,
  selectedLockAt,
  cascadeMode,
  existingPicks,
  sessionIsLocked,
  onCancel,
  onDraggingChange,
  onSubmit,
}: {
  race: RaceDoc;
  /**
   * Keeps this editor's device draft apart from the account holder's, for a
   * family player (`docs/family-players.md`). Defaults to the race alone.
   */
  draftScope?: string;
  drivers: Array<DriverDoc>;
  selectedSession: SessionType;
  selectedLockAt: number | undefined;
  cascadeMode: boolean;
  existingPicks: ReadonlyArray<string>;
  sessionIsLocked: boolean;
  onCancel: () => void;
  onDraggingChange?: (dragging: boolean) => void;
  onSubmit: (
    picks: string[],
    sessionType: SessionType | undefined,
  ) => Promise<void>;
}) {
  const draftSlug = draftScope ? `${race.slug}:${draftScope}` : race.slug;
  const { showToast } = useToast();
  const isSignedIn = useIsSignedIn();
  const { formatDateTime } = useUserDateFormat();
  const draftSession = cascadeMode ? CASCADE_DRAFT_SESSION : selectedSession;
  const [picks, setPicks] = useState<string[]>([...existingPicks]);
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // State alone lets an auto-save and a tap in the same frame both start.
  const submittingRef = useRef(false);
  const [isDirty, setIsDirty] = useState(false);
  const hydratedRef = useRef<string | null>(null);

  useEffect(() => {
    captureAnalyticsEvent('top5_editor_opened', {
      scope: cascadeMode ? 'cascade' : 'session',
    });
    // Once per editor mount, not per prop change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const key = `${draftSlug}:${draftSession}`;
    if (hydratedRef.current === key) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const draft = await loadConnectedDraft(draftSlug, draftSession);
      if (cancelled) {
        return;
      }
      if (draft && draft.top5.length > 0) {
        setPicks(draft.top5);
        setIsDirty(true);
        setRestoredDraftAt(draft.updatedAt);
      } else {
        setPicks([...existingPicks]);
        setIsDirty(false);
        setRestoredDraftAt(null);
      }
      hydratedRef.current = key;
    })();
    return () => {
      cancelled = true;
    };
  }, [draftSession, existingPicks, draftSlug]);

  useEffect(() => {
    const key = `${draftSlug}:${draftSession}`;
    if (!isDirty || hydratedRef.current !== key) {
      return;
    }
    void patchConnectedDraft(draftSlug, draftSession, {
      top5: picks,
      awaitingAccount: !isSignedIn,
      scope: cascadeMode ? 'cascade' : 'session',
    });
  }, [cascadeMode, draftSession, isDirty, isSignedIn, picks, draftSlug]);

  // No auto-save here, unlike H2H: picking the 5th driver is where
  // reordering STARTS, not where the interaction ends, and a timer-based
  // save kept firing mid-shuffle and flipping the editor to read-only
  // under the user's finger. Top 5 always saves via the explicit CTA.
  function updatePicks(next: string[]) {
    setIsDirty(true);
    if (picks.length < MAX_TOP5 && next.length === MAX_TOP5) {
      captureAnalyticsEvent('top5_picks_completed', {
        scope: cascadeMode ? 'cascade' : 'session',
      });
    }
    setPicks(next);
  }

  async function handleSave() {
    if (picks.length !== MAX_TOP5 || submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      if (!isSignedIn) {
        await patchConnectedDraft(draftSlug, draftSession, {
          top5: picks,
          awaitingAccount: true,
          scope: cascadeMode ? 'cascade' : 'session',
        });
        await onSubmit(picks, cascadeMode ? undefined : selectedSession);
        onCancel();
        return;
      }
      await onSubmit(picks, cascadeMode ? undefined : selectedSession);
      // Only clear the Top 5 portion of the draft — preserve any in-progress H2H.
      await patchConnectedDraft(draftSlug, draftSession, { top5: [] });
      setIsDirty(false);
      setRestoredDraftAt(null);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast(
        cascadeMode
          ? '🏁 Locked in for the weekend'
          : `Saved ${SESSION_LABELS[selectedSession]} picks`,
        'success',
      );
      onCancel();
    } catch (error) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showToast(
        userFacingMessage(error, 'Your picks weren’t saved. Try again.'),
        'error',
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  async function handleDiscardDraft() {
    await patchConnectedDraft(draftSlug, draftSession, { top5: [] });
    setPicks([...existingPicks]);
    setIsDirty(false);
    setRestoredDraftAt(null);
  }

  // Soft warn if the session lock is < 30 min away when editing
  const lockSoon =
    typeof selectedLockAt === 'number' &&
    !sessionIsLocked &&
    selectedLockAt - Date.now() < 30 * 60 * 1000;

  const canSave = picks.length === MAX_TOP5 && !sessionIsLocked && isDirty;
  // A lock that lands while the editor is open freezes what was saved, not
  // the draft on screen. Showing the draft read-only reads as "these are
  // locked in" when they never reached the server.
  const lostUnsavedChanges = sessionIsLocked && isDirty;
  const shownPicks = sessionIsLocked ? [...existingPicks] : picks;
  const ctaLabel = cascadeMode
    ? 'Save weekend picks'
    : `Save ${SESSION_LABELS_SHORT[selectedSession]} picks`;

  return (
    <View className="mt-1 gap-3.5">
      {restoredDraftAt ? (
        <View className="flex-row items-center justify-between gap-3">
          <Text className="text-muted flex-1 text-xs">
            Draft from {formatDateTime(restoredDraftAt)}
          </Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={6}
            onPress={() => {
              void handleDiscardDraft();
            }}
          >
            <Text className="text-xs font-bold text-accent">Discard</Text>
          </Pressable>
        </View>
      ) : null}

      {lostUnsavedChanges ? (
        <Text className="text-xs text-warning">
          The session locked before your changes were saved. These are your
          saved picks.
        </Text>
      ) : null}

      {lockSoon ? (
        <Text className="text-xs text-warning">
          Heads up: locks soon. Save before the session starts.
        </Text>
      ) : null}

      <DraggableTop5
        action={
          <PrimaryButton
            disabled={!canSave || isSubmitting}
            label={
              isSubmitting
                ? 'Saving…'
                : sessionIsLocked
                  ? 'Session locked'
                  : picks.length !== MAX_TOP5
                    ? `Pick ${MAX_TOP5 - picks.length} more`
                    : ctaLabel
            }
            onPress={() => {
              void handleSave();
            }}
          />
        }
        disabled={sessionIsLocked}
        drivers={drivers}
        onChange={updatePicks}
        onDraggingChange={onDraggingChange}
        picks={shownPicks}
      />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// H2H section
// ─────────────────────────────────────────────────────────────────────────
