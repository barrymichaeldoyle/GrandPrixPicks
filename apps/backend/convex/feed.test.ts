import { describe, expect, it, vi } from 'vitest';

import type { Id } from './_generated/dataModel';
import {
  buildFilteredFeedPage,
  getPersonalizedFeedPageData,
  getSessionLockAt,
  isSessionLockedAt,
} from './feed';
import { formatFeedSort } from './lib/feedSort';

const MAX_FEED_SIZE = 40;
const FEED_SCAN_BATCH_SIZE = MAX_FEED_SIZE;
const MAX_FEED_SCAN_BATCHES = 5;

type FeedEvent = {
  _id: Id<'feedEvents'>;
  type: 'score_published' | 'joined_league' | 'streak_milestone';
  userId: Id<'users'>;
  streakCount?: number;
  createdAt: number;
  feedSort: string;
};

/** Every event in these tests shares one weekend, so only time orders them. */
function sortKey(createdAt: number): string {
  return formatFeedSort({ season: 2026, round: 1 }, createdAt);
}

function userId(id: string): Id<'users'> {
  return id as Id<'users'>;
}

function feedEventId(id: string): Id<'feedEvents'> {
  return id as Id<'feedEvents'>;
}

function makeEvent(
  id: string,
  owner: string,
  createdAt: number,
  type: FeedEvent['type'] = 'score_published',
): FeedEvent {
  return {
    _id: feedEventId(id),
    type,
    userId: userId(owner),
    streakCount: type === 'streak_milestone' ? 5 : undefined,
    createdAt,
    feedSort: sortKey(createdAt),
  };
}

function makeCtx(pagesByCreatedAt: Record<string, FeedEvent[]>) {
  const take = vi.fn(async (numItems: number) => {
    const range = queryRangeState.current;
    const key = range === null ? '__start__' : String(range);
    const page = pagesByCreatedAt[key];
    if (!page) {
      throw new Error(`Unexpected createdAt range ${key}`);
    }
    return page.slice(0, numItems);
  });

  const queryRangeState: { current: number | null } = { current: null };

  const ctx = {
    db: {
      query: vi.fn(() => ({
        withIndex: vi.fn(
          (
            _indexName: string,
            cb?: (q: {
              lte: (_field: string, value: string) => unknown;
            }) => unknown,
          ) => {
            queryRangeState.current = null;
            if (cb) {
              cb({
                lte: (_field: string, value: string) => {
                  queryRangeState.current = Number(
                    value.slice(value.indexOf(':') + 1),
                  );
                  return null;
                },
              });
            }
            return {
              order: vi.fn(() => ({
                take,
              })),
            };
          },
        ),
      })),
    },
  };

  return { ctx, take };
}

function makeAsyncIterable<T>(values: T[]) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const value of values) {
        yield value;
      }
    },
  };
}

function makePersonalizedFeedCtx({
  events,
  followees,
}: {
  events: FeedEvent[];
  followees: Array<{ followeeId: Id<'users'> }>;
}) {
  const query = vi.fn((table: string) => {
    if (table === 'follows') {
      return { withIndex: vi.fn(() => makeAsyncIterable(followees)) };
    }
    if (table === 'feedEvents') {
      return {
        withIndex: vi.fn(
          (
            _indexName: string,
            cb?: (q: {
              lte: (_field: string, value: string) => unknown;
            }) => unknown,
          ) => {
            let upperBound: string | null = null;
            cb?.({
              lte: (_field: string, value: string) => {
                upperBound = value;
                return null;
              },
            });
            const filtered =
              upperBound === null
                ? events
                : events.filter((event) => event.feedSort <= upperBound!);
            return {
              order: vi.fn(() => ({
                take: vi.fn(async (numItems: number) =>
                  filtered.slice(0, numItems),
                ),
              })),
            };
          },
        ),
      };
    }
    throw new Error(`Unexpected table ${table}`);
  });
  return { db: { get: vi.fn(async () => null), query } };
}

describe('buildFilteredFeedPage', () => {
  it('uses opaque cursors so same-timestamp events can appear on later pages', async () => {
    const allowed = userId('u1');
    const pagesByCreatedAt = {
      __start__: [
        ...Array.from({ length: MAX_FEED_SIZE }, (_, index) =>
          makeEvent(`page1-${index}`, 'u1', 1_000),
        ),
        makeEvent('page2-tied', 'u1', 1_000),
      ],
      '1000': [
        ...Array.from({ length: MAX_FEED_SIZE }, (_, index) =>
          makeEvent(`page1-${index}`, 'u1', 1_000),
        ),
        makeEvent('page2-tied', 'u1', 1_000),
      ],
    };

    const { ctx, take } = makeCtx(pagesByCreatedAt);

    const firstPage = await buildFilteredFeedPage(
      ctx as never,
      new Set([allowed]),
      null,
    );
    const secondPage = await buildFilteredFeedPage(
      ctx as never,
      new Set([allowed]),
      firstPage.nextCursor,
    );

    expect(firstPage.page).toHaveLength(MAX_FEED_SIZE);
    expect(firstPage.nextCursor).toBe(
      JSON.stringify({
        feedSort: sortKey(1_000),
        seenEventIdsAtKey: Array.from(
          { length: MAX_FEED_SIZE },
          (_, index) => `page1-${index}`,
        ),
      }),
    );
    expect(secondPage.page.map((event) => event._id)).toEqual([
      feedEventId('page2-tied'),
    ]);
    expect(secondPage.hasMore).toBe(false);
    expect(take).toHaveBeenNthCalledWith(
      1,
      FEED_SCAN_BATCH_SIZE * MAX_FEED_SCAN_BATCHES,
    );
    expect(take).toHaveBeenNthCalledWith(
      2,
      FEED_SCAN_BATCH_SIZE * MAX_FEED_SCAN_BATCHES + MAX_FEED_SIZE,
    );
  });

  it('keeps the global scan bounded when relevant events are sparse', async () => {
    const pagesByCreatedAt = {
      __start__: Array.from(
        { length: FEED_SCAN_BATCH_SIZE * MAX_FEED_SCAN_BATCHES },
        (_, index) =>
          makeEvent(
            `event-${index}`,
            index % FEED_SCAN_BATCH_SIZE === 0 ? 'allowed' : `other-${index}`,
            10_000 - index,
          ),
      ),
    };

    const { ctx, take } = makeCtx(pagesByCreatedAt);

    const result = await buildFilteredFeedPage(
      ctx as never,
      new Set([userId('allowed')]),
      null,
    );

    expect(result.page).toHaveLength(MAX_FEED_SCAN_BATCHES);
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).toBe(
      JSON.stringify({
        feedSort: sortKey(9_801),
        seenEventIdsAtKey: ['event-199'],
      }),
    );
    expect(take).toHaveBeenCalledTimes(1);
  });

  it('excludes legacy events without letting them consume page capacity', async () => {
    const visibleEvents = Array.from({ length: MAX_FEED_SIZE }, (_, index) =>
      makeEvent(`visible-${index}`, 'u1', 10_000 - index),
    );
    const pagesByCreatedAt = {
      __start__: [
        makeEvent('streak', 'u1', 20_000, 'streak_milestone'),
        makeEvent('league-join', 'u1', 19_000, 'joined_league'),
        ...visibleEvents,
      ],
    };

    const { ctx } = makeCtx(pagesByCreatedAt);
    const result = await buildFilteredFeedPage(
      ctx as never,
      new Set([userId('u1')]),
      null,
    );

    expect(result.page).toHaveLength(MAX_FEED_SIZE);
    expect(result.page.map((event) => event._id)).not.toContain(
      feedEventId('streak'),
    );
    expect(result.page.map((event) => event._id)).not.toContain(
      feedEventId('league-join'),
    );
  });

  it('treats an invalid cursor as a fresh feed request', async () => {
    const pagesByCreatedAt = {
      __start__: [makeEvent('fresh-1', 'u1', 2_000)],
    };

    const { ctx, take } = makeCtx(pagesByCreatedAt);

    const result = await buildFilteredFeedPage(
      ctx as never,
      new Set([userId('u1')]),
      'not-json',
    );

    expect(result.page.map((event) => event._id)).toEqual([
      feedEventId('fresh-1'),
    ]);
    expect(result.hasMore).toBe(false);
    expect(result.nextCursor).toBeNull();
    expect(take).toHaveBeenCalledOnce();
  });

  it('carries a scan cursor forward when the first window has no allowed events', async () => {
    const pagesByCreatedAt = {
      __start__: Array.from(
        { length: FEED_SCAN_BATCH_SIZE * MAX_FEED_SCAN_BATCHES },
        (_, index) => makeEvent(`other-${index}`, 'other', 20_000 - index),
      ),
    };

    const { ctx } = makeCtx(pagesByCreatedAt);

    const result = await buildFilteredFeedPage(
      ctx as never,
      new Set([userId('allowed')]),
      null,
    );

    expect(result.page).toEqual([]);
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).toBe(
      JSON.stringify({
        feedSort: sortKey(19_801),
        seenEventIdsAtKey: ['other-199'],
      }),
    );
  });
});

describe('getPersonalizedFeedPageData', () => {
  it('returns only viewer/followed events and preserves nextCursor for load more', async () => {
    const viewer = {
      _id: userId('viewer'),
      clerkUserId: 'viewer',
      createdAt: 0,
      updatedAt: 0,
    };
    const ctx = makePersonalizedFeedCtx({
      // Ten follows, so the stream is not topped up with nearby players:
      // that path has its own test in `feed.audience.test.ts`.
      followees: [
        'followed',
        ...Array.from({ length: 9 }, (_, index) => `f${index + 2}`),
      ].map((id) => ({ followeeId: userId(id) })),
      events: [
        makeEvent('event-1', 'followed', 300),
        makeEvent('event-2', 'other', 200),
        makeEvent('event-3', 'viewer', 100),
      ],
    });

    const result = await getPersonalizedFeedPageData(
      ctx as never,
      viewer as never,
      null,
    );

    expect(result.events.map((event) => event._id)).toEqual([
      feedEventId('event-1'),
      feedEventId('event-3'),
    ]);
    expect(result.hasMore).toBe(false);
    expect(result.nextCursor).toBeNull();
    expect(result.sessions).toEqual({});
  });
});

describe('session lock helpers', () => {
  const race = {
    qualiLockAt: 1000,
    sprintQualiLockAt: 2000,
    sprintLockAt: 3000,
    predictionLockAt: 4000,
  };

  it('maps session types to the correct lock timestamps', () => {
    expect(getSessionLockAt(race, 'quali')).toBe(1000);
    expect(getSessionLockAt(race, 'sprint_quali')).toBe(2000);
    expect(getSessionLockAt(race, 'sprint')).toBe(3000);
    expect(getSessionLockAt(race, 'race')).toBe(4000);
  });

  it('treats sessions as locked only at or after lock time', () => {
    expect(isSessionLockedAt(race, 'quali', 999)).toBe(false);
    expect(isSessionLockedAt(race, 'quali', 1000)).toBe(true);
    expect(isSessionLockedAt(race, 'race', 3999)).toBe(false);
    expect(isSessionLockedAt(race, 'race', 4000)).toBe(true);
  });
});
