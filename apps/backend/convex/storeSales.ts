import { v } from 'convex/values';

import { internal } from './_generated/api';
import { internalAction, internalMutation, query } from './_generated/server';
import { F1_STORE_CAMPAIGN_ID, fetchImpact } from './storeProducts';

/**
 * Store-wide F1 Store sales, read from the deals the store publishes to its
 * Impact partners, so the affiliate card can say a sale is on
 * (`docs/f1-store.md`).
 *
 * A deal does not say which of the regional shops it covers. Each catalog's
 * own prices answer that: the sale is announced only in a shop that has
 * something in stock at the advertised discount.
 */

/** Every F1 Store catalog, mirroring `catalogs` in `apps/web/server/lib/f1Store.ts`. */
const CATALOG_IDS = ['6648', '6649', '6650', '6651', '6652', '6653'];

/** Enough rows to find one in stock among the deepest discounts. */
const DISCOUNT_SAMPLE = 100;
/** More running store-wide sales than the store could plausibly have. */
const MAX_SALES = 10;

type ImpactDeal = {
  Id?: string;
  CampaignId?: string;
  State?: string;
  Scope?: string;
  DiscountType?: string;
  DiscountMaximumPercent?: string;
  DefaultPromoCode?: string;
  MinimumPurchaseAmount?: string;
  StartDate?: string;
  EndDate?: string;
};

const sale = v.object({
  dealId: v.string(),
  maxPercent: v.number(),
  startsAt: v.number(),
  endsAt: v.number(),
  catalogIds: v.array(v.string()),
});

/**
 * A deal as a sale, or null for one the card cannot state in full. "Up to 60%
 * off" is the whole truth only for a store-wide percentage with no code and
 * no minimum spend. A deal with no end date is dropped too, because nothing
 * would take it down if the sync stopped.
 */
export function toStoreSale(
  deal: ImpactDeal,
): Omit<typeof sale.type, 'catalogIds'> | null {
  const maxPercent = Number(deal.DiscountMaximumPercent);
  const startsAt = Date.parse(deal.StartDate ?? '');
  const endsAt = Date.parse(deal.EndDate ?? '');
  if (
    !deal.Id ||
    deal.CampaignId !== F1_STORE_CAMPAIGN_ID ||
    deal.State !== 'ACTIVE' ||
    deal.Scope !== 'ENTIRE_STORE' ||
    deal.DiscountType !== 'PERCENT_MAXIMUM' ||
    deal.DefaultPromoCode ||
    Number(deal.MinimumPurchaseAmount || 0) > 0 ||
    !Number.isInteger(maxPercent) ||
    maxPercent <= 0 ||
    maxPercent >= 100 ||
    !Number.isFinite(startsAt) ||
    !Number.isFinite(endsAt)
  ) {
    return null;
  }
  return { dealId: deal.Id, maxPercent, startsAt, endsAt };
}

async function catalogHasDiscount(catalogId: string, percent: number) {
  const body = (await fetchImpact('Catalogs/ItemSearch', {
    Query: `CatalogId = ${catalogId} AND DiscountPercentage >= ${percent}`,
    PageSize: String(DISCOUNT_SAMPLE),
  })) as { Items?: { CatalogId?: string; StockAvailability?: string }[] };
  return (body.Items ?? []).some(
    (item) =>
      item.CatalogId === catalogId && item.StockAvailability !== 'OutOfStock',
  );
}

/**
 * Refreshes the sales. Any failed request throws and keeps the previous rows:
 * each carries its own end, so a stale one still stops on time.
 */
export const sync = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const body = (await fetchImpact(
      `Campaigns/${F1_STORE_CAMPAIGN_ID}/Deals`,
    )) as { Deals?: ImpactDeal[] };
    if (!Array.isArray(body.Deals)) {
      throw new Error('Impact deals response had no Deals list');
    }
    const sales = [];
    for (const deal of body.Deals.flatMap((item) => toStoreSale(item) ?? [])) {
      const backed = await Promise.all(
        CATALOG_IDS.map((id) => catalogHasDiscount(id, deal.maxPercent)),
      );
      sales.push({
        ...deal,
        catalogIds: CATALOG_IDS.filter((_, index) => backed[index]),
      });
    }
    await ctx.runMutation(internal.storeSales.replaceAll, {
      sales: sales.slice(0, MAX_SALES),
    });
    return null;
  },
});

export const replaceAll = internalMutation({
  args: { sales: v.array(sale) },
  returns: v.null(),
  handler: async (ctx, { sales }) => {
    for (const row of await ctx.db.query('storeSales').take(MAX_SALES)) {
      await ctx.db.delete('storeSales', row._id);
    }
    const syncedAt = Date.now();
    for (const row of sales) {
      await ctx.db.insert('storeSales', { ...row, syncedAt });
    }
    return null;
  },
});

/**
 * Sales in one catalog, with their dates. The caller compares them with the
 * clock: a query that read the time would be cached with the old answer.
 *
 * Public for the same reason as `storeProducts.forPage`.
 */
export const forCatalog = query({
  args: { catalogId: v.string() },
  returns: v.array(sale.omit('dealId', 'catalogIds')),
  handler: async (ctx, { catalogId }) => {
    const rows = await ctx.db.query('storeSales').take(MAX_SALES);
    return rows
      .filter((row) => row.catalogIds.includes(catalogId))
      .map(({ maxPercent, startsAt, endsAt }) => ({
        maxPercent,
        startsAt,
        endsAt,
      }));
  },
});
