import {
  getWebH2HDraftStorageKey,
  getWebTop5DraftStorageKey,
  parseWebDraftStorageKey,
} from '@grandprixpicks/shared/picks';
import { afterEach, describe, expect, it } from 'vitest';

import {
  listPendingSubmitDraftKeys,
  loadPredictionDraft,
  savePredictionDraft,
  setPendingSubmit,
  type WebH2HDraft,
  type WebTop5Draft,
} from './predictionDrafts';

afterEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

/*
 * Players have drafts saved under these keys, in these shapes. A change to
 * either strands every one of them, so both are pinned here.
 */
describe('stored web drafts', () => {
  it('keeps the Top 5 key and shape', () => {
    const key = getWebTop5DraftStorageKey('race1', 'quali');
    expect(key).toBe('gpp:web:top5:race1:quali');
    const draft = { picks: ['a'], updatedAt: 't' } as unknown as WebTop5Draft;
    savePredictionDraft(key, draft);
    expect(JSON.parse(window.localStorage.getItem(key)!)).toEqual({
      picks: ['a'],
      updatedAt: 't',
    });
  });

  it('keeps the H2H key and shape', () => {
    const key = getWebH2HDraftStorageKey('race1');
    expect(key).toBe('gpp:web:h2h:race1:cascade');
    const draft = {
      selections: { m1: 'a' },
      updatedAt: 't',
    } as unknown as WebH2HDraft;
    savePredictionDraft(key, draft);
    expect(loadPredictionDraft<WebH2HDraft>(key)).toEqual(draft);
  });

  it('lists pending keys the shared parser reads back', () => {
    const top5 = getWebTop5DraftStorageKey('race1');
    const h2h = getWebH2HDraftStorageKey('race1', 'race');
    setPendingSubmit(top5, 'landing');
    setPendingSubmit(h2h);
    const parsed = listPendingSubmitDraftKeys()
      .map(parseWebDraftStorageKey)
      .sort((a, b) => (a?.kind ?? '').localeCompare(b?.kind ?? ''));
    expect(parsed).toEqual([
      { kind: 'h2h', raceId: 'race1', sessionType: 'race' },
      { kind: 'top5', raceId: 'race1', sessionType: undefined },
    ]);
  });
});
