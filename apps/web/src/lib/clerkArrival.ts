/**
 * How this page load arrived, as far as Clerk is concerned. Pure: the caller
 * reads the browser (`document.referrer`, `location.search`, the session
 * cookie) and passes plain values, so the decision is testable without a DOM.
 *
 * `AppRuntimeBoundary` in `routes/__root.tsx` runs this once per page load,
 * in its arrival effect.
 */

/** Clerk's redirect handshake hands the session back in `__clerk*` params. */
export function hasClerkCallbackParam(search: string): boolean {
  return Array.from(new URLSearchParams(search).keys()).some((key) =>
    key.startsWith('__clerk'),
  );
}

/** The previous page was Clerk's hosted Account Portal (`*.accounts.dev`). */
export function isClerkAccountsReferrer(referrer: string): boolean {
  if (referrer.length === 0) {
    return false;
  }
  try {
    return new URL(referrer).hostname.endsWith('accounts.dev');
  } catch {
    return false;
  }
}

export type ClerkArrivalInput = {
  /** `document.referrer`. */
  referrer: string;
  /** `window.location.search`. */
  search: string;
  /** The SSR cookie read: the document was rendered signed in. */
  initialSignedIn: boolean;
  /** The live Clerk session cookie read, taken in the browser. */
  hasSessionCookie: boolean;
};

/**
 * - `session-missed`: the browser holds a session the server did not render.
 * - `nothing-to-hand-off`: no handoff is coming; take the curtain down.
 * - `watch-for-session`: a Clerk redirect landed signed out and no cookie yet;
 *   a sign-in may still write one, a sign-out never will.
 */
type ClerkArrivalHandoff =
  | 'session-missed'
  | 'nothing-to-hand-off'
  | 'watch-for-session';

export type ClerkArrival = {
  fromClerk: boolean;
  hasClerkCallback: boolean;
  missedSession: boolean;
  /** The Clerk runtime is needed for this arrival. */
  returningFromClerk: boolean;
  handoff: ClerkArrivalHandoff;
};

export function detectClerkArrival(input: ClerkArrivalInput): ClerkArrival {
  const fromClerk = isClerkAccountsReferrer(input.referrer);
  const hasClerkCallback = hasClerkCallbackParam(input.search);
  const missedSession = !input.initialSignedIn && input.hasSessionCookie;

  let handoff: ClerkArrivalHandoff;
  if (missedSession) {
    handoff = 'session-missed';
  } else if (input.initialSignedIn || !hasClerkCallback) {
    handoff = 'nothing-to-hand-off';
  } else {
    handoff = 'watch-for-session';
  }

  return {
    fromClerk,
    hasClerkCallback,
    missedSession,
    returningFromClerk: fromClerk || hasClerkCallback || missedSession,
    handoff,
  };
}
