/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';

import { api } from './_generated/api';
import schema from './schema';
import {
  emailReminderMode,
  resolvedNotificationSettings,
} from './lib/notificationChannels';

const modules = import.meta.glob('./**/*.ts');
const AFTER = Date.UTC(2026, 11, 16);

describe('season updates and reminder email mode', () => {
  it('push follows results push until chosen', async () => {
    const t = convexTest(schema, modules);
    const user = await t.run(async (ctx) => {
      const id = await ctx.db.insert('users', {
        clerkUserId: 'u',
        pushResults: false,
        createdAt: AFTER,
        updatedAt: AFTER,
      });
      return (await ctx.db.get(id))!;
    });
    expect(resolvedNotificationSettings(user).pushSeasonUpdates).toBe(false);
    expect(
      resolvedNotificationSettings({ ...user, pushSeasonUpdates: true })
        .pushSeasonUpdates,
    ).toBe(true);
    expect(resolvedNotificationSettings(user).emailSeasonUpdates).toBe(true);
    expect(
      resolvedNotificationSettings({ ...user, emailSuppressed: true })
        .emailSeasonUpdates,
    ).toBe(false);
  });

  it('the reminder email choice round-trips through the mutation', async () => {
    const t = convexTest(schema, modules);
    const id = await t.run((ctx) =>
      ctx.db.insert('users', {
        clerkUserId: 'user_mode',
        clerkSubject: 'user_mode',
        createdAt: AFTER,
        updatedAt: AFTER,
      }),
    );
    const viewer = t.withIdentity({ subject: 'user_mode' });
    async function read() {
      return emailReminderMode((await t.run((ctx) => ctx.db.get(id)))!);
    }
    expect(await read()).toBe('when_no_push');
    for (const mode of ['always', 'off', 'when_no_push'] as const) {
      await viewer.mutation(api.users.updateNotificationSettings, {
        emailReminderMode: mode,
      });
      expect(await read()).toBe(mode);
    }
  });
});
