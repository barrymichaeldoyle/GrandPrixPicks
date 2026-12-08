/**
 * The sign-in lifecycle flags `AppRuntimeBoundary` (`routes/__root.tsx`) keeps
 * for one page: whether Clerk is needed, warm, open, and whether a session has
 * arrived that the server did not render.
 *
 * Every flag starts `false`, on the server and the client alike, so SSR and
 * hydration agree. Only client-side events raise them.
 */

export type AuthLifecycleState = {
  /** A Clerk redirect landed back on this page; the handshake needs the runtime. */
  returningFromClerk: boolean;
  /** The browser holds a session this document was not rendered with. */
  sessionMissedByServer: boolean;
  /** The modal reported a session, so the page becomes the signed-in app. */
  signedInViaModal: boolean;
  /** Provider mounted but idle: pays the Clerk boot cost before the click. */
  runtimeWarm: boolean;
  signInOpen: boolean;
  /** The email-and-code save is open (Clerk-free routes only). */
  emailSaveOpen: boolean;
  /** Clicked, modal not on screen yet. Drives the button's own pending state. */
  signInPending: boolean;
};

export type AuthLifecycleAction =
  | { type: 'RETURNING_FROM_CLERK' }
  | { type: 'SESSION_MISSED_BY_SERVER' }
  | { type: 'SIGNED_IN_VIA_MODAL' }
  | { type: 'RUNTIME_WARMED' }
  | { type: 'SIGN_IN_PENDING' }
  | { type: 'SIGN_IN_OPEN' }
  | { type: 'SIGN_IN_OPENED' }
  | { type: 'EMAIL_SAVE_OPEN' }
  | { type: 'EMAIL_SAVE_CLOSE' }
  /**
   * Back to the anonymous runtime after a sign-out. Leaves `emailSaveOpen`
   * alone: that dialog closes itself.
   */
  | { type: 'SIGN_OUT_RESET' };

export const INITIAL_AUTH_LIFECYCLE: AuthLifecycleState = {
  returningFromClerk: false,
  sessionMissedByServer: false,
  signedInViaModal: false,
  runtimeWarm: false,
  signInOpen: false,
  emailSaveOpen: false,
  signInPending: false,
};

/**
 * Returns `state` itself when nothing changes, so a repeated action (a hover
 * that warms an already warm runtime) does not re-render, as `useState` with
 * an unchanged value would not.
 */
function patch(
  state: AuthLifecycleState,
  changes: Partial<AuthLifecycleState>,
): AuthLifecycleState {
  for (const key of Object.keys(changes) as (keyof AuthLifecycleState)[]) {
    if (state[key] !== changes[key]) {
      return { ...state, ...changes };
    }
  }
  return state;
}

export function authLifecycleReducer(
  state: AuthLifecycleState,
  action: AuthLifecycleAction,
): AuthLifecycleState {
  switch (action.type) {
    case 'RETURNING_FROM_CLERK':
      return patch(state, { returningFromClerk: true });
    case 'SESSION_MISSED_BY_SERVER':
      return patch(state, { sessionMissedByServer: true });
    case 'SIGNED_IN_VIA_MODAL':
      return patch(state, { signedInViaModal: true });
    case 'RUNTIME_WARMED':
      return patch(state, { runtimeWarm: true });
    case 'SIGN_IN_PENDING':
      return patch(state, { signInPending: true });
    case 'SIGN_IN_OPEN':
      return patch(state, { signInOpen: true });
    case 'SIGN_IN_OPENED':
      return patch(state, { signInPending: false });
    case 'EMAIL_SAVE_OPEN':
      return patch(state, { emailSaveOpen: true });
    case 'EMAIL_SAVE_CLOSE':
      return patch(state, { emailSaveOpen: false });
    case 'SIGN_OUT_RESET':
      return patch(state, {
        signedInViaModal: false,
        returningFromClerk: false,
        sessionMissedByServer: false,
        signInOpen: false,
        signInPending: false,
        runtimeWarm: false,
      });
    default: {
      const unhandled: never = action;
      return unhandled;
    }
  }
}
