/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import type { DeliverPayload } from './emails/deliverNotificationEmail';
import schema from './schema';

const modules = import.meta.glob('./**/*.ts');

type Ctx = Parameters<Parameters<ReturnType<typeof convexTest>['run']>[0]>[0];
type Session = 'quali' | 'race';

/**
 * What the weekend mails carry for a player whose default picks were, or will
 * be, used (`docs/season-picks.md`), and that they carry nothing new for
 * anyone else.
 */
describe('notificationEmails and default picks', () => {
  beforeEach(() => {
    vi.stubEnv('NOTIFICATION_DELIVERY_ENABLED', 'true');
    vi.stubEnv('CONVEX_SITE_URL', 'https://test.convex.site');
    vi.stubEnv('APP_URL', 'https://grandprixpicks.com');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function seed(
    t: ReturnType<typeof convexTest>,
    status: 'finished' | 'upcoming',
  ) {
    return await t.run(async (ctx) => {
      const now = Date.now();
      const startAt =
        status === 'finished' ? now - 86_400_000 : now + 3_600_000;
      const userId = await ctx.db.insert('users', {
        clerkUserId: 'player',
        username: 'player',
        email: 'player@example.com',
        emailPredictionReminders: true,
        createdAt: 0,
        updatedAt: 0,
      });
      const raceId = await ctx.db.insert('races', {
        season: 2027,
        round: 1,
        name: 'Australian Grand Prix',
        slug: 'australia-2027',
        status,
        hasSprint: false,
        predictionLockAt: startAt,
        raceStartAt: startAt,
        createdAt: 0,
        updatedAt: 0,
      });
      const drivers: Id<'drivers'>[] = [];
      for (const code of ['VER', 'NOR', 'LEC', 'PIA', 'RUS']) {
        drivers.push(
          await ctx.db.insert('drivers', {
            code,
            displayName: code,
            createdAt: 0,
            updatedAt: 0,
          }),
        );
      }
      return { userId, raceId, drivers };
    });
  }

  async function scoredSession(
    ctx: Ctx,
    ids: { userId: Id<'users'>; raceId: Id<'races'>; drivers: Id<'drivers'>[] },
    sessionType: Session,
    source?: 'default',
  ) {
    await ctx.db.insert('predictions', {
      userId: ids.userId,
      raceId: ids.raceId,
      sessionType,
      picks: ids.drivers,
      ...(source ? { source } : {}),
      submittedAt: 0,
      updatedAt: 0,
    });
    await ctx.db.insert('scores', {
      userId: ids.userId,
      raceId: ids.raceId,
      sessionType,
      points: 9,
      createdAt: 0,
      updatedAt: 0,
    });
  }

  async function sendAndReadPayload(
    t: ReturnType<typeof convexTest>,
    ids: { userId: Id<'users'>; raceId: Id<'races'> },
    kind: 'summary' | 'reminder',
  ): Promise<DeliverPayload | undefined> {
    await t.mutation(internal.notificationEmails.queue, {
      userId: ids.userId,
      raceId: ids.raceId,
      kind,
    });
    const [job] = await t.run((ctx) =>
      ctx.db.query('notificationEmails').collect(),
    );
    await t.mutation(internal.notificationEmails.send, { id: job!._id });
    const scheduled = await t.run((ctx) =>
      ctx.db.system
        .query('_scheduled_functions')
        .filter((q) =>
          q.eq(q.field('name'), 'emails/deliverNotificationEmail:deliver'),
        )
        .collect(),
    );
    return (scheduled[0]?.args[0] as { payload: DeliverPayload } | undefined)
      ?.payload;
  }

  it('leaves the summary as it was for a player who picked every session', async () => {
    const t = convexTest(schema, modules);
    const ids = await seed(t, 'finished');
    await t.run(async (ctx) => {
      await scoredSession(ctx, ids, 'quali');
      await scoredSession(ctx, ids, 'race');
    });
    const payload = await sendAndReadPayload(t, ids, 'summary');
    expect(payload?.kind).toBe('summary');
    expect(payload).not.toHaveProperty('defaultPicks');
  });

  it('names the sessions that used default picks, with the settings link', async () => {
    const t = convexTest(schema, modules);
    const ids = await seed(t, 'finished');
    await t.run(async (ctx) => {
      await scoredSession(ctx, ids, 'quali', 'default');
      await scoredSession(ctx, ids, 'race');
    });
    const payload = await sendAndReadPayload(t, ids, 'summary');
    expect(payload).toMatchObject({
      kind: 'summary',
      defaultPicks: { sessions: ['Qualifying'], wholeWeekend: false },
    });
    const { settingsUrl } = (
      payload as Extract<DeliverPayload, { kind: 'summary' }>
    ).defaultPicks!;
    const url = new URL(settingsUrl);
    expect(url.pathname).toBe('/settings');
    expect(url.hash).toBe('#default-picks');
    expect(url.searchParams.get('utm_campaign')).toBe('weekend_summary');
  });

  it('says the whole weekend when every session used them', async () => {
    const t = convexTest(schema, modules);
    const ids = await seed(t, 'finished');
    await t.run(async (ctx) => {
      await scoredSession(ctx, ids, 'quali', 'default');
      await scoredSession(ctx, ids, 'race', 'default');
    });
    const payload = await sendAndReadPayload(t, ids, 'summary');
    expect(payload).toMatchObject({
      defaultPicks: { sessions: ['Qualifying', 'Race'], wholeWeekend: true },
    });
  });

  it('tells a reminder reader with default picks that they will be used', async () => {
    const t = convexTest(schema, modules);
    const ids = await seed(t, 'upcoming');
    await t.run(async (ctx) => {
      await ctx.db.insert('defaultPicks', {
        userId: ids.userId,
        season: 2027,
        topFive: ids.drivers,
        duels: [],
        source: 'manual',
        createdAt: 0,
        updatedAt: 0,
      });
    });
    const payload = await sendAndReadPayload(t, ids, 'reminder');
    expect(payload).toMatchObject({ kind: 'reminder', hasDefaultPicks: true });
  });

  it('leaves the reminder as it was for a reader without default picks', async () => {
    const t = convexTest(schema, modules);
    const ids = await seed(t, 'upcoming');
    const payload = await sendAndReadPayload(t, ids, 'reminder');
    expect(payload?.kind).toBe('reminder');
    expect(payload).not.toHaveProperty('hasDefaultPicks');
  });
});
