import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, unknown>();

vi.mock('./storage', () => ({
  getStoredJson: vi.fn(async (key: string) => store.get(key) ?? null),
  setStoredJson: vi.fn(async (key: string, value: unknown) => {
    store.set(key, value);
  }),
  removeStoredValue: vi.fn(async (key: string) => {
    store.delete(key);
  }),
  listStoredKeys: vi.fn(async (prefix: string) =>
    [...store.keys()].filter((key) => key.startsWith(prefix)),
  ),
}));

import {
  clearAllSeasonPicksDrafts,
  listPendingSeasonPicksDrafts,
  loadSeasonPicksDraft,
  saveSeasonPicksDraft,
} from './seasonPicksDraft';

const FIVE = ['a', 'b', 'c', 'd', 'e'];

beforeEach(() => {
  store.clear();
});

describe('season picks drafts', () => {
  it('submits only a complete set the guest pressed Save on', async () => {
    await saveSeasonPicksDraft(2027, {
      topFive: FIVE,
      teammatePicks: [],
      awaitingAccount: false,
    });
    expect(await listPendingSeasonPicksDrafts()).toEqual([]);

    await saveSeasonPicksDraft(2027, {
      topFive: FIVE.slice(0, 4),
      teammatePicks: [],
      awaitingAccount: true,
    });
    expect(await listPendingSeasonPicksDrafts()).toEqual([]);

    const draft = {
      topFive: FIVE,
      teammatePicks: [{ team: 'McLaren', driverId: 'a' }],
      awaitingAccount: true,
    };
    await saveSeasonPicksDraft(2027, draft);
    expect(await listPendingSeasonPicksDrafts()).toEqual([
      { ...draft, season: 2027 },
    ]);
  });

  it('clears season drafts at sign-out and leaves other keys alone', async () => {
    store.set('gpp:draft:connected:monaco-gp:race', {});
    await saveSeasonPicksDraft(2027, {
      topFive: FIVE,
      teammatePicks: [],
      awaitingAccount: true,
    });
    await clearAllSeasonPicksDrafts();
    expect(await loadSeasonPicksDraft(2027)).toBeNull();
    expect(store.size).toBe(1);
  });
});
