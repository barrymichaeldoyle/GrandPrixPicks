import type { Id } from '@convex-generated/dataModel';
import { describe, expect, it } from 'vitest';

import { deriveH2HSelection, topFiveOrder } from './h2hSelection';
import { picksSignature } from './picksSignature';

function d(id: string) {
  return id as Id<'drivers'>;
}

const matchups = [
  { _id: 'm1', driver1: { _id: 'ver' }, driver2: { _id: 'tsu' } },
  { _id: 'm2', driver1: { _id: 'lec' }, driver2: { _id: 'ham' } },
];

function derive(
  overrides: Partial<Parameters<typeof deriveH2HSelection>[0]> = {},
) {
  return deriveH2HSelection({
    matchups,
    explicitPicks: {},
    topFivePositions: undefined,
    existingPicks: undefined,
    persistedSignature: picksSignature({}),
    ...overrides,
  });
}

describe('topFiveOrder', () => {
  it('orders drivers by slot and skips empty slots', () => {
    expect(topFiveOrder({ b: 2, a: 1, c: undefined })).toEqual(['a', 'b']);
    expect(topFiveOrder(undefined)).toEqual([]);
  });
});

describe('deriveH2HSelection', () => {
  it('starts empty on a first entry', () => {
    const result = derive();
    expect(result).toMatchObject({
      selections: {},
      inferredCount: 0,
      totalMatchups: 2,
      selectedCount: 0,
      allSelected: false,
      isFirstEntry: true,
      hasChanges: false,
      hasPlayerChanges: false,
      isUnchangedFromSaved: false,
    });
  });

  it('fills duels the Top 5 answers, without counting them as player changes', () => {
    const result = derive({ topFivePositions: { ver: 1 } });
    expect(result.selections).toEqual({ m1: 'ver' });
    expect([...result.inferredMatchupIds]).toEqual(['m1']);
    expect(result.selectedCount).toBe(1);
    expect(result.hasChanges).toBe(true);
    expect(result.hasPlayerChanges).toBe(false);
  });

  it('lets a tap override an inferred call', () => {
    const result = derive({
      topFivePositions: { ver: 1, lec: 2 },
      explicitPicks: { m1: d('tsu') },
    });
    expect(result.selections).toEqual({ m1: 'tsu', m2: 'lec' });
    expect([...result.inferredMatchupIds]).toEqual(['m2']);
    expect(result.allSelected).toBe(true);
    expect(result.hasPlayerChanges).toBe(true);
  });

  it('reads a full saved card as unchanged', () => {
    const existingPicks = { m1: d('ver'), m2: d('ham') };
    const result = derive({
      existingPicks,
      explicitPicks: existingPicks,
      persistedSignature: picksSignature(existingPicks),
    });
    expect(result.isFirstEntry).toBe(false);
    expect(result.hasChanges).toBe(false);
    expect(result.isUnchangedFromSaved).toBe(true);
  });

  it('reads a first entry as saved once its signature is persisted', () => {
    const picks = { m1: d('ver'), m2: d('ham') };
    const result = derive({
      explicitPicks: picks,
      persistedSignature: picksSignature(picks),
    });
    expect(result.isFirstEntry).toBe(true);
    expect(result.isUnchangedFromSaved).toBe(true);
  });

  it('never reads an empty grid as saved', () => {
    expect(derive({ matchups: [] }).isUnchangedFromSaved).toBe(false);
  });
});
