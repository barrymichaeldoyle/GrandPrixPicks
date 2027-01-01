import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const query = vi.fn();
let sales: unknown[] = [];
vi.mock('convex/browser', () => ({
  ConvexHttpClient: class {
    query = query;
  },
}));
vi.mock('../lib/sentry', () => ({ captureServerException: vi.fn() }));

vi.mock('@convex-generated/api', () => ({
  api: {
    storeProducts: { forPage: 'forPage' },
    storeSales: { forCatalog: 'forCatalog' },
  },
}));

const { default: handler } = await import('../routes/api/f1-store/items.get');

function call(
  query = '?page=esteban-ocon',
  headers: Record<string, string> = {},
) {
  return handler({
    req: new Request(`https://grandprixpicks.com/api/f1-store/items${query}`, {
      headers,
    }),
  });
}

describe('/api/f1-store/items', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_CONVEX_URL', 'https://example.convex.cloud');
    sales = [];
    query.mockImplementation((name: string) =>
      Promise.resolve(name === 'forPage' ? [{ name: 'Cap' }] : sales),
    );
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    query.mockReset();
  });

  it("reads the visitor's own catalog", async () => {
    const response = await call('?page=esteban-ocon', {
      'cf-ipcountry': 'ZA',
    });
    expect(query).toHaveBeenCalledWith('forPage', {
      page: 'esteban-ocon',
      catalogId: '6653',
      limit: 3,
    });
    expect(await response.json()).toEqual({
      items: [{ name: 'Cap' }],
      sale: null,
    });
  });

  it('picks the EU catalog in the browser language', async () => {
    await call('?page=esteban-ocon', {
      'cf-ipcountry': 'DE',
      'accept-language': 'de-DE,de',
    });
    expect(query.mock.calls[0][1].catalogId).toBe('6651');
  });

  it('is private, because the answer depends on the visitor', async () => {
    const response = await call();
    expect(response.headers.get('cache-control')).toContain('private');
  });

  it('answers empty for a shop with no catalog or an unknown page', async () => {
    expect(
      await (await call('?page=esteban-ocon', { 'cf-ipcountry': 'US' })).json(),
    ).toEqual({ items: [], sale: null });
    expect(query).not.toHaveBeenCalled();
    expect(await (await call('?page=..%2Fx')).json()).toEqual({
      items: [],
      sale: null,
    });
    expect(query).not.toHaveBeenCalledWith('forPage', expect.anything());
  });

  it('answers empty when Convex fails', async () => {
    query.mockRejectedValue(new Error('down'));
    expect(await (await call()).json()).toEqual({ items: [], sale: null });
  });

  describe('sale', () => {
    const hour = 60 * 60 * 1000;
    function sale(maxPercent: number, from: number, to: number) {
      const now = Date.now();
      return {
        maxPercent,
        startsAt: now + from * hour,
        endsAt: now + to * hour,
      };
    }

    it('answers with the biggest sale running now, without a page', async () => {
      sales = [
        sale(30, -1, 1),
        sale(60, -1, 1),
        sale(70, 1, 2),
        sale(80, -2, -1),
      ];
      const body = await (await call('', { 'cf-ipcountry': 'GB' })).json();
      expect(query).toHaveBeenCalledWith('forCatalog', { catalogId: '6648' });
      expect(body.items).toEqual([]);
      expect(body.sale).toEqual({
        maxPercent: 60,
        endsAt: (sales[1] as { endsAt: number }).endsAt,
      });
    });

    it('still answers with products when the sale read fails', async () => {
      query.mockImplementation((name: string) =>
        name === 'forPage'
          ? Promise.resolve([{ name: 'Cap' }])
          : Promise.reject(new Error('down')),
      );
      expect(await (await call()).json()).toEqual({
        items: [{ name: 'Cap' }],
        sale: null,
      });
    });
  });
});
