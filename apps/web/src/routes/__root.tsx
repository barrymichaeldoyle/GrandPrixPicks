import { TanStackDevtools } from '@tanstack/react-devtools';
import type { QueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  retainSearchParams,
  HeadContent,
  Scripts,
  useLocation,
  useRouter,
} from '@tanstack/react-router';
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools';
import { ConvexProviderWithAuth } from 'convex/react';
import { Loader2 } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import {
  lazy,
  startTransition,
  Suspense,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';

import { api } from '@convex-generated/api';

import { AppMotionProvider } from '@/components/AppMotionProvider';
import { NotFoundPage } from '@/components/error/NotFoundPage';
import { ErrorBoundary } from '@/components/error/ErrorBoundary';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { MobileTabBar } from '@/components/MobileTabBar';
import { NavigationProgress } from '@/components/NavigationProgress';
import { PendingPickSubmitter } from '@/components/PendingPickSubmitter';
import {
  AuthCurtainHost,
  reportPrePaintCurtainTimeout,
  useAuthCurtain,
} from '@/integrations/clerk/auth-curtain';
import {
  InitialAuthProvider,
  type InitialAuth,
} from '@/integrations/clerk/initial-auth';
import { loadInitialAuth } from '@/integrations/clerk/load-initial-auth';
import { loadSsrUnitSystem } from '@/lib/ssrUnitSystem';
import { UnitSystemProvider } from '@/lib/useUnitSystem';
import type { UnitSystem } from '@grandprixpicks/shared/units';
import { isClerkFreeRoute } from '@/integrations/clerk/clerk-free-routes';
import { preloadClerkRuntime } from '@/integrations/clerk/preload';
import {
  APP_SHELL_ATTRIBUTE,
  AUTH_HANDOFF_ATTRIBUTE,
  PRE_PAINT_CURTAIN_CSS,
  prePaintCurtainScript,
} from '@/integrations/clerk/pre-paint-curtain';
import {
  expireForeignClerkSessionCookies,
  hasClerkSessionCookie,
  isClerkSessionCookieAbsent,
} from '@/integrations/clerk/session-cookie';
import { useSsrViewerDataMissing } from '@/integrations/clerk/ssr-viewer-data';
import { useLoadingPhrase } from '@/lib/loadingPhrases';
import { ServerNowProvider } from '@/lib/testing/now';
import {
  ClerkRuntimeControlProvider,
  useClerkRuntimeControl,
} from '@/integrations/clerk/runtime-control';
import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { ViewerSessionProvider } from '@/integrations/clerk/viewer-session-context';
import { convex } from '@/integrations/convex/client';
import { AppConvexQueryCache } from '@/integrations/convex/queryCache';
import TanStackQueryDevtools from '@/integrations/tanstack-query/devtools';
import {
  authLifecycleReducer,
  INITIAL_AUTH_LIFECYCLE,
} from '@/lib/authLifecycle';
import { detectClerkArrival, hasClerkCallbackParam } from '@/lib/clerkArrival';
import { clerkFrontendApiOrigin } from '@/lib/clerkOrigin';
import { deferUntilAfterLoad } from '@/lib/deferUntilAfterLoad';
import { captureAnalyticsEvent } from '@/lib/analytics';
import {
  clearReturningPlayerHint,
  hasReturningPlayerHint,
} from '@/lib/returningPlayerHint';
import { markSignInRequested } from '@/lib/signInFunnel';
import { useInAppView } from '@/hooks/useInAppView';
import { isBareRoute } from '@/lib/bareRoutes';
import { showsGlobalFooter } from '@/lib/globalFooter';
import { upcomingSeason } from '@/lib/nextSeason';
import { seasonPicksPhase } from '@grandprixpicks/shared/startLights';
import { isNotificationArrival } from '@/lib/notificationArrival';
import { setDefaultPageCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { routeQuery } from '@/lib/routeQuery';
import { CURRENT_SEASON, siteConfig } from '@/lib/site';
import { STALE_ENTRY_RELOAD_SCRIPT } from '@/lib/staleEntryReload';
import appCss from '@/styles.css?url';

// The offline banner renders nothing until connectivity has been lost for 3s.
// Keep its connection observer and icon out of the initial client entry.
const OfflineBanner = lazy(() =>
  import('@/components/OfflineBanner').then((module) => ({
    default: module.OfflineBanner,
  })),
);
const DeferredShellFeatures = lazy(() =>
  import('@/components/DeferredGlobalFeatures').then((module) => ({
    default: module.DeferredShellFeatures,
  })),
);
const DeferredPredictionBanner = lazy(() =>
  import('@/integrations/clerk/runtime-bundle').then((module) => ({
    default: module.DeferredPredictionBanner,
  })),
);
const UnreadTabIndicator = lazy(() =>
  import('@/integrations/clerk/runtime-bundle').then((module) => ({
    default: module.UnreadTabIndicator,
  })),
);
const AuthenticatedAppRuntime = lazy(() =>
  import('@/integrations/clerk/runtime-bundle').then((module) => ({
    default: module.AuthenticatedAppRuntime,
  })),
);
const EmailSaveDialog = lazy(() =>
  import('@/components/EmailSaveDialog').then((module) => ({
    default: module.EmailSaveDialog,
  })),
);
const ClerkSignInOverlay = lazy(() =>
  import('@/integrations/clerk/runtime-bundle').then((module) => ({
    default: module.ClerkSignInOverlay,
  })),
);

interface MyRouterContext {
  queryClient: QueryClient;
}

type RootLoaderData = {
  initialAuth: InitialAuth;
  /** Units for the server render; see `resolveServerUnitSystem`. */
  units: UnitSystem;
  weekendRace: { slug: string } | null;
  /** When this document was rendered; seeds every clock for hydration. */
  serverNow: number;
};

async function loadWeekendRace(
  queryClient: QueryClient,
): Promise<RootLoaderData['weekendRace']> {
  try {
    const race = await queryClient.ensureQueryData(
      routeQuery(api.races.getQuickPickRace, {}),
    );
    return race ? { slug: race.slug } : null;
  } catch {
    // A Convex blip must not 500 every page on the site.
    return null;
  }
}

/**
 * How long after a Clerk redirect the session cookie may still show up and
 * count as this arrival's. Long enough for the SDK to finish booting on a
 * phone, short enough that a curtain never lands on top of a page the visitor
 * has already started reading.
 */
const SESSION_ARRIVAL_WINDOW_MS = 1_200;

/**
 * Warmed at document parse so the first Sign in click does not open with a DNS
 * lookup and a TLS handshake. Clerk is deliberately absent from the landing
 * page's first paint, which makes its origin completely cold at the exact
 * moment the visitor is waiting on it.
 */
const CLERK_ORIGIN = clerkFrontendApiOrigin(
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

/**
 * How hard to warm Clerk's origin, decided by whether the server already knows
 * this visitor is signed in.
 *
 * A signed-in document mounts Clerk during hydration, so the request is a
 * certainty and `preconnect` is paid back in full. A signed-out document may
 * never touch Clerk at all: most visitors read the landing page and leave, and
 * a speculative socket costs them a DNS lookup, a TCP handshake and a TLS
 * negotiation to a third origin during the exact window the fonts and the app
 * chunk are competing for bandwidth. Chrome then closes it unused after ~10s,
 * which is what Lighthouse reports as an unused preconnect.
 *
 * So signed-out visitors get `dns-prefetch` only: it resolves the name without
 * opening anything, which is the half of the cold-start cost worth paying up
 * front. The other half is covered by `useClerkWarmHandlers`, which upgrades to
 * a real connection on pointerenter / focus / touchstart — all of which fire
 * before the click that needs it.
 */
function clerkOriginHints(isSignedIn: boolean) {
  if (!CLERK_ORIGIN) {
    return [];
  }
  return isSignedIn
    ? [
        {
          rel: 'preconnect',
          href: CLERK_ORIGIN,
          crossOrigin: 'anonymous' as const,
        },
        { rel: 'dns-prefetch', href: CLERK_ORIGIN },
      ]
    : [{ rel: 'dns-prefetch', href: CLERK_ORIGIN }];
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  // In-app view (`isInAppView`): keep `?app=1` on every link the page
  // follows, or the first tap inside the app's browser brings back the full
  // site. The router parses `1` as a number.
  validateSearch: (search: Record<string, unknown>): { app?: 1 } =>
    search.app === 1 || search.app === '1' ? { app: 1 } : {},
  search: { middlewares: [retainSearchParams(['app'])] },
  // `loaderData` is undefined while the root loader is still in flight, which
  // is the signed-out shape anyway: the cheaper hint is the safe default.
  head: ({
    loaderData,
    match,
  }: {
    loaderData?: RootLoaderData;
    match: { search: { app?: 1 } };
  }) => ({
    meta: [
      { charSet: 'utf-8' },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      { title: siteConfig.title },
      { name: 'description', content: siteConfig.description },
      { name: 'theme-color', content: siteConfig.themeColor },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-title', content: 'GP Picks' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'black' },
      // Smart App Banner: Safari on iPhone and iPad draws its own "View in App
      // Store" / "Open" strip above the page. Safari ignores it everywhere
      // else. Left out of the in-app view, which is already inside the app.
      ...(match.search.app === 1
        ? []
        : [
            {
              name: 'apple-itunes-app',
              content: `app-id=${siteConfig.apps.ios.appStoreId}`,
            },
          ]),
      {
        name: 'impact-site-verification',
        value: 'ca925316-4b05-4163-b426-9c17e386389a',
      },

      // Open Graph / Twitter Card
      // NOTE: og:title, og:description, og:image (and twitter: equivalents)
      // are set per-route, not here. HeadContent renders all matched routes'
      // meta without dedup, so values here would shadow child overrides.
      // og:url, twitter:url, and canonical are set per-route so each page
      // has its own canonical URL. Do NOT add them here — HeadContent merges
      // all matched route head() results without dedup.
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: siteConfig.title },
      {
        property: 'og:image:alt',
        content: `Grand Prix Picks: make F1 predictions and climb the ${CURRENT_SEASON} leaderboard.`,
      },
      { name: 'twitter:card', content: 'summary_large_image' },
      {
        name: 'twitter:image:alt',
        content: `Grand Prix Picks: make F1 predictions and climb the ${CURRENT_SEASON} leaderboard.`,
      },
      { name: 'twitter:site', content: siteConfig.social.x.handle },
    ],
    links: [
      ...clerkOriginHints(loaderData?.initialAuth.isSignedIn ?? false),
      // Only the faces that paint above the fold get preloaded, because a face
      // discovered from @font-face sits three hops deep (document → CSS →
      // font) and swaps in ~1.4s on a cold mobile load. Above the fold that is
      // Archivo for all UI text, Plex Mono 400 for the countdown and driver
      // codes (the countdown asks for 300, and with no 300 face CSS matching
      // resolves it up to 400), and Plex Mono 600 for the position badges.
      // Plex Mono 500 is points-only, which is always below the fold, so it
      // loads on demand.
      {
        rel: 'preload',
        href: '/fonts/archivo-latin-var.woff2',
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'preload',
        href: '/fonts/ibm-plex-mono-400-latin.woff2',
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'preload',
        href: '/fonts/ibm-plex-mono-600-latin.woff2',
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      { rel: 'stylesheet', href: appCss },
      {
        rel: 'icon',
        type: 'image/png',
        sizes: '32x32',
        href: '/favicon-32x32.png?v=20260729',
      },
      {
        rel: 'icon',
        type: 'image/png',
        sizes: '16x16',
        href: '/favicon-16x16.png?v=20260729',
      },
      {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/apple-touch-icon.png?v=20260729',
      },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg?v=20260729' },
      { rel: 'manifest', href: '/manifest.json?v=20260829' },
      // canonical link is set per-route — do NOT add a global one here
    ],
  }),

  // Runs before any loader, so a page that sets its own Cache-Control
  // overrides this default rather than racing it.
  beforeLoad: async () => {
    await setDefaultPageCacheHeaders();
  },

  // Resolve the viewer's signed-in/out state on the server (edge-safe Clerk
  // backend) so the header renders the correct nav on the first paint.
  //
  // The current weekend goes in the same payload because the footer preview
  // has to be in the SSR HTML: a client-only Convex read would leave crawlers
  // (and `check:orphans`) looking at a page whose loudest chrome link never
  // made it into the document. Both halves swallow failure, so a Convex blip
  // or a dropped auth request cannot take down every route on the site.
  loader: async ({ context }): Promise<RootLoaderData> => {
    const [initialAuth, weekendRace, units] = await Promise.all([
      loadInitialAuth(),
      loadWeekendRace(context.queryClient),
      loadSsrUnitSystem(),
    ]);
    return { initialAuth, weekendRace, units, serverNow: Date.now() };
  },

  notFoundComponent: NotFoundPage,
  shellComponent: RootDocument,
});

function RootDocument({ children }: PropsWithChildren) {
  const { initialAuth, serverNow, units } = Route.useLoaderData();
  const pathname = useLocation({ select: (location) => location.pathname });
  const inApp = useInAppView();
  const bare = isBareRoute(pathname) || inApp;

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .catch(console.error);
    }
  }, []);

  return (
    <html
      lang="en"
      className="dark"
      data-theme="dark"
      /* The pre-paint script marks this element before React reaches it, which
         is the whole point of it (see `pre-paint-curtain.ts`) and is exactly the
         "modified before hydration" case this attribute exists for. Without it
         every signed-in arrival logs a hydration mismatch for an attribute
         React never rendered and does not own. */
      suppressHydrationWarning
    >
      <head>
        {/* Early in <head>, so it is listening before a stale document's
            deleted bundle can fail. See `staleEntryReload.ts`. */}
        <script
          dangerouslySetInnerHTML={{ __html: STALE_ENTRY_RELOAD_SCRIPT }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'var __name=(target,value)=>Object.defineProperty(target,"name",{value,configurable:true});',
          }}
        />
        {/* Blocking, and only on a document the server rendered logged out:
            that is the one render the browser can already know is about to be
            replaced. The curtain is drawn by the CSS, so nothing of it reaches
            signed-out HTML. See `pre-paint-curtain.ts`. */}
        {initialAuth.isSignedIn ? null : (
          <>
            <style
              dangerouslySetInnerHTML={{ __html: PRE_PAINT_CURTAIN_CSS }}
            />
            <script
              dangerouslySetInnerHTML={{
                __html: prePaintCurtainScript(initialAuth.sessionCookieName),
              }}
            />
          </>
        )}
        <HeadContent />
      </head>
      <body>
        {/* The screen-blended atmosphere field and grain overlay that used to
            sit here are gone: backgrounds are flat colour in this system, and
            a full-viewport gradient is the single biggest thing standing
            between the app and "calm". */}
        <AppMotionProvider>
          <ServerNowProvider serverNow={serverNow}>
            <InitialAuthProvider value={initialAuth}>
              <AppRuntimeBoundary
                initialSignedIn={initialAuth.isSignedIn}
                pathname={pathname}
              >
                {/* Unread count in the tab title, tab icon and OS badge. Renders
                  no visible DOM, so it sits outside the shell rather than in
                  the header next to the bell it mirrors. */}
                {/* Not on a bare route. It writes the last `<link rel="icon">` in
                  the document by design, and prefixes the title with an unread
                  count — both of which are Grand Prix Picks chrome, and the
                  creator poll is someone else's page wearing their own icon. */}
                {bare ? null : (
                  <AuthenticatedDeferredFeature>
                    <UnreadTabIndicator />
                  </AuthenticatedDeferredFeature>
                )}
                <UnitSystemProvider ssrUnits={units}>
                  <AppShell>
                    <a
                      href="#main-content"
                      className="sr-only focus:not-sr-only focus:absolute focus:z-[9999] focus:rounded-sm focus:border focus:border-border focus:bg-surface focus:px-4 focus:py-2 focus:text-text"
                    >
                      Skip to main content
                    </a>
                    {bare ? null : <NavigationProgress />}
                    {bare ? null : <ShellHeader />}
                    {/* Shell chrome like the rest: the app's in-app browser read a
                    false "No internet connection" over the privacy policy. */}
                    {bare ? null : (
                      <Suspense fallback={null}>
                        <OfflineBanner />
                      </Suspense>
                    )}
                    {bare ? null : (
                      <DeferredFeaturesBoundary>
                        <DeferredShellFeatures />
                      </DeferredFeaturesBoundary>
                    )}
                    <div className="flex min-h-0 flex-1 flex-col">
                      {bare ? null : (
                        <AuthenticatedDeferredFeature>
                          <DeferredPredictionBanner />
                        </AuthenticatedDeferredFeature>
                      )}
                      <main id="main-content" className="min-h-0 flex-1">
                        <ErrorBoundary>{children}</ErrorBoundary>
                      </main>
                      {bare ? null : <ShellFooter />}
                      {/* Signed-in only, and only below 844px — see MobileTabBar.
                      Inside AppShell so the sign-in curtain makes it inert
                      along with everything else behind the loader. */}
                      {bare ? null : <MobileTabBar />}
                      <TanStackDevtools
                        config={{
                          position: 'bottom-right',
                          openHotkey: ['CtrlOrMeta', 'A'],
                        }}
                        plugins={[
                          {
                            name: 'Tanstack Router',
                            render: <TanStackRouterDevtoolsPanel />,
                          },
                          TanStackQueryDevtools,
                        ]}
                      />
                    </div>
                  </AppShell>
                </UnitSystemProvider>
              </AppRuntimeBoundary>
            </InitialAuthProvider>
          </ServerNowProvider>
        </AppMotionProvider>
        <Scripts />
      </body>
    </html>
  );
}

/**
 * The visible app frame.
 *
 * Only reason it is a component: while the sign-in curtain is up this has to go
 * `inert`, so nothing behind the loader is focusable or reachable by a screen
 * reader. `visibility: hidden` rather than `display: none` because the page
 * underneath must keep mounting and fetching (its curtain gates depend on it).
 * Outside a handoff `active` is false and this renders the same DOM it always
 * did, with no extra attributes.
 */
function AppShell({ children }: PropsWithChildren) {
  const { active } = useAuthCurtain();

  return (
    <div
      className={`relative z-10 flex min-h-[var(--app-viewport-height,100dvh)] flex-col overflow-x-clip pt-[var(--app-top-overlay-offset,0px)] pb-[var(--app-bottom-overlay-offset,0px)]${
        active ? ' invisible' : ''
      }`}
      inert={active}
      /* The pre-paint curtain hides this by attribute, before React exists to
         pass `active`. Same intent, one lifecycle earlier. */
      {...{ [APP_SHELL_ATTRIBUTE]: '' }}
    >
      {children}
    </div>
  );
}

/**
 * The quick-pick race the header and footer show: the live answer once it has
 * arrived, the SSR one until then. `undefined` is "not answered yet"; a live
 * `null` (no race to pick) wins over a stale SSR race. One query, so the two
 * share a subscription; `enabled: false` keeps the SSR value.
 */
function useShellWeekendRace(enabled = true) {
  const { weekendRace: initialWeekendRace } = Route.useLoaderData();
  const { data: liveWeekendRace } = useQuery({
    ...routeQuery(api.races.getQuickPickRace, {}),
    enabled,
  });
  return liveWeekendRace === undefined ? initialWeekendRace : liveWeekendRace;
}

/**
 * The header, told whether there is a race to pick. Between seasons there is
 * none, so its signed-out button points at the next season's reminder instead
 * of a picker that is not on the page.
 */
function ShellHeader() {
  const { serverNow } = Route.useLoaderData();
  const race = useShellWeekendRace();
  return (
    <Header
      offSeason={race === null}
      nextSeason={upcomingSeason(serverNow)}
      seasonPicksOpen={
        seasonPicksPhase(serverNow, upcomingSeason(serverNow))?.phase === 'open'
      }
    />
  );
}

/**
 * Signed-in Home carries Play / Legal / Support links in its right rail, so
 * the global footer would be a duplicate. Everywhere else keeps the full
 * footer. `RailFooterLinks` reads the same rule from the other side.
 */
function ShellFooter() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { isSignedIn } = useViewerSession();
  const show = showsGlobalFooter(pathname, isSignedIn);
  const race = useShellWeekendRace(show);
  if (!show) {
    return null;
  }
  return <Footer weekendRace={race ? { slug: race.slug } : null} />;
}

function AppRuntimeBoundary({
  children,
  initialSignedIn,
  pathname,
}: PropsWithChildren<{
  initialSignedIn: boolean;
  pathname: string;
}>) {
  /**
   * One sign-in lifecycle, one reducer (`lib/authLifecycle.ts`). Every flag
   * starts `false` on the server and the client alike.
   *
   * `returningFromClerk`: a Clerk redirect landed back on this page; the
   * handshake needs the runtime.
   *
   * `sessionMissedByServer`: the browser holds a session this document was
   * not rendered with, so the page on screen is the logged-out one and is
   * about to be replaced.
   *
   * This used to be inferred from a `__clerk*` callback parameter or an
   * `accounts.dev` referrer, and both readings were wrong on production. Signing
   * in with Google or Apple returns through *this instance's* Clerk host
   * (`clerk.grandprixpicks.com`), which is not `accounts.dev`, so the referrer
   * never matched and the curtain never went up on the one arrival that needs
   * it most. Meanwhile a sign-*out* redirect does carry a handshake parameter,
   * so the only time the loader appeared was over a visitor on their way out,
   * where it read "Signing you in" until it timed out.
   *
   * The session cookie has neither failure. It is the same signal SSR read, so
   * "server and browser disagree" is exactly what it detects; it says nothing
   * about which host redirected here; and sign-out clears it before returning,
   * so a departure can never raise a sign-in curtain.
   */
  const [lifecycle, dispatch] = useReducer(
    authLifecycleReducer,
    INITIAL_AUTH_LIFECYCLE,
  );
  const {
    returningFromClerk,
    sessionMissedByServer,
    signedInViaModal,
    runtimeWarm,
    signInOpen,
    emailSaveOpen,
    signInPending,
  } = lifecycle;
  /**
   * The server rendered this viewer's page without their data, so what is on
   * screen is a skeleton that the client is about to replace. Unlike the two
   * signals above this one is known during the server render, so the curtain
   * ships in the HTML rather than being applied to it.
   */
  const ssrViewerDataMissing = useSsrViewerDataMissing();

  // Signed-out visitors to public content render without Clerk on the page at
  // all; everyone else renders inside it from the first paint, exactly as
  // before. `initialSignedIn` is checked first so a signed-in viewer never
  // takes the anonymous branch on a route that happens to be public.
  const clerkRequired =
    initialSignedIn ||
    !isClerkFreeRoute(pathname) ||
    returningFromClerk ||
    signedInViaModal;

  /** Arrival is decided once per page load, not re-decided on every render. */
  const hasHandledArrivalRef = useRef(false);

  useEffect(() => {
    if (hasHandledArrivalRef.current) {
      return;
    }
    hasHandledArrivalRef.current = true;

    // Read before anything below can touch the page, as they always were.
    const referrer = document.referrer;
    const search = window.location.search;

    // Report a pre-paint curtain that had to time itself out, and clear the
    // mark so a client-side navigation does not report it twice. The script
    // cannot send this itself: reporting needs the bundle whose absence is
    // usually the reason it fired.
    reportPrePaintCurtainTimeout();

    // Drop another Clerk instance's leftover cookies before anything reads
    // them. Cosmetic now that every reader applies the suffix rule, and that is
    // the point: the litter that caused the bug stops existing.
    expireForeignClerkSessionCookies();

    // Read once, here, rather than during render: the cookie is not a React
    // input, and the pre-paint script has already acted on the same read.
    // `initialSignedIn` short-circuits the cookie read, as it always has.
    const arrival = detectClerkArrival({
      referrer,
      search,
      initialSignedIn,
      hasSessionCookie: !initialSignedIn && hasClerkSessionCookie(),
    });
    const { fromClerk, hasClerkCallback } = arrival;

    if (arrival.returningFromClerk) {
      // Redirect/cookie state is an external browser handoff signal.
      dispatch({ type: 'RETURNING_FROM_CLERK' });
    }
    if (arrival.handoff === 'session-missed') {
      dispatch({ type: 'SESSION_MISSED_BY_SERVER' });
    } else if (arrival.handoff === 'nothing-to-hand-off') {
      // Nothing to hand off to. Whatever the pre-paint script concluded from
      // the cookie, it is not true any more (a session that ended between the
      // two reads), and its curtain has to come down here or it stays up until
      // its own timeout over a page that is finished underneath it.
      document.documentElement.removeAttribute(AUTH_HANDOFF_ATTRIBUTE);
    } else {
      // A Clerk redirect landed on a document the server rendered signed out,
      // and the session cookie is not here *yet*. Both outcomes are still open:
      // Clerk is about to write one (a sign-in whose SDK boot lost the race
      // with our hydration), or it never will (a sign-out, which returns
      // through the same redirect carrying the same parameters and leaves the
      // cookie at `0`).
      //
      // So watch instead of guessing, which is what the old code could not do:
      // it read the parameter as proof of a sign-in, and the one time the
      // curtain actually appeared was over someone signing out, reading
      // "Signing you in" until it timed out.
      const startedAt = Date.now();
      const poll = window.setInterval(() => {
        if (hasClerkSessionCookie()) {
          window.clearInterval(poll);
          dispatch({ type: 'RETURNING_FROM_CLERK' });
          dispatch({ type: 'SESSION_MISSED_BY_SERVER' });
        } else if (Date.now() - startedAt > SESSION_ARRIVAL_WINDOW_MS) {
          // Past this point a curtain would be an interruption rather than a
          // cover: whatever is on screen has been on screen long enough to read.
          window.clearInterval(poll);
          document.documentElement.removeAttribute(AUTH_HANDOFF_ATTRIBUTE);
        }
      }, 60);
    }

    /**
     * A signed-out arrival on a link we mailed or pushed is a lapsed session,
     * not a new visitor: we only send those to people who already have an
     * account. Open sign-in for them straight away rather than making them find
     * the button, because the thing they came to see (their score, their picks,
     * their standing) is not on the page until they are signed in.
     *
     * Skipped mid-handshake — `hasClerkCallback` is Clerk handing the session
     * back, and re-opening sign-in on top of that fights the curtain.
     *
     * Both auth signals are checked because they fail in different directions:
     * `initialSignedIn` is the SSR cookie read, which is stale if the session
     * ended in another tab, and `hasClerkSessionCookie` is the live read, which
     * is the one that catches a session Clerk has not booted yet. Either
     * saying "signed in" is enough to leave the visitor alone.
     */
    if (
      !hasClerkCallback &&
      !fromClerk &&
      !initialSignedIn &&
      !hasClerkSessionCookie() &&
      isNotificationArrival(window.location.search)
    ) {
      requestSignIn();
    }
    // `initialSignedIn` is read, not watched: the ref above pins this to the
    // arrival, so a later change must not re-open sign-in.
  }, [initialSignedIn]);

  /**
   * Mount the provider without opening anything. Fired by hover/focus/touch on
   * a sign-in control, which lands a few hundred milliseconds before the click
   * and covers the runtime chunk, `clerk.browser.js`, `ui.browser.js`,
   * `/v1/environment` and `/v1/client` in that window.
   *
   * This is deliberately the *only* thing that pulls Clerk in. An idle preload
   * after load looked free and was not: the runtime chunk drags @clerk/react
   * behind it, so every landing visit downloaded and executed ~93 KB for a
   * visitor who might never sign in. It also bought nothing, because no real
   * click arrives without a pointerover, focus or touchstart in front of it.
   */
  function warmSignIn() {
    void preloadClerkRuntime();
    dispatch({ type: 'RUNTIME_WARMED' });
  }

  /**
   * A session this page does not know about, on a route that renders without
   * Clerk and so would never find out.
   *
   * Two ways to be here. Clerk's cookie says signed in but this document was
   * rendered signed out and the app is on the anonymous runtime: a player whose
   * session Clerk restored on another route and who then navigated to one of
   * these. Or there is no Clerk cookie at all but the server has seen this
   * browser signed in before (`lib/returningPlayerHint.ts`): load Clerk beside
   * the page and let it report what it finds. Nothing opens; a session
   * arrives through `onSignedIn`, exactly as one from the modal does.
   *
   * Runs on arrival and again whenever the app drops back to the anonymous
   * runtime. A Clerk redirect in progress is left to the arrival effect above.
   */
  useEffect(() => {
    if (clerkRequired) {
      return;
    }
    const midClerkRedirect = hasClerkCallbackParam(window.location.search);
    if (midClerkRedirect) {
      return;
    }
    if (hasClerkSessionCookie()) {
      // Browser cookie state is an external signal, read once per transition.
      dispatch({ type: 'RETURNING_FROM_CLERK' });
      return;
    }
    if (hasReturningPlayerHint() && isClerkSessionCookieAbsent()) {
      warmSignIn();
    }
    // `warmSignIn` only calls the stable `dispatch` and a module-level preload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clerkRequired, pathname]);

  function requestSignIn() {
    markSignInRequested();
    void preloadClerkRuntime();
    dispatch({ type: 'RUNTIME_WARMED' });
    dispatch({ type: 'SIGN_IN_PENDING' });
    // Opening is a background handoff, not a navigation. A transition keeps the
    // page interactive underneath instead of letting the lazy boundary swap in
    // a fallback while the chunk resolves.
    startTransition(() => {
      dispatch({ type: 'SIGN_IN_OPEN' });
    });
  }

  /**
   * A signed-out visitor pressed save on their picks. Off the Clerk-free
   * routes Clerk is already mounted and its modal is the only way in.
   */
  function requestPickSaveSignIn() {
    if (clerkRequired) {
      requestSignIn();
      return;
    }
    // Boots Clerk beside the page while the visitor types their email; the
    // dialog waits for it only when they send.
    void preloadClerkRuntime();
    dispatch({ type: 'RUNTIME_WARMED' });
    captureAnalyticsEvent('email_save_opened', {
      path: window.location.pathname,
    });
    dispatch({ type: 'EMAIL_SAVE_OPEN' });
  }

  function signInOpened() {
    dispatch({ type: 'SIGN_IN_OPENED' });
  }

  /**
   * The flags above only ever go up. After a modal sign-in followed by a
   * sign-out they kept `clerkRequired` true, so the landing page kept Clerk
   * mounted and the next "Save picks" opened Clerk's modal instead of the
   * email-and-code dialog. `signInOpen` stayed true as well, so Clerk's
   * sign-in modal reopened over the page the visitor had just signed out on.
   *
   * Clerk runs its `afterSignOutUrl` navigation before it reports the
   * signed-out state, so by the time `signedOut` arrives that navigation has
   * usually resolved and the reset runs at once. If a navigation is still
   * loading, it waits for it: dropping the Clerk tree mid-navigation would
   * unmount the page being navigated to.
   */
  const signedOutRef = useRef(false);
  const router = useRouter();
  function resetAfterSignOut() {
    if (!signedOutRef.current || hasClerkSessionCookie()) {
      return;
    }
    signedOutRef.current = false;
    // Everything but `emailSaveOpen`.
    dispatch({ type: 'SIGN_OUT_RESET' });
  }
  useEffect(
    () => router.subscribe('onResolved', () => resetAfterSignOut()),
    // `resetAfterSignOut` only touches a ref and the stable `dispatch`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [router],
  );

  // Above the `!clerkRequired` return below, so the hook runs on every path.
  const loadingPhrase = useLoadingPhrase();

  const runtimeControl = {
    active: clerkRequired,
    openSignInOnMount: signInOpen,
    signInPending,
    requestSignIn,
    requestPickSaveSignIn,
    warmSignIn,
    signInOpened,
    signedOut: () => {
      clearReturningPlayerHint();
      signedOutRef.current = true;
      if (router.state.status === 'idle') {
        resetAfterSignOut();
      }
    },
  };

  if (!clerkRequired) {
    return (
      <ClerkRuntimeControlProvider value={{ ...runtimeControl, active: false }}>
        <ViewerSessionProvider
          value={{
            isSignedIn: false,
            confirmedSignedIn: false,
            isLoaded: true,
          }}
        >
          <ConvexProviderWithAuth
            client={convex}
            useAuth={useAnonymousConvexAuth}
          >
            <AppConvexQueryCache>{children}</AppConvexQueryCache>
            {/* Clerk's modal portals to document.body, so the provider does not
                have to wrap the page for it to render. Mounting it as a leaf
                sibling instead of a parent is the whole point: this slot can
                appear, boot and disappear without React unmounting a single
                node of the page behind it. The slot itself is always here so
                the children keep their position in this array. */}
            {emailSaveOpen ? (
              <Suspense fallback={null}>
                <EmailSaveDialog
                  open
                  onClose={() => dispatch({ type: 'EMAIL_SAVE_CLOSE' })}
                  onUseModal={() => {
                    dispatch({ type: 'EMAIL_SAVE_CLOSE' });
                    requestSignIn();
                  }}
                />
              </Suspense>
            ) : null}
            {runtimeWarm ? (
              <Suspense fallback={null}>
                <ClerkSignInOverlay
                  open={signInOpen}
                  onOpened={signInOpened}
                  onSignedIn={() => dispatch({ type: 'SIGNED_IN_VIA_MODAL' })}
                  onNoSession={clearReturningPlayerHint}
                />
              </Suspense>
            ) : null}
          </ConvexProviderWithAuth>
        </ViewerSessionProvider>
      </ClerkRuntimeControlProvider>
    );
  }

  /**
   * A sign-in has landed and the authenticated app is still assembling: the
   * runtime chunk, Clerk's own boot, the route's lazy page and its first Convex
   * reads all resolve after this point. Every one of those steps has a
   * signed-out or placeholder rendering, so the curtain covers the lot.
   *
   * Both inputs are set client-side only, so SSR renders `false` for everyone
   * and an anonymous visit is byte-identical to what it was before.
   */
  const authHandoff =
    signedInViaModal || sessionMissedByServer || ssrViewerDataMissing;

  return (
    <ClerkRuntimeControlProvider value={runtimeControl}>
      <Suspense
        fallback={
          pathname === '/' ? (
            /* The home route renders its landing page whenever the viewer
               session says signed out, and this fallback has no Clerk to say
               otherwise. For a viewer we already know is signed in that would
               paint the logged-out page for the length of a chunk fetch, so
               they get the curtain instead; everyone else (crawlers included)
               still gets the fully rendered landing page. */
            initialSignedIn || authHandoff ? (
              <RuntimeBootCurtain />
            ) : (
              <AnonymousAppRuntime>{children}</AnonymousAppRuntime>
            )
          ) : null
        }
      >
        <AuthenticatedAppRuntime assumeSignedIn={authHandoff}>
          <AuthCurtainHost
            handoff={authHandoff}
            /* "Signing you in" stays a report of what is actually happening to
               your account; the plain wait gets a pit-lane line instead. See
               {@link PIT_LANE_LOADING_PHRASES}. */
            label={
              signedInViaModal || sessionMissedByServer
                ? 'Signing you in'
                : loadingPhrase
            }
          >
            {/* Inside the curtain host rather than beside the runtime's other
                post-sign-in effects, because it has to be able to hold the
                curtain: `useAuthCurtainGate` reads a context this provides, and
                outside it the gate is a silent no-op. */}
            <PendingPickSubmitter />
            {children}
          </AuthCurtainHost>
        </AuthenticatedAppRuntime>
      </Suspense>
    </ClerkRuntimeControlProvider>
  );
}

/**
 * Stand-in for the whole app while the authenticated runtime chunk resolves for
 * someone we already know is signed in. Deliberately not `AnonymousAppRuntime`:
 * this window must not render the app's logged-out face.
 *
 * Fixed at `z-[152]` for the same reason as `SigningInCurtain`: the pre-paint
 * curtain may still be up during this window and draws its own spinner at
 * z-151, which showed through as a second loader when this sat in normal flow.
 */
function RuntimeBootCurtain() {
  const phrase = useLoadingPhrase();

  return (
    <div
      className="fixed inset-0 z-[152] flex flex-col items-center justify-center gap-4 bg-page"
      role="status"
      aria-live="polite"
    >
      <Loader2
        className="h-8 w-8 animate-spin text-accent motion-reduce:animate-none"
        aria-hidden
      />
      {/* Server and client pick independently, so a hydrated load can disagree
          on which line is up. Both are valid, so keep the server's rather than
          warning about it. */}
      <p
        className="text-xs font-medium text-text-muted"
        suppressHydrationWarning
      >
        {phrase}
      </p>
    </div>
  );
}

/**
 * Signed-out shell for the brief window while the authenticated runtime chunk
 * resolves on a route that needs Clerk from the first paint.
 */
function AnonymousAppRuntime({ children }: PropsWithChildren) {
  return (
    <ViewerSessionProvider
      value={{
        isSignedIn: false,
        confirmedSignedIn: false,
        isLoaded: true,
      }}
    >
      <ConvexProviderWithAuth client={convex} useAuth={useAnonymousConvexAuth}>
        <AppConvexQueryCache>{children}</AppConvexQueryCache>
      </ConvexProviderWithAuth>
    </ViewerSessionProvider>
  );
}

async function fetchAnonymousAccessToken() {
  return null;
}

/**
 * Public pages still need Convex's auth-state context so try-before-signup
 * forms can distinguish "build a draft" from "submit an authenticated
 * mutation." The client remains explicitly signed out until Clerk is loaded
 * after an intentional save/sign-in action.
 */
function useAnonymousConvexAuth() {
  return {
    isLoading: false,
    isAuthenticated: false,
    fetchAccessToken: fetchAnonymousAccessToken,
  };
}

function AuthenticatedDeferredFeature({ children }: PropsWithChildren) {
  const { active } = useClerkRuntimeControl();
  if (!active) {
    return null;
  }
  return <DeferredFeaturesBoundary>{children}</DeferredFeaturesBoundary>;
}

function DeferredFeaturesBoundary({ children }: PropsWithChildren) {
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    return deferUntilAfterLoad(() => setShouldLoad(true));
  }, []);

  if (!shouldLoad) {
    return null;
  }

  return <Suspense fallback={null}>{children}</Suspense>;
}

/* Five routes render the 404 for their own missing-record case and import it
   from here. The component moved to `components/error`; this keeps the path. */
export { NotFoundPage };
