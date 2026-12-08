import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { captureAnalyticsEvent } from '@/lib/analytics';

type EventProperties = NonNullable<Parameters<typeof captureAnalyticsEvent>[1]>;
import { clearPendingSubmit, hasPendingSubmit } from '@/lib/predictionDrafts';

export type SubmitStatus = 'idle' | 'success' | 'error';

/**
 * The save lifecycle a picks form shares: the submitting / status / error
 * triple, the try-before-signup handoff (a signed-out save leaves a pending
 * flag on the draft, and the form submits it once Convex auth lands), the
 * landing funnel's `landing_auth_completed` event, and the part of the
 * auto-save gate that follows from all of that.
 */
export function useSubmitLifecycle({
  draftKey,
  isAuthenticated,
  hasHydratedDraft,
  canSubmit,
  recheckOn,
  submitAfterSignIn,
  waitForPendingDraftKey,
  authCompletedEvent,
}: {
  draftKey: string;
  /** Convex-level auth, so the submit never races token propagation. */
  isAuthenticated: boolean;
  hasHydratedDraft: boolean;
  /** The picks are complete and nothing blocks saving them. */
  canSubmit: boolean;
  /** Re-checks the pending flag whenever this changes (e.g. the picks). */
  recheckOn?: unknown;
  /** Fires at most once, when a pending save can go. Always the latest. */
  submitAfterSignIn: () => void;
  /**
   * Stand down while this other draft is also waiting on the same sign-in.
   *
   * For the H2H form, with the Top 5 key: `submitH2HPredictions` refuses a card
   * from someone with no Top 5 for the race, which is exactly the state a
   * brand new player is in, and clearing the intent flag before submitting is
   * what would make that unrecoverable. `PendingPickSubmitter` is mounted
   * app-wide, snapshots both keys at sign-in and submits them in order.
   */
  waitForPendingDraftKey?: string;
  /** Properties for `landing_auth_completed`; null when not on the landing. */
  authCompletedEvent?: EventProperties | null;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const autoSubmitFiredRef = useRef(false);
  const authCompletedCapturedRef = useRef(false);

  const captureAuthCompleted = useEffectEvent(() => {
    if (authCompletedEvent) {
      captureAnalyticsEvent('landing_auth_completed', authCompletedEvent);
    }
  });
  // A string, so a fresh properties object each render is not a change.
  const authCompletedKey = authCompletedEvent
    ? JSON.stringify(authCompletedEvent)
    : null;
  useEffect(() => {
    if (
      authCompletedKey !== null &&
      isAuthenticated &&
      hasPendingSubmit(draftKey) &&
      !authCompletedCapturedRef.current
    ) {
      authCompletedCapturedRef.current = true;
      captureAuthCompleted();
    }
  }, [authCompletedKey, draftKey, isAuthenticated]);

  const fireSubmitAfterSignIn = useEffectEvent(submitAfterSignIn);
  useEffect(() => {
    if (
      !isAuthenticated ||
      !hasHydratedDraft ||
      autoSubmitFiredRef.current ||
      !hasPendingSubmit(draftKey) ||
      !canSubmit ||
      isSubmitting
    ) {
      return;
    }
    if (waitForPendingDraftKey && hasPendingSubmit(waitForPendingDraftKey)) {
      return;
    }
    // The ref guard keeps this to at most one save after auth.
    autoSubmitFiredRef.current = true;
    clearPendingSubmit(draftKey);
    fireSubmitAfterSignIn();
  }, [
    isAuthenticated,
    hasHydratedDraft,
    draftKey,
    canSubmit,
    isSubmitting,
    waitForPendingDraftKey,
    recheckOn,
  ]);

  /**
   * The shared half of the auto-save gate: signed in (completing a set must
   * never open sign-in by surprise), hydrated, not already handed to the
   * sign-in drain, not mid-save, and not after a failure (that falls back to
   * the manual button rather than retrying on a loop the player cannot see).
   */
  const autoSaveAllowed =
    isAuthenticated &&
    hasHydratedDraft &&
    !autoSubmitFiredRef.current &&
    !hasPendingSubmit(draftKey) &&
    !isSubmitting &&
    submitStatus !== 'error';

  return {
    isSubmitting,
    submitStatus,
    errorMessage,
    autoSaveAllowed,
    /** A visible save starts: spinner on, previous outcome cleared. */
    startSubmit() {
      setIsSubmitting(true);
      setSubmitStatus('idle');
      setErrorMessage('');
    },
    finishSubmit() {
      setIsSubmitting(false);
    },
    succeed() {
      setSubmitStatus('success');
    },
    fail(message: string) {
      setSubmitStatus('error');
      setErrorMessage(message);
    },
    /** The picks changed, so the last outcome no longer describes them. */
    markEdited() {
      setSubmitStatus('idle');
    },
    /** Back to a clean slate, e.g. when a draft is discarded. */
    reset() {
      setSubmitStatus('idle');
      setErrorMessage('');
    },
  };
}
