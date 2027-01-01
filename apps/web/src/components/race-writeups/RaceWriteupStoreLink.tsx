import { ArrowUpRight } from 'lucide-react';
import { useEffect, useState } from 'react';

import { secondaryButtonStyles } from '@/components/Button/Button';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { TEAM_COLORS } from '@/lib/teamColors';

/**
 * Our redirect to the F1 Store, not the Impact link itself. The store is five
 * regional shops and the bare Impact link always opened the EU one, in French,
 * whoever clicked. `server/routes/go/f1-store.get.ts` picks the shop for the
 * visitor's country and wraps it in the tracking link.
 */
export const F1_STORE_LINK = '/go/f1-store';

type StorePlacement =
  | 'news'
  | 'footer'
  | 'guide'
  | 'standings'
  | 'calendar'
  | 'line_up';

/**
 * Store pages the redirect will open, mirroring `F1_STORE_PAGES` in
 * `server/lib/f1Store.ts`. A key the server does not know falls back to the
 * front page, so a mismatch costs the deep link, never the click.
 */
export type F1StorePage = 'esteban-ocon';

/**
 * Every key with synced product tiles (`STORE_PRODUCT_PAGES` in
 * `apps/backend/convex/storeProducts.ts`). The ones that are not also an
 * {@link F1StorePage} have no store page we could confirm, so their button
 * opens the store's front page and the tiles carry the deep links.
 */
export type StoreProductPage =
  | F1StorePage
  | 'kimi-antonelli'
  | 'calendars-2027';

/**
 * Shared by both placements. `rel="sponsored"` is Google's required marking for
 * a paid link, and the redirect hop does not change that.
 *
 * The click is measured because the case for keeping it is a number: Impact
 * reports sales, PostHog reports whether anyone clicks at all, and `placement`
 * says which of the two placements earned it. The event has no race property
 * because PostHog already records the page's URL on it.
 */
function storeLinkProps(
  placement: StorePlacement,
  page?: StoreProductPage,
  onSale = false,
) {
  return {
    href: page ? `${F1_STORE_LINK}?page=${page}` : F1_STORE_LINK,
    target: '_blank',
    rel: 'sponsored noopener',
    onClick: () =>
      captureAnalyticsEvent('race_writeup_store_link_clicked', {
        placement,
        ...(page ? { page } : {}),
        ...(onSale ? { sale: true } : {}),
      }),
  } as const;
}

const DISCLOSURE = 'We earn a commission on purchases made through this link.';

/**
 * The store as one block after the weekend's news. It says it is an affiliate
 * link before the heading, because a reader has to know that before they click.
 *
 * `storePage` is the race's slug. When the store sells merch named for the
 * race (Singapore's special-edition kit, Mexico's skull graphics), the
 * visitor's own shop's pieces replace the team colours after the page loads
 * (`apps/backend/convex/storeProducts.ts`).
 *
 * While the store runs a store-wide sale, the sale is the heading, with its
 * end date, whether or not there are products under it
 * (`apps/backend/convex/storeSales.ts`, `docs/f1-store.md`).
 *
 * Inherits its text colour, so it works on the night and on the reading
 * surface. Not a shop page and not a section: see `docs/seo-content-policy.md`.
 */
export function RaceWriteupStoreCard({
  wide = false,
  storePage,
  placement = 'news',
}: {
  /** The full width of the page: the button sits beside the words. */
  wide?: boolean;
  storePage?: string;
  /** Where the card sits, for the click event. */
  placement?: StorePlacement;
}) {
  const { products, sale } = useStoreCard(storePage);
  const hasProducts = products.length > 0;
  const beside = wide && !hasProducts;

  return (
    <article
      className={`flex flex-col gap-4 rounded-2xl border-4 border-ink p-4 sm:p-5 ${
        beside ? 'sm:flex-row sm:items-center sm:gap-10' : ''
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-xs text-text-muted">
          {hasProducts ? 'Affiliate links' : 'Affiliate link'}
        </p>
        <h3 className="mt-1 text-xl leading-tight font-extrabold tracking-tight">
          {sale
            ? `Up to ${sale.maxPercent}% off at the F1 Store`
            : hasProducts
              ? 'Race merch at the F1 Store'
              : 'Team kit at the F1 Store'}
        </h3>
        {sale ? (
          <p className="mt-1 text-sm">Sale ends {formatDay(sale.endsAt)}</p>
        ) : null}
        <StoreProductList
          products={products}
          className={`mt-3 grid gap-2 ${wide ? 'sm:grid-cols-3' : ''}`}
          columns={wide}
          onClick={() =>
            captureAnalyticsEvent('race_writeup_store_link_clicked', {
              placement,
              page: storePage,
              product: true,
              ...(sale ? { sale: true } : {}),
            })
          }
        />
        {hasProducts ? null : (
          <div className="mt-3 flex flex-wrap gap-1" aria-hidden>
            {Object.entries(TEAM_COLORS).map(([team, colour]) => (
              <span
                key={team}
                className="h-7 w-4 rounded-sm border-2 border-ink"
                style={{ background: colour }}
              />
            ))}
          </div>
        )}
      </div>
      <div
        className={
          beside ? 'sm:max-w-64' : hasProducts && wide ? 'sm:max-w-80' : ''
        }
      >
        <a
          {...storeLinkProps(placement, undefined, sale !== null)}
          className={`${secondaryButtonStyles('sm')} w-full sm:w-auto`}
        >
          Shop the F1 Store
          <ArrowUpRight aria-hidden />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        <p className="mt-2 text-xs text-text-muted">
          {hasProducts
            ? 'We earn a commission on purchases made through these links.'
            : DISCLOSURE}
        </p>
      </div>
    </article>
  );
}

/**
 * The footer line, for write-ups that have no news grid to hold the card: a
 * finished race, or a weekend with nothing published yet.
 */
export function RaceWriteupStoreLink() {
  return (
    <p className="mt-2">
      Team kit and caps are on the{' '}
      <a {...storeLinkProps('footer')} className="night-link">
        F1 Store
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      . {DISCLOSURE}
    </p>
  );
}

/** One product from the visitor's regional catalog, as `/api/f1-store/items` returns it. */
type StoreProduct = {
  name: string;
  imageUrl: string;
  url: string;
  currentPrice: number;
  originalPrice?: number;
  currency: string;
};

function isStoreProduct(value: unknown): value is StoreProduct {
  const item = value as Partial<StoreProduct> | null;
  return (
    typeof item?.name === 'string' &&
    typeof item.imageUrl === 'string' &&
    typeof item.url === 'string' &&
    item.url.startsWith('https://f1.pxf.io/') &&
    typeof item.currentPrice === 'number' &&
    typeof item.currency === 'string'
  );
}

/** A store-wide sale running in the visitor's own shop. */
type StoreSale = { maxPercent: number; endsAt: number };

/** The end is checked here too: the response may be ten minutes old. */
function isRunningSale(value: unknown): value is StoreSale {
  const sale = value as Partial<StoreSale> | null;
  return (
    typeof sale?.maxPercent === 'number' &&
    typeof sale.endsAt === 'number' &&
    sale.endsAt > Date.now()
  );
}

type StoreCard = { products: StoreProduct[]; sale: StoreSale | null };

const EMPTY_STORE_CARD: StoreCard = { products: [], sale: null };

/**
 * What the visitor's own shop has to show: the products for a store page, and
 * any sale. Empty until it loads and whenever the shop has neither. Fetched
 * after hydration because the page itself is cached for every country at once.
 */
function useStoreCard(page: string | undefined): StoreCard {
  const [card, setCard] = useState(EMPTY_STORE_CARD);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/f1-store/items${page ? `?page=${page}` : ''}`, {
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : {}))
      .then((body: { items?: unknown; sale?: unknown }) => {
        setCard({
          products: Array.isArray(body.items)
            ? body.items.filter(isStoreProduct)
            : [],
          sale: isRunningSale(body.sale) ? body.sale : null,
        });
      })
      .catch(() => {
        // Aborted on unmount, or offline: the plain link still works.
      });
    return () => controller.abort();
  }, [page]);
  return card;
}

/** "17 January", in the visitor's own time zone. */
function formatDay(timestamp: number) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
  }).format(timestamp);
}

function formatPrice(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** The catalog serves 2000px originals; a tile needs a fraction of that. */
function thumbnail(imageUrl: string) {
  try {
    const url = new URL(imageUrl);
    url.searchParams.set('w', '240');
    return url.toString();
  } catch {
    return imageUrl;
  }
}

/**
 * Products as tiles: photo, name, price, and the sale's original price struck
 * through. Renders nothing for an empty list, so a caller can place it
 * unconditionally and keep its own fallback copy.
 */
function StoreProductList({
  products,
  className,
  onClick,
  columns = false,
}: {
  products: StoreProduct[];
  className: string;
  onClick: () => void;
  /**
   * Photo above the name, for tiles laid side by side. Beside the name, a
   * third of a card's width left room for two words of "Audi F1 adidas
   * Special Edition Singapore GP Team Cap". From `sm` up only: stacked one
   * column wide on a phone, three full-width photos were a screen and a half
   * of shop, so a phone keeps the compact row.
   */
  columns?: boolean;
}) {
  if (products.length === 0) {
    return null;
  }
  return (
    <ul className={className}>
      {products.map((product) => (
        <li key={product.url}>
          <a
            href={product.url}
            target="_blank"
            rel="sponsored noopener"
            onClick={onClick}
            className={`group flex items-center gap-3 rounded-xl border border-border p-2 ${columns ? 'h-full sm:flex-col sm:items-stretch' : ''}`}
          >
            {/* White behind the photo: the catalog shoots products on white,
                and a dark surface around a white square reads as a hole in
                the card. */}
            <img
              src={thumbnail(product.imageUrl)}
              alt=""
              width={72}
              height={72}
              loading="lazy"
              decoding="async"
              className={`size-18 shrink-0 rounded-sm bg-white object-contain ${
                columns ? 'sm:h-32 sm:w-full' : ''
              }`}
            />
            <span className="min-w-0">
              <span className="line-clamp-2 text-sm group-hover:underline">
                {/* The upstream catalog misspells Norris; correct the display
                    name here so catalog refreshes keep the correction. */}
                {product.name.replace(/\bLando Noris\b/g, 'Lando Norris')}
              </span>
              <span className="mt-1 block text-sm tabular-nums">
                <span className="font-bold">
                  {formatPrice(product.currentPrice, product.currency)}
                </span>
                {/* Strikethrough is not announced, so a screen reader would
                    read a sale as two prices. "was" says which is which. */}
                {product.originalPrice ? (
                  <>
                    <span className="sr-only">, was </span>
                    <s className="ml-2 text-text-muted">
                      {formatPrice(product.originalPrice, product.currency)}
                    </s>
                  </>
                ) : null}
              </span>
              <span className="sr-only"> (opens in a new tab)</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * One store page inside a guide's driver card: the products the visitor's
 * own shop has under it, then a line saying what is there and a button to the
 * whole page. The copy is the guide's, because only the guide knows why the
 * merch is worth mentioning (Ocon's, for one, is a leaving driver's last Haas
 * stock).
 *
 * The products come from the store's Impact catalogs, synced by the backend
 * (`storeProducts.ts`), so the photos are ones affiliates may use and each
 * shop shows its own stock in its own currency. Until they load, and in a
 * shop with nothing in stock, the card is just the line and the button: a
 * sold-out item leaves the page on the next sync without anyone editing it.
 */
export function F1StorePageLink({
  page,
  text,
  label,
  placement = 'guide',
}: {
  page: StoreProductPage;
  text: string;
  label: string;
  placement?: StorePlacement;
}) {
  const { products } = useStoreCard(page);

  return (
    <div className="clear-both mt-5 border-t border-border pt-4">
      <StoreProductList
        products={products}
        className="mb-4 grid gap-3"
        onClick={() =>
          captureAnalyticsEvent('race_writeup_store_link_clicked', {
            placement,
            page,
            product: true,
          })
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-text">{text}</p>
        <a
          {...storeLinkProps(placement, page)}
          className={`${secondaryButtonStyles('sm')} shrink-0`}
        >
          {label}
          <ArrowUpRight aria-hidden />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
      <p className="mt-2 text-xs text-text-muted">
        Affiliate links. We earn a commission on purchases made through them.
      </p>
    </div>
  );
}
