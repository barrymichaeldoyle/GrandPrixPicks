import { v } from 'convex/values';

import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { internalMutation } from './_generated/server';
import { resolvedNotificationSettings } from './lib/notificationChannels';

const BATCH_SIZE = 100;

/**
 * Accounts made before season updates existed. A player who had already
 * switched off every email by then gets season update emails off too: they
 * never chose to receive a kind of email that did not exist. Accounts made
 * later start with it on and choose for themselves.
 *
 * Set after the deploy that introduced it, so nobody who signed up between
 * the commit and the deploy is missed. A later account caught by it is one
 * that had switched off every email anyway.
 */
export const SEASON_UPDATES_INTRODUCED_AT = Date.UTC(2026, 11, 15);

const LEGACY_FIELDS = [
  'emailReminders',
  'pushReminders',
  'predictionReminderChannel',
  'resultsNotificationChannel',
  'pushNews',
] as const;

/**
 * What one account's preferences become, or null when they are already in the
 * current shape. Exported for the test.
 */
export function normalizedPreferencePatch(user: Doc<'users'>) {
  // Bounce/complaint suppression is a separate fact; resolve the choice alone.
  const resolved = resolvedNotificationSettings({
    ...user,
    emailSuppressed: undefined,
  });
  const patch: Partial<Doc<'users'>> = {};
  if (LEGACY_FIELDS.some((field) => user[field] !== undefined)) {
    // Every resolved value is written, not only those the legacy fields
    // decided: preferPushReminders defaults from whether the email choice was
    // explicit, so writing one without the other would change behaviour.
    Object.assign(patch, {
      emailPredictionReminders: resolved.emailPredictionReminders,
      emailResults: resolved.emailResults,
      preferPushReminders: resolved.preferPushReminders,
      pushPredictionReminders: resolved.pushPredictionReminders,
      pushPredictionLockReminders: resolved.pushPredictionLockReminders,
      pushResults: resolved.pushResults,
      newsPushPreference: resolved.newsPushPreference,
      emailReminders: undefined,
      pushReminders: undefined,
      predictionReminderChannel: undefined,
      resultsNotificationChannel: undefined,
      pushNews: undefined,
    });
  }
  if (
    user.emailSeasonUpdates === undefined &&
    user.createdAt < SEASON_UPDATES_INTRODUCED_AT &&
    !resolved.emailPredictionReminders &&
    !resolved.emailResults
  ) {
    patch.emailSeasonUpdates = false;
  }
  return Object.keys(patch).length === 0 ? null : patch;
}

/**
 * Runs on every deploy (`migrations.config.json`); a second run finds nothing
 * to change.
 */
export const normalizeNotificationPreferences = internalMutation({
  args: {
    cursor: v.optional(v.union(v.string(), v.null())),
    updated: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query('users')
      .paginate({ numItems: BATCH_SIZE, cursor: args.cursor ?? null });
    let updated = args.updated ?? 0;
    for (const user of page.page) {
      const patch = normalizedPreferencePatch(user);
      if (patch) {
        await ctx.db.patch(user._id, { ...patch, updatedAt: Date.now() });
        updated += 1;
      }
    }
    if (page.isDone) {
      console.log(`normalizeNotificationPreferences: updated ${updated}`);
      return null;
    }
    await ctx.scheduler.runAfter(
      0,
      internal.notificationPreferenceMigrations
        .normalizeNotificationPreferences,
      { cursor: page.continueCursor, updated },
    );
    return null;
  },
});
