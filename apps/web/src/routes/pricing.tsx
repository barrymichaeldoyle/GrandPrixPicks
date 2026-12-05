import { SEASON_PASS_SEASON } from '@grandprixpicks/shared/seasonPass';
import { api } from '@convex-generated/api';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useConvexAuth } from 'convex/react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { captureAnalyticsEvent } from '@/lib/analytics';
import { useViewerSession } from '@/integrations/clerk/useViewerSession';
import { useQuery } from '@/integrations/convex/query';

import { Button } from '@/components/Button/Button';
import {
  useClerkRuntimeControl,
  useClerkWarmHandlers,
} from '@/integrations/clerk/runtime-control';
import {
  SEND_AFTER_SIGN_IN_WINDOW_MS,
  useSessionDraft,
} from '@/hooks/useSessionDraft';
import { FaqItem, FaqSection } from '@/components/Faq';
import { PageHeader } from '@/components/PageHeader';
import { pageMeta } from '@/lib/site';

/** Single source of truth for the price shown on the page and in Offer markup. */
const SEASON_PASS_PRICE_USD = '19.99';

export const Route = createFileRoute('/pricing')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { checkout?: 'cancelled' } => {
    const checkout = search.checkout === 'cancelled' ? 'cancelled' : undefined;
    return { checkout };
  },
  component: PricingPage,
  head: () =>
    pageMeta({
      title: 'F1 Season Pass Pricing | Grand Prix Picks',
      description:
        'Season Pass pricing for Grand Prix Picks. One purchase for the full F1 season includes unlimited league joins and up to five public leagues.',
      path: '/pricing',
      noIndex: true,
    }),
});

function PricingPage() {
  // SSR-resolved so the checkout CTA renders the right variant on the first
  // paint instead of flashing "Sign in to continue" before Clerk boots.
  const { isSignedIn } = useViewerSession();
  // Skipped until the token reaches Convex: asked any earlier it answers as a
  // guest, and "no pass" would put the buy button in front of a pass holder.
  const { isAuthenticated } = useConvexAuth();
  const hasPass = useQuery(
    api.users.hasSeasonPassForSeason,
    isAuthenticated ? { season: SEASON_PASS_SEASON } : 'skip',
  );
  // False once the season's last race has started. Unanswered reads as on
  // sale, and the checkout route asks again before taking anyone to Paddle.
  const offSale =
    useQuery(api.billing.isSeasonPassOnSale, {
      season: SEASON_PASS_SEASON,
    }) === false;
  const navigate = Route.useNavigate();
  const search = Route.useSearch();
  const [isStartingCheckout, setIsStartingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const showCheckoutCancelled = search.checkout === 'cancelled';
  const { requestSignIn, signInPending } = useClerkRuntimeControl();
  const warmHandlers = useClerkWarmHandlers();
  /**
   * Set when a guest presses the buy button. Signing in was the step between
   * them and checkout, so finishing it starts checkout. Kept in session
   * storage because `/pricing` is Clerk-free: sign-in remounts the page.
   */
  const [checkoutAfterSignIn, setCheckoutAfterSignIn] = useState(false);
  const resumedRef = useRef(false);
  useSessionDraft(
    'gpp:pricing-checkout-after-sign-in',
    checkoutAfterSignIn ? true : null,
    (_pending, ageMs) => {
      setCheckoutAfterSignIn(ageMs < SEND_AFTER_SIGN_IN_WINDOW_MS);
    },
  );

  async function startCheckout() {
    setCheckoutError(null);
    setIsStartingCheckout(true);
    captureAnalyticsEvent('checkout_started', {
      season: SEASON_PASS_SEASON,
      source: 'pricing',
      signed_in: isSignedIn,
    });

    try {
      const response = await fetch('/api/paddle/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ season: SEASON_PASS_SEASON }),
      });

      const payload = (await response.json()) as {
        checkoutUrl?: string;
        error?: string;
      };

      if (!response.ok || !payload.checkoutUrl) {
        throw new Error(payload.error ?? 'Could not start checkout');
      }

      const checkoutUrl = new URL(payload.checkoutUrl, window.location.origin);
      captureAnalyticsEvent('checkout_redirected', {
        season: SEASON_PASS_SEASON,
        source: 'pricing',
      });
      window.location.assign(checkoutUrl.toString());
    } catch (error) {
      captureAnalyticsEvent('checkout_start_failed', {
        season: SEASON_PASS_SEASON,
        source: 'pricing',
        signed_in: isSignedIn,
      });
      const message =
        error instanceof Error ? error.message : 'Could not start checkout';
      setCheckoutError(message);
      setIsStartingCheckout(false);
    }
  }

  // Waits for the pass query: a guest who signs in as a pass holder must not
  // be sent to buy it again.
  useEffect(() => {
    if (!checkoutAfterSignIn || !isAuthenticated || hasPass === undefined) {
      return;
    }
    if (resumedRef.current) {
      return;
    }
    resumedRef.current = true;
    setCheckoutAfterSignIn(false);
    if (!hasPass) {
      void startCheckout();
    }
    // `startCheckout` is recreated each render; the ref keeps this to one run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutAfterSignIn, isAuthenticated, hasPass]);

  return (
    <div className="mx-auto max-w-(--page-max) bg-page px-4 py-6 sm:py-8">
      <PageHeader
        className="reveal-up"
        title="Pricing"
        subtitle="Grand Prix Picks is free to play. The Season Pass raises your league limits."
      />

      <div className="max-w-3xl space-y-8 sm:space-y-10">
        {showCheckoutCancelled ? (
          <section className="reveal-up flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/35 bg-warning-muted/45 p-4">
            <p className="text-sm text-text">
              Checkout was cancelled. You can restart it any time below.
            </p>
            <Button
              type="button"
              variant="text"
              size="inline"
              onClick={() => {
                void navigate({
                  to: '/pricing',
                  search: (prev) => ({ ...prev, checkout: undefined }),
                  replace: true,
                });
              }}
            >
              Dismiss
            </Button>
          </section>
        ) : null}

        <section className="reveal-up rounded-2xl border border-border bg-surface/95 p-6 sm:p-8">
          <h2 className="mb-1 text-xl font-semibold text-text">
            Season Pass {SEASON_PASS_SEASON}
          </h2>
          <p className="mb-6 text-sm text-text-muted">
            One purchase for the full {SEASON_PASS_SEASON} F1 season
          </p>

          <div className="mb-6 flex items-baseline gap-2">
            <span className="text-4xl font-semibold tracking-tight text-text">
              ${SEASON_PASS_PRICE_USD}
            </span>
            <span className="text-text-muted">USD</span>
          </div>

          <ul className="mb-6 space-y-2 text-sm text-text">
            <li className="reveal-up reveal-delay-1 flex items-start gap-2">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-text-muted"
                aria-hidden
              />
              <span>
                Join unlimited leagues (free accounts are limited to 5)
              </span>
            </li>
            <li className="reveal-up reveal-delay-2 flex items-start gap-2">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-text-muted"
                aria-hidden
              />
              <span>Run up to five public leagues instead of the free one</span>
            </li>
            <li className="reveal-up reveal-delay-3 flex items-start gap-2">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-text-muted"
                aria-hidden
              />
              <span>
                One-time payment for the entire {SEASON_PASS_SEASON} season
              </span>
            </li>
          </ul>

          {isSignedIn && hasPass ? (
            <p className="flex items-center gap-2 text-sm font-medium text-text">
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-success"
                aria-hidden
              />
              You have the {SEASON_PASS_SEASON} Season Pass.
            </p>
          ) : offSale ? (
            <p className="text-sm text-text" data-testid="pass-off-sale">
              The {SEASON_PASS_SEASON} season has finished, so this pass is no
              longer on sale.
            </p>
          ) : isSignedIn ? (
            <Button
              type="button"
              onClick={() => {
                void startCheckout();
              }}
              size="sm"
              rightIcon={ArrowRight}
              loading={isStartingCheckout}
              aria-disabled={isStartingCheckout}
            >
              Get {SEASON_PASS_SEASON} Season Pass
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              rightIcon={ArrowRight}
              {...warmHandlers}
              loading={signInPending}
              aria-busy={signInPending || undefined}
              onClick={() => {
                resumedRef.current = false;
                setCheckoutAfterSignIn(true);
                requestSignIn();
              }}
            >
              Sign in to continue
            </Button>
          )}

          {hasPass || offSale ? null : (
            <p className="mt-3 text-sm text-text-muted">
              Secure checkout via Paddle.
            </p>
          )}
          {isSignedIn && !hasPass && !offSale ? (
            <p className="mt-1 text-xs text-text-muted">
              You will be redirected to Paddle to complete payment.
            </p>
          ) : null}
          {checkoutError ? (
            <p className="mt-2 text-sm text-error">{checkoutError}</p>
          ) : null}

          <div className="mt-6 border-t border-border pt-6">
            <h3 className="mb-2 text-sm font-semibold text-text">
              Refund policy
            </h3>
            <p className="mb-2 text-sm text-text-muted">
              Refunds follow Paddle&apos;s refund policy. The details are in our{' '}
              <Link
                to="/refund-policy"
                className="text-text underline decoration-border-strong underline-offset-4 hover:decoration-text"
              >
                Refund Policy
              </Link>{' '}
              and{' '}
              <Link
                to="/terms"
                className="text-text underline decoration-border-strong underline-offset-4 hover:decoration-text"
              >
                Terms of Service
              </Link>
              .
            </p>
          </div>
        </section>

        <FaqSection title="Pricing FAQ" minimal className="mx-0! px-0!">
          <FaqItem question="Do I need the Season Pass to play?">
            <p className="text-sm text-text-muted">
              No. Grand Prix Picks is free to play, and every player gets one
              free public league. The pass includes unlimited league joins and
              up to five public leagues.
            </p>
          </FaqItem>
          <FaqItem question="Is this a subscription?">
            <p className="text-sm text-text-muted">
              No subscription. It is a one-time purchase for the full{' '}
              {SEASON_PASS_SEASON} season.
            </p>
          </FaqItem>
        </FaqSection>
      </div>
    </div>
  );
}
