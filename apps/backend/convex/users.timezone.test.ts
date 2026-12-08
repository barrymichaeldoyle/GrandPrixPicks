/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';

import { api } from './_generated/api';
import { isValidTimeZone } from './lib/auth';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

async function storedTimezone(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const users = await ctx.db.query('users').take(2);
    expect(users).toHaveLength(1);
    return users[0]?.timezone ?? null;
  });
}

describe('timezone sent at sign-in', () => {
  it('knows a real zone from a made-up one', () => {
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('Etc/Unknown')).toBe(false);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
  });

  // Headless browsers and some devices report `Etc/Unknown`. Stored, it made
  // every date formatter on the web throw for that player.
  it('creates the account without an invalid zone, rather than failing', async () => {
    const t = convexTest(schema, modules);
    const player = t.withIdentity({ subject: 'player' });

    await expect(
      player.mutation(api.users.syncProfile, {
        timezone: 'Etc/Unknown',
        locale: 'en-GB',
      }),
    ).resolves.toBeDefined();

    expect(await storedTimezone(t)).toBeNull();
  });

  it('does not fill an existing account with an invalid zone', async () => {
    const t = convexTest(schema, modules);
    const player = t.withIdentity({ subject: 'player' });
    await player.mutation(api.users.syncProfile, {});

    await player.mutation(api.users.syncProfile, { timezone: 'Etc/Unknown' });
    expect(await storedTimezone(t)).toBeNull();

    await player.mutation(api.users.syncProfile, {
      timezone: 'Europe/Madrid',
    });
    expect(await storedTimezone(t)).toBe('Europe/Madrid');
  });

  it('refuses an invalid zone chosen in settings', async () => {
    const t = convexTest(schema, modules);
    const player = t.withIdentity({ subject: 'player' });
    await player.mutation(api.users.syncProfile, {});

    await expect(
      player.mutation(api.users.updateRegionalSettings, {
        timezone: 'Etc/Unknown',
      }),
    ).rejects.toThrow('Invalid timezone');
  });
});
