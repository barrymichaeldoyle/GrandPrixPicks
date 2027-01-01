/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, internal } from './_generated/api';
import schema from './schema';
import { toStoreSale } from './storeSales';

const modules = import.meta.glob('./**/*.{ts,tsx}');

// The F1 Store's winter sale as Impact returned it on 1 January 2027.
const deal = {
  Id: '315308',
  CampaignId: '11910',
  State: 'ACTIVE',
  Scope: 'ENTIRE_STORE',
  DiscountType: 'PERCENT_MAXIMUM',
  DiscountMaximumPercent: '60',
  DefaultPromoCode: '',
  MinimumPurchaseAmount: '',
  StartDate: '2026-12-17T11:46:44+02:00',
  EndDate: '2027-01-17T14:00:00+02:00',
};

describe('toStoreSale', () => {
  it('reads the percentage and both dates', () => {
    expect(toStoreSale(deal)).toEqual({
      dealId: '315308',
      maxPercent: 60,
      startsAt: Date.UTC(2026, 11, 17, 9, 46, 44),
      endsAt: Date.UTC(2027, 0, 17, 12),
    });
  });

  it.each([
    ['another brand', { CampaignId: '999' }],
    ['part of the store', { Scope: 'SPECIFIC_PRODUCTS' }],
    ['a promo code', { DefaultPromoCode: 'GRID10' }],
    ['a minimum spend', { MinimumPurchaseAmount: '50' }],
    ['no percentage', { DiscountMaximumPercent: '' }],
    ['no end date', { EndDate: '' }],
  ])('drops a deal with %s', (_, change) => {
    expect(toStoreSale({ ...deal, ...change })).toBeNull();
  });
});

describe('sync', () => {
  beforeEach(() => {
    vi.stubEnv('IMPACT_ACCOUNT_SID', 'sid');
    vi.stubEnv('IMPACT_AUTH_TOKEN', 'token');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function stubImpact(stock: Record<string, string>) {
    vi.stubGlobal('fetch', (input: URL) => {
      if (input.pathname.endsWith('/Deals')) {
        return Promise.resolve(Response.json({ Deals: [deal] }));
      }
      const query = input.searchParams.get('Query') ?? '';
      const id = /CatalogId = (\d+) AND DiscountPercentage >= 60$/.exec(
        query,
      )?.[1];
      return Promise.resolve(
        Response.json({
          Items:
            id && id in stock
              ? [{ CatalogId: id, StockAvailability: stock[id] }]
              : [],
        }),
      );
    });
  }

  it('announces the sale only where the shop has stock at that discount', async () => {
    stubImpact({ '6648': 'InStock', '6651': '', '6652': 'OutOfStock' });
    const t = convexTest(schema, modules);
    await t.action(internal.storeSales.sync, {});

    async function percents(catalogId: string) {
      const sales = await t.query(api.storeSales.forCatalog, { catalogId });
      return sales.map((sale) => sale.maxPercent);
    }
    expect(await percents('6648')).toEqual([60]);
    expect(await percents('6651')).toEqual([60]);
    expect(await percents('6652')).toEqual([]);
    expect(await percents('6653')).toEqual([]);
  });

  it('replaces the last sync, and keeps it when Impact fails', async () => {
    stubImpact({ '6648': 'InStock' });
    const t = convexTest(schema, modules);
    await t.action(internal.storeSales.sync, {});
    await t.action(internal.storeSales.sync, {});

    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response('', { status: 500 })),
    );
    await expect(t.action(internal.storeSales.sync, {})).rejects.toThrow();
    expect(
      await t.query(api.storeSales.forCatalog, { catalogId: '6648' }),
    ).toHaveLength(1);
  });
});
