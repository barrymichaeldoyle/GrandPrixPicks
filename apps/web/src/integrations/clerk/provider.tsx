import { ClerkProvider, useAuth, useClerk } from '@clerk/tanstack-react-start';
import { dark } from '@clerk/ui/themes';
import { useEffect, type PropsWithChildren } from 'react';

import { HEADER_NAV_TAB_CLASS } from '@/components/headerNavTabStyles';
import { watchClerkDialogNames } from './clerkDialogName';
import { useInitialAuth } from './initial-auth';
import {
  deriveViewerSession,
  ViewerSessionProvider,
} from './viewer-session-context';

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
if (!PUBLISHABLE_KEY) {
  throw new Error('Add your Clerk Publishable Key to the .env.local file');
}

interface AppClerkProviderProps extends PropsWithChildren {
  /** When true, Clerk components use the dark theme. */
  darkMode?: boolean;
  /**
   * A sign-in has already happened on this page load, so treat the viewer as
   * signed in until Clerk's own boot catches up. See
   * {@link ClerkViewerSessionBridge}.
   */
  assumeSignedIn?: boolean;
}

const clerkElements = {
  // The sign-in card and account window: the night panel, its yellow pressed
  // button and its plain fields. Clerk's stylesheet is unlayered, so every
  // class that restyles one of its parts needs `!`.
  modalBackdrop: '!bg-ink/80 !backdrop-blur-none',
  cardBox:
    '!rounded-2xl !border-(length:--outline-base) !border-ink !shadow-none',
  card: '!rounded-none !border-0 !shadow-none',
  headerTitle: '!text-2xl !font-black !tracking-tight !text-text',
  formButtonPrimary:
    '!min-h-13 !rounded-lg !border-4 !border-solid !border-ink !bg-(--button-accent) !pb-1.5 !text-lg !font-black !text-ink !shadow-[inset_0_-6px_0_var(--button-accent-shadow)] hover:!bg-(--button-accent-hover)',
  formFieldInput:
    '!min-h-11 !rounded-md !border-2 !border-solid !border-border-strong !bg-surface-sunken !text-base !shadow-none',
  socialButtonsBlockButton:
    '!min-h-11 !rounded-md !border-2 !border-solid !border-ink !bg-row !font-bold !shadow-none',
  // The only UserButton in the app is the header's account tab, so its trigger
  // wears the shared nav-tab chrome: avatar over a "Me" label with a caret,
  // flush with Home and Notifications. Clerk owns the trigger's markup, so the
  // label itself is a pseudo-element (`.gpp-header-me-tab` in styles.css) and
  // Clerk's own round-avatar sizing has to be overridden with `!`.
  // The open state gets a background rather than the accent underline: the
  // underline means "this is the page you are on", and an open menu is a
  // transient state, not a navigation. Borrowing the stripe would claim you had
  // left Home the moment you opened the menu.
  //
  // Keyed off `aria-expanded`, not `data-[state=open]` — Clerk marks the open
  // trigger with `data-open` / `aria-expanded` / a `cl-open` class, so the
  // `data-[state=open]:` rules this replaced never matched anything.
  userButtonTrigger: `${HEADER_NAV_TAB_CLASS} gpp-header-me-tab !w-auto !rounded-none !bg-transparent !p-0 !px-2 sm:!px-3 aria-expanded:!bg-surface aria-expanded:!text-text`,
  userButtonBox: 'contents',
  userButtonAvatarBox: 'ring-0 !h-6 !w-6',
  userButtonPopoverRootBox: 'z-[120]',
  userButtonPopoverCard:
    '!overflow-hidden !rounded-xl !border-(length:--outline-base) !border-solid !border-ink !bg-panel-deep !text-text !shadow-none',
  userButtonPopoverMain: 'bg-transparent',
  userButtonPopoverFooter: '!border-t-2 !border-ink !bg-panel-deep',
  userButtonPopoverActions: '!border-ink bg-transparent',
  userButtonPopoverActionButton:
    'rounded-none text-text-muted transition-colors hover:bg-surface-muted/55 hover:text-text focus:bg-surface-muted/55 focus:text-text',
  userButtonPopoverCustomItemButton:
    'rounded-none text-text-muted transition-colors hover:bg-surface-muted/55 hover:text-text focus:bg-surface-muted/55 focus:text-text',
  userButtonPopoverActionButtonIconBox: 'text-accent',
  userButtonPopoverCustomItemButtonIconBox: 'text-accent',
  userButtonPopoverActionItemButtonIcon: 'text-accent',
  userButtonPopoverActionButton__signOut:
    'text-text-muted hover:bg-error/10 hover:text-error focus:bg-error/10 focus:text-error',
  userButtonPopoverActionButtonIconBox__signOut: 'text-error',
  userPreviewMainIdentifier: 'text-text',
  userPreviewMainIdentifierText: 'font-semibold text-text',
  userPreviewSecondaryIdentifier: 'text-text-muted',
  badge:
    '!rounded-sm !border !border-border-strong !bg-surface-muted !px-2 !py-0.5 !text-xs !font-semibold !text-text',
  badge__primary: '!border-accent !bg-accent !text-page',
  badge__actionRequired: '!border-warning !bg-warning !text-page',
  activeDevice:
    '!rounded-none !border-0 !bg-transparent !text-text !shadow-none',
  activeDeviceListItem:
    '!rounded-none !border-0 !bg-transparent !text-text !shadow-none',
  activeDeviceIcon: '!text-text-muted',
  notificationBadge: 'border border-error/45 bg-error-muted text-error',
};

export function AppClerkProvider({
  children,
  darkMode = false,
  assumeSignedIn = false,
}: AppClerkProviderProps) {
  return (
    <ClerkProvider
      publishableKey={PUBLISHABLE_KEY}
      afterSignOutUrl="/"
      appearance={{
        theme: darkMode ? dark : undefined,
        variables: {
          colorPrimary: 'var(--accent)',
          colorPrimaryForeground: 'var(--text-on-accent)',
          colorDanger: 'var(--error)',
          colorSuccess: 'var(--success)',
          colorWarning: 'var(--warning)',
          colorBackground: 'rgb(var(--panel-deep-rgb))',
          colorForeground: 'var(--text)',
          colorMuted: 'var(--surface)',
          colorMutedForeground: 'var(--text-muted)',
          colorBorder: 'var(--border)',
          colorInput: 'var(--surface-sunken)',
          colorInputForeground: 'var(--text)',
          colorRing: 'var(--accent)',
          colorShadow: '#000000',
          fontFamily: 'var(--font-ui)',
          fontFamilyButtons: 'var(--font-ui)',
        },
        elements: clerkElements,
      }}
      localization={{
        userButton: {
          // Clerk's default is "Manage account", which is indistinguishable
          // from our own Settings page. This row is specifically the things
          // Settings does not cover: email, password, 2FA, devices, deletion.
          action__manageAccount: 'Login & security',
        },
        userProfile: {
          deletePage: {
            messageLine1:
              'Deleting your account will permanently remove all your data, including your predictions, scores, and profile.',
          },
        },
      }}
    >
      <ClerkViewerSessionBridge assumeSignedIn={assumeSignedIn}>
        {children}
      </ClerkViewerSessionBridge>
    </ClerkProvider>
  );
}

/**
 * `assumeSignedIn` covers the one case the SSR signal cannot: signing in from a
 * page that was server-rendered signed *out*. Activating the authenticated
 * runtime swaps the provider tree, so this bridge mounts fresh with
 * `initialAuth.isSignedIn` still
 * reporting the (now stale) signed-out SSR answer. Without the override the app
 * renders its logged-out self for a beat before Clerk finishes booting, which is
 * exactly the landing-page flash the curtain is there to hide.
 */
function ClerkViewerSessionBridge({
  children,
  assumeSignedIn,
}: PropsWithChildren<{ assumeSignedIn: boolean }>) {
  const { isLoaded, isSignedIn: clientSignedIn } = useAuth();
  const clerk = useClerk();
  const initialAuth = useInitialAuth();

  useEffect(() => watchClerkDialogNames(), []);

  return (
    <ViewerSessionProvider
      value={deriveViewerSession({
        isLoaded,
        clientSignedIn,
        initialSignedIn: initialAuth.isSignedIn || assumeSignedIn,
        clientLoaded: clerk.loaded,
      })}
    >
      {children}
    </ViewerSessionProvider>
  );
}
