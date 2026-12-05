import { SEASON_PASS_SEASON } from '@grandprixpicks/shared/seasonPass';
import { api } from '@convex-generated/api';

import { getAuthenticatedClerkIdentity } from '../../../lib/auth';
import { getServerConvexClient } from '../../../lib/convex';
import {
  createPaddleSeasonCheckout,
  SELLABLE_SEASONS,
} from '../../../lib/paddle';
import { captureServerException, startServerSpan } from '../../../lib/sentry';

const JSON_HEADERS = { 'content-type': 'application/json' } as const;

type RouteEvent = {
  req: Request;
};

// Nitro route files are convention-based and require a default export.
export default async function handler(event: RouteEvent) {
  let identity = null;
  try {
    identity = await startServerSpan(
      { name: 'api.paddle.checkout.authenticate' },
      () => getAuthenticatedClerkIdentity(event.req),
    );
  } catch (error) {
    captureServerException(error, { name: 'api.paddle.checkout.authenticate' });
    console.error('[paddle-checkout] auth_failed', {
      message: error instanceof Error ? error.message : 'unknown_error',
    });
    return new Response(JSON.stringify({ error: 'Authentication failed' }), {
      status: 500,
      headers: JSON_HEADERS,
    });
  }

  if (!identity) {
    return new Response(JSON.stringify({ error: 'Not authenticated' }), {
      status: 401,
      headers: JSON_HEADERS,
    });
  }

  // An empty or non-JSON body is the caller's mistake, so a 400 rather than
  // the 500 an uncaught parse error became.
  let body: { season?: unknown } | null = null;
  try {
    body = (await event.req.json()) as { season?: unknown } | null;
  } catch {
    body = null;
  }
  const season = body?.season ?? SEASON_PASS_SEASON;

  if (typeof season !== 'number' || !SELLABLE_SEASONS.has(season)) {
    return new Response(JSON.stringify({ error: 'Invalid season' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  // A finished season's pass is not sold. The pricing page hides the button,
  // but that is only the page: this is the check that holds. If the question
  // cannot be asked, nothing is sold.
  try {
    const onSale = await getServerConvexClient().query(
      api.billing.isSeasonPassOnSale,
      { season },
    );
    if (!onSale) {
      return new Response(
        JSON.stringify({
          error: `The ${season} Season Pass is no longer on sale.`,
        }),
        { status: 409, headers: JSON_HEADERS },
      );
    }
  } catch (error) {
    captureServerException(error, { name: 'api.paddle.checkout.on_sale' });
    return new Response(
      JSON.stringify({ error: 'Checkout couldn’t start. Try again.' }),
      { status: 500, headers: JSON_HEADERS },
    );
  }

  try {
    const checkout = await startServerSpan(
      {
        name: 'api.paddle.checkout.create',
        tags: {
          season,
          clerk_user_id: identity.userId,
        },
      },
      () =>
        createPaddleSeasonCheckout({
          clerkUserId: identity.tokenIdentifier,
          clerkSubject: identity.subject,
          season,
        }),
    );

    return {
      checkoutUrl: checkout.checkoutUrl,
      transactionId: checkout.transactionId,
    };
  } catch (error) {
    captureServerException(error, {
      name: 'api.paddle.checkout.create',
      tags: {
        season,
        clerk_user_id: identity.userId,
      },
    });
    const message =
      error instanceof Error ? error.message : 'Checkout creation failed';
    console.error('[paddle-checkout] create_failed', {
      userId: identity.userId,
      season,
      message,
    });
    // The detail (a missing env var, Paddle's own error text) is in Sentry
    // and the log above. The pricing page shows this string to the player.
    return new Response(
      JSON.stringify({
        error: 'Checkout could not be started. Try again in a moment.',
      }),
      {
        status: 502,
        headers: JSON_HEADERS,
      },
    );
  }
}
