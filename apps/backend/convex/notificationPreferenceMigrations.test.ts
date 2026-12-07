/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';

import { api, internal } from './_generated/api';
import schema from './schema';
import {
  emailReminderMode,
  resolvedNotificationSettings,
  shouldEmailReminder,
} from './lib/notificationChannels';
import { SEASON_UPDATES_INTRODUCED_AT } from './notificationPreferenceMigrations';

const modules = import.meta.glob('./**/*.ts');
const BEFORE = SEASON_UPDATES_INTRODUCED_AT - 86_400_000;
const AFTER = SEASON_UPDATES_INTRODUCED_AT + 86_400_000;

describe('normalizeNotificationPreferences', () => {
  it('keeps every account behaving as before and drops the legacy fields', async () => {
    const t = convexTest(schema, modules);
    const ids = await t.run(async (ctx) => {
      const base = { createdAt: BEFORE, updatedAt: BEFORE };
      return {
        none: await ctx.db.insert('users', {
          clerkUserId: 'none',
          predictionReminderChannel: 'none',
          resultsNotificationChannel: 'none',
          ...base,
        }),
        both: await ctx.db.insert('users', {
          clerkUserId: 'both',
          predictionReminderChannel: 'both',
          pushNews: true,
          ...base,
        }),
        untouched: await ctx.db.insert('users', {
          clerkUserId: 'untouched',
          ...base,
        }),
      };
    });
    const before = await t.run(async (ctx) =>
      Object.fromEntries(
        await Promise.all(
          Object.entries(ids).map(async ([key, id]) => {
            const user = (await ctx.db.get(id))!;
            return [
              key,
              {
                settings: resolvedNotificationSettings(user),
                emailWithPush: shouldEmailReminder(user, true),
              },
            ] as const;
          }),
        ),
      ),
    );

    await t.mutation(
      internal.notificationPreferenceMigrations
        .normalizeNotificationPreferences,
      {},
    );

    await t.run(async (ctx) => {
      for (const [key, id] of Object.entries(ids)) {
        const user = (await ctx.db.get(id))!;
        const { emailSeasonUpdates, ...settings } =
          resolvedNotificationSettings(user);
        const { emailSeasonUpdates: _ignored, ...previous } =
          before[key]!.settings;
        expect(settings, key).toEqual(previous);
        expect(shouldEmailReminder(user, true), key).toBe(
          before[key]!.emailWithPush,
        );
        expect(user.predictionReminderChannel, key).toBeUndefined();
        expect(user.resultsNotificationChannel, key).toBeUndefined();
        expect(user.pushNews, key).toBeUndefined();
        expect(emailSeasonUpdates, key).toBe(key !== 'none');
      }
    });
  });

  it('turns season update emails off only for older accounts with every email off', async () => {
    const t = convexTest(schema, modules);
    const ids = await t.run(async (ctx) => ({
      allOff: await ctx.db.insert('users', {
        clerkUserId: 'all-off',
        emailPredictionReminders: false,
        emailResults: false,
        createdAt: BEFORE,
        updatedAt: BEFORE,
      }),
      resultsOn: await ctx.db.insert('users', {
        clerkUserId: 'results-on',
        emailPredictionReminders: false,
        createdAt: BEFORE,
        updatedAt: BEFORE,
      }),
      newer: await ctx.db.insert('users', {
        clerkUserId: 'newer',
        emailPredictionReminders: false,
        emailResults: false,
        createdAt: AFTER,
        updatedAt: AFTER,
      }),
    }));
    function run() {
      return t.mutation(
        internal.notificationPreferenceMigrations
          .normalizeNotificationPreferences,
        {},
      );
    }
    await run();
    await run();
    await t.run(async (ctx) => {
      expect((await ctx.db.get(ids.allOff))?.emailSeasonUpdates).toBe(false);
      expect((await ctx.db.get(ids.resultsOn))?.emailSeasonUpdates).toBe(
        undefined,
      );
      expect((await ctx.db.get(ids.newer))?.emailSeasonUpdates).toBe(undefined);
    });
  });
});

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
