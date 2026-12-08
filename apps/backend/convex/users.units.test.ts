/// <reference types="vite/client" />

import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';

import { api } from './_generated/api';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

describe('units setting', () => {
  it('is absent until the player chooses, which means automatic', async () => {
    const t = convexTest(schema, modules);
    const player = t.withIdentity({ subject: 'player' });
    await player.mutation(api.users.syncProfile, { locale: 'en-US' });

    const me = await player.query(api.users.me, {});
    expect(me?.units).toBeUndefined();
  });

  it('saves a choice and returns to automatic on null', async () => {
    const t = convexTest(schema, modules);
    const player = t.withIdentity({ subject: 'player' });
    await player.mutation(api.users.syncProfile, {});

    await player.mutation(api.users.updateRegionalSettings, { units: 'uk' });
    expect((await player.query(api.users.me, {}))?.units).toBe('uk');

    await player.mutation(api.users.updateRegionalSettings, { units: null });
    expect((await player.query(api.users.me, {}))?.units).toBeUndefined();
  });

  it('leaves the other regional settings alone', async () => {
    const t = convexTest(schema, modules);
    const player = t.withIdentity({ subject: 'player' });
    await player.mutation(api.users.syncProfile, {});
    await player.mutation(api.users.updateRegionalSettings, {
      timezone: 'Europe/London',
      locale: 'en-GB',
    });

    await player.mutation(api.users.updateRegionalSettings, { units: 'us' });

    const me = await player.query(api.users.me, {});
    expect(me).toMatchObject({
      timezone: 'Europe/London',
      locale: 'en-GB',
      units: 'us',
    });
  });

  it('refuses a value that is not a unit system', async () => {
    const t = convexTest(schema, modules);
    const player = t.withIdentity({ subject: 'player' });
    await player.mutation(api.users.syncProfile, {});

    await expect(
      player.mutation(api.users.updateRegionalSettings, {
        // @ts-expect-error TRMNL's setting is not a player choice.
        units: 'imperial',
      }),
    ).rejects.toThrow();
  });
});
