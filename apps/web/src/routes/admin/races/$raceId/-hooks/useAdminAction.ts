import { useEffect, useRef, useState } from 'react';

import type { SessionType } from '@/lib/sessions';

/**
 * Pending state for one admin button (or a pair that share a spinner, like
 * call off / restore). `run` raises the flag, awaits the task, hands a
 * rejection to `onError` and always lowers the flag again.
 */
export function useAdminAction() {
  const [isPending, setIsPending] = useState(false);

  async function run(
    task: () => Promise<unknown>,
    { onError }: { onError?: (error: unknown) => void } = {},
  ) {
    setIsPending(true);
    try {
      await task();
    } catch (error) {
      onError?.(error);
    } finally {
      setIsPending(false);
    }
  }

  return { isPending, run };
}

/** An outcome, labelled with the session the request was made for. */
export type SessionOutcome<Outcome> = Outcome & { sessionType: SessionType };

/**
 * An admin action whose answer belongs to one session of the weekend.
 *
 * The admin can switch session tab while the request is in flight. The
 * outcome is still stored, labelled with the session it was asked for, but
 * `outcome` only returns it while that session is selected, so one session's
 * answer never shows under another's heading. `applyIfStillSelected` runs only
 * when the admin is still on the session after the await: it is for side
 * effects on the form, which must never land on a different session. Pending
 * is lowered either way.
 */
export function useSessionAction<Outcome extends object>(
  selectedSession: SessionType,
) {
  const action = useAdminAction();
  const [lastOutcome, setLastOutcome] =
    useState<SessionOutcome<Outcome> | null>(null);
  // Read after the await, to tell whether the admin is still on the session
  // the request was made for.
  const selectedSessionRef = useRef(selectedSession);
  useEffect(() => {
    selectedSessionRef.current = selectedSession;
  }, [selectedSession]);

  async function run({
    perform,
    toFailure,
    applyIfStillSelected,
  }: {
    perform: (sessionType: SessionType) => Promise<Outcome>;
    /** Turns a rejection into the outcome shown for the session. */
    toFailure: (error: unknown) => Outcome;
    applyIfStillSelected?: (outcome: Outcome) => void;
  }) {
    const sessionType = selectedSession;
    setLastOutcome(null);
    await action.run(
      async () => {
        const outcome = await perform(sessionType);
        setLastOutcome({ sessionType, ...outcome });
        if (
          applyIfStillSelected &&
          selectedSessionRef.current === sessionType
        ) {
          applyIfStillSelected(outcome);
        }
      },
      {
        onError: (error) => {
          setLastOutcome({ sessionType, ...toFailure(error) });
        },
      },
    );
  }

  const outcome =
    lastOutcome && lastOutcome.sessionType === selectedSession
      ? lastOutcome
      : null;

  return { isPending: action.isPending, outcome, run };
}
