/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

const KEY = 'server-key-for-tests';
const ISSUER = 'https://clerk.example.test';

async function setup() {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert('users', {
      clerkUserId: 'viewer',
      username: 'viewer',
      createdAt: 0,
      updatedAt: 0,
    });
    await ctx.db.insert('users', {
      clerkUserId: 'rival',
      username: 'rival',
      createdAt: 0,
      updatedAt: 0,
    });
  });
  return t;
}

describe('getDashboardPageDataForServer', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns what the same player gets with a token', async () => {
    vi.stubEnv('DASHBOARD_SSR_KEY', KEY);
    const t = await setup();

    const withToken = await t
      .withIdentity({ subject: 'viewer' })
      .query(api.home.getDashboardPageData, {});
    const forServer = await t.query(api.home.getDashboardPageDataForServer, {
      serverKey: KEY,
      issuer: ISSUER,
      subject: 'viewer',
    });

    expect(withToken?.me?.username).toBe('viewer');
    expect(forServer).toEqual(withToken);
  });

  it('answers as the named player, not as whoever is calling', async () => {
    vi.stubEnv('DASHBOARD_SSR_KEY', KEY);
    const t = await setup();

    const forServer = await t
      .withIdentity({ subject: 'viewer' })
      .query(api.home.getDashboardPageDataForServer, {
        serverKey: KEY,
        issuer: ISSUER,
        subject: 'rival',
      });

    expect(forServer?.me?.username).toBe('rival');
  });

  it('is null for a subject with no account', async () => {
    vi.stubEnv('DASHBOARD_SSR_KEY', KEY);
    const t = await setup();

    expect(
      await t.query(api.home.getDashboardPageDataForServer, {
        serverKey: KEY,
        issuer: ISSUER,
        subject: 'nobody',
      }),
    ).toBeNull();
  });

  it('refuses a wrong key', async () => {
    vi.stubEnv('DASHBOARD_SSR_KEY', KEY);
    const t = await setup();

    await expect(
      t.query(api.home.getDashboardPageDataForServer, {
        serverKey: 'server-key-for-tesTs',
        issuer: ISSUER,
        subject: 'viewer',
      }),
    ).rejects.toThrow('Unauthorized server caller');
  });

  it('refuses every caller while no key is configured', async () => {
    vi.stubEnv('DASHBOARD_SSR_KEY', '');
    const t = await setup();

    await expect(
      t.query(api.home.getDashboardPageDataForServer, {
        serverKey: '',
        issuer: ISSUER,
        subject: 'viewer',
      }),
    ).rejects.toThrow('Unauthorized server caller');
  });
});
