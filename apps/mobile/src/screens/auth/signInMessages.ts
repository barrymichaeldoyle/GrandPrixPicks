/** Shown when Clerk has not produced a client, so no button here can work. */
export const NOT_READY_MESSAGE =
  'Sign-in didn’t load. Check your connection and try again.';

/**
 * What to tell a player whose sign-in or sign-up came back unfinished.
 *
 * Clerk answers some attempts with a status instead of a session: a second
 * factor, a new-device check, a field the account still needs. The handlers
 * used to act on `complete` and ignore everything else, so the spinner stopped
 * and the form just sat there; the Google path printed Clerk's raw status.
 * Each status gets a sentence and, where the app cannot finish it, a place
 * that can.
 */
export function unfinishedAuthMessage(
  status: string | null | undefined,
): string {
  switch (status) {
    case 'needs_second_factor':
    case 'needs_client_trust':
      // Reached only when Clerk offers no email code: the screen asks for one
      // itself whenever it can (see `emailCodeSecondFactor`).
      return 'Your account needs an extra security check the app can’t do. Sign in at grandprixpicks.com, then try again here.';
    case 'needs_new_password':
      return 'This account needs a new password. Use "Forgot password?" to set one.';
    case 'missing_requirements':
      return 'Your account needs a few more details. Finish signing up at grandprixpicks.com, then sign in here.';
    default:
      return 'Sign-in didn’t finish. Try again.';
  }
}

/**
 * Whether the player closed the Google or Apple browser themselves, which
 * needs no message. iOS reports it as `cancel`, Android as `dismiss`.
 */
export function closedAuthBrowser(
  result: { type: string } | null | undefined,
): boolean {
  return result?.type === 'cancel' || result?.type === 'dismiss';
}

/** A social sign-up that only lacks the username, which the screen can ask for. */
export function needsUsernameOnly(
  signUp:
    | { status: string | null; missingFields: readonly string[] }
    | null
    | undefined,
): boolean {
  return (
    signUp?.status === 'missing_requirements' &&
    signUp.missingFields.length > 0 &&
    signUp.missingFields.every((field) => field === 'username')
  );
}

export function clerkMessage(err: unknown, fallback: string): string {
  const e = err as {
    errors?: Array<{ longMessage?: string; message?: string; code?: string }>;
    message?: string;
  };
  return (
    e.errors?.[0]?.longMessage ??
    e.errors?.[0]?.message ??
    e.message ??
    fallback
  );
}

export function isAlreadySignedInError(err: unknown): boolean {
  const e = err as {
    errors?: Array<{ code?: string; message?: string }>;
    message?: string;
  };
  const code = e.errors?.[0]?.code ?? '';
  const message = (e.errors?.[0]?.message ?? e.message ?? '').toLowerCase();
  return (
    code === 'session_exists' ||
    code === 'identifier_already_signed_in' ||
    message.includes("you're already signed in") ||
    message.includes('already signed in')
  );
}

/**
 * The email-code factor that finishes a sign-in Clerk left unfinished.
 *
 * Clerk answers a correct password from a device it has not seen with
 * `needs_client_trust` when Client Trust is on, and an account with email
 * two-step answers `needs_second_factor`. Both offer an `email_code` second
 * factor. The app used to stop there with "an extra verification step the app
 * cannot do yet", so every email sign-in on a fresh install failed.
 */
export function emailCodeSecondFactor(
  status: string | null | undefined,
  factors:
    | ReadonlyArray<{
        strategy: string;
        emailAddressId?: string;
        safeIdentifier?: string;
      }>
    | null
    | undefined,
): EmailCodeFactor | null {
  if (status !== 'needs_client_trust' && status !== 'needs_second_factor') {
    return null;
  }
  return emailCodeFirstFactor(factors);
}

type EmailCodeFactor = { emailAddressId: string; safeIdentifier?: string };

/**
 * The emailed code as the way in, instead of a password. Accounts made on the
 * web with an email and a code have no password, so this is the only email
 * sign-in they can use.
 */
export function emailCodeFirstFactor(
  factors:
    | ReadonlyArray<{
        strategy: string;
        emailAddressId?: string;
        safeIdentifier?: string;
      }>
    | null
    | undefined,
): EmailCodeFactor | null {
  const factor = factors?.find(
    (f) => f.strategy === 'email_code' && !!f.emailAddressId,
  );
  return factor?.emailAddressId
    ? {
        emailAddressId: factor.emailAddressId,
        safeIdentifier: factor.safeIdentifier,
      }
    : null;
}

/** Clerk refusing a password because the account was made without one. */
export function accountHasNoPassword(err: unknown): boolean {
  const e = err as { errors?: Array<{ code?: string }> };
  return e?.errors?.[0]?.code === 'strategy_for_user_invalid';
}

/** Quicker than anyone can read and close a system prompt. */
const INSTANT_FAILURE_MS = 1000;

/**
 * Whether iOS refused Sign in with Apple before showing the player anything.
 *
 * With no Apple Account on the device, iOS shows its own prompt and returns
 * `ERR_REQUEST_UNKNOWN` once it is closed: that player has been told why. An
 * iPad on 27.3.1 got the same code 97ms after the tap, too fast for any
 * prompt, and a retry would only repeat it. The browser flow still works there.
 */
export function appleFailedInstantly(err: unknown, elapsedMs: number): boolean {
  const code = (err as { code?: unknown } | null | undefined)?.code;
  return code === 'ERR_REQUEST_UNKNOWN' && elapsedMs < INSTANT_FAILURE_MS;
}

/**
 * A short, non-personal reason for an `auth_failed` event.
 *
 * The event used to carry only the method, so eleven failed sign-ins on build
 * 20 could not be told apart: a wrong password, a new-device check and a
 * missing Apple Account all looked the same. Clerk's error code, or the
 * native module's (`ERR_REQUEST_CANCELED` and the like), says which. Never the
 * message: it can repeat what the player typed.
 */
export function authFailureReason(err: unknown): string {
  const e = err as { errors?: Array<{ code?: unknown }>; code?: unknown };
  const code = e?.errors?.[0]?.code ?? e?.code;
  if (typeof code === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(code)) {
    return code;
  }
  return err instanceof Error ? `error_${err.name}`.slice(0, 64) : 'unknown';
}
