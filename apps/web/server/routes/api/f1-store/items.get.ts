import { api } from '@convex-generated/api';

import { f1StoreCatalogFor } from '../../../lib/f1Store';
import { captureServerException } from '../../../lib/sentry';
import { getServerConvexClient } from '../../../lib/convex';

type RouteEvent = {
  req: Request;
};

/** Three tiles fit one row of a guide card at every width. */
const ITEM_LIMIT = 3;

/**
 * A store page is a driver key or a race slug. Anything slug-shaped is passed
 * on, because the backend answers an unknown page with nothing; the pattern
 * only keeps junk out of the query.
 */
const PAGE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+){0,5}$/;

/** The biggest sale running now, or null. Convex returns ended ones too. */
async function currentSale(catalogId: string) {
  const sales = await getServerConvexClient().query(api.storeSales.forCatalog, {
    catalogId,
  });
  const now = Date.now();
  const running = sales
    .filter((sale) => sale.startsAt <= now && now < sale.endsAt)
    .sort((a, b) => b.maxPercent - a.maxPercent)[0];
  return running
    ? { maxPercent: running.maxPercent, endsAt: running.endsAt }
    : null;
}

/**
 * What the F1 Store card shows this visitor, from their own regional catalog:
 * the products for one store page, and the store-wide sale if one is running.
 * `GET /api/f1-store/items?page=esteban-ocon`; without `page`, only the sale.
 *
 * Read in the browser after the page loads rather than rendered into it,
 * because the guide is cached once for everyone and the products differ by
 * country. `private` for the same reason: a shared cache would hand every
 * visitor the first visitor's shop.
 *
 * Every failure answers with nothing to show, never an error: the card already
 * has a plain store link, and that is the right page for a visitor whose shop
 * has nothing to show.
 */
export default async function handler(event: RouteEvent) {
  const page = new URL(event.req.url).searchParams.get('page');
  const headers = event.req.headers;
  const catalogId = f1StoreCatalogFor(
    headers.get('cf-ipcountry'),
    headers.get('accept-language'),
  );

  // Separately caught, so a failed sale read does not cost the products.
  const [items, sale] = await Promise.all([
    page && PAGE_PATTERN.test(page) && catalogId
      ? getServerConvexClient()
          .query(api.storeProducts.forPage, {
            page,
            catalogId,
            limit: ITEM_LIMIT,
          })
          .catch((error: unknown) => {
            captureServerException(error, { name: 'f1_store.items' });
            return [];
          })
      : [],
    catalogId
      ? currentSale(catalogId).catch((error: unknown) => {
          captureServerException(error, { name: 'f1_store.sale' });
          return null;
        })
      : null,
  ]);

  return Response.json(
    { items, sale },
    {
      headers: {
        'cache-control': 'private, max-age=600',
        'x-robots-tag': 'noindex',
      },
    },
  );
}
