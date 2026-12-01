import { useAuth, useClerk } from '@clerk/react';
import { useEffect, useRef } from 'react';

import { publishClerk, type HeadlessClerk } from '@/lib/emailCodeAuth';
import { reportSignInOpened, reportSignInTimeout } from '@/lib/signInFunnel';

import { AppClerkProvider } from './provider';
import { signInOptions } from './signInOptions';

/**
 * Clerk mounted beside the page rather than around it.
 *
 * The landing page renders without Clerk so its first paint costs nothing, and
 * the old way of activating it — swapping the whole app onto an authenticated
 * provider tree — unmounted and remounted every node of the page underneath the
 * visitor at the exact moment they were waiting on a modal. Clerk portals its
 * modal to `document.body`, so none of that re-parenting bought anything: this
 * renders no DOM of its own and the page behind it is never touched.
 *
 * Mounting is also split from opening. `open` stays false while the provider
 * boots on an intent signal (hover, focus, touch), so the remote scripts and
 * the two client API calls are already done by the time the click arrives.
 */
export function ClerkSignInOverlay({
  open,
  onOpened,
  onSignedIn,
  onNoSession,
}: {
  open: boolean;
  /** The modal is on screen. Releases the trigger's pending state. */
  onOpened: () => void;
  onSignedIn: () => void;
  /** Clerk has loaded and holds no session for this browser. */
  onNoSession: () => void;
}) {
  return (
    <AppClerkProvider darkMode={true}>
      <SignInModalController
        open={open}
        onOpened={onOpened}
        onSignedIn={onSignedIn}
        onNoSession={onNoSession}
      />
    </AppClerkProvider>
  );
}

function SignInModalController({
  open,
  onOpened,
  onSignedIn,
  onNoSession,
}: {
  open: boolean;
  onOpened: () => void;
  onSignedIn: () => void;
  onNoSession: () => void;
}) {
  const clerk = useClerk();
  const { isLoaded, isSignedIn } = useAuth();
  const hasOpenedRef = useRef(false);

  // Hands the loaded instance to the email-and-code save, which runs on routes
  // that may not import Clerk (`lib/emailCodeAuth.ts`).
  useEffect(() => {
    if (isLoaded) {
      publishClerk(clerk as unknown as HeadlessClerk);
    }
  }, [clerk, isLoaded]);

  useEffect(() => {
    if (!open || !isLoaded || hasOpenedRef.current) {
      return;
    }
    hasOpenedRef.current = true;

    let settled = false;
    function release() {
      if (settled) {
        return;
      }
      settled = true;
      onOpened();
    }
    // The same three events `ClerkHeaderUser` sends. Without them the modal
    // was unmeasured on exactly the pages signed-out visitors use: this
    // overlay is the only way it opens on the landing page and the write-ups.
    function releaseWhenModalExists() {
      if (!settled && document.querySelector('.cl-modalBackdrop')) {
        reportSignInOpened(() => Boolean(clerk.user));
        release();
      }
    }

    const observer = new MutationObserver(releaseWhenModalExists);
    observer.observe(document.body, { childList: true, subtree: true });
    clerk.openSignIn(signInOptions());
    releaseWhenModalExists();
    // Never strand the trigger in its pending state if Clerk fails to build a
    // modal. A normal second click can retry after this safety release.
    const timeout = window.setTimeout(() => {
      if (!settled) {
        reportSignInTimeout();
      }
      release();
    }, 4_500);

    return () => {
      observer.disconnect();
      window.clearTimeout(timeout);
    };
  }, [clerk, isLoaded, onOpened, open]);

  useEffect(() => {
    if (isSignedIn) {
      onSignedIn();
    }
  }, [isSignedIn, onSignedIn]);

  // Once per mount: a sign-in that follows turns `isSignedIn` true, and a
  // later sign-out is reported by the authenticated runtime, not from here.
  const reportedNoSessionRef = useRef(false);
  useEffect(() => {
    if (isLoaded && isSignedIn === false && !reportedNoSessionRef.current) {
      reportedNoSessionRef.current = true;
      onNoSession();
    }
  }, [isLoaded, isSignedIn, onNoSession]);

  return null;
}
