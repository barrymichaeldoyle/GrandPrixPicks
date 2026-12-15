import type { Id } from '@convex-generated/dataModel';
import {
  getWebH2HDraftStorageKey,
  getWebTop5DraftStorageKey,
} from '@grandprixpicks/shared/picks';
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { hasPendingSubmit, loadPredictionDraft } from '@/lib/predictionDrafts';
import { seasonPicksDraftKey } from '@/lib/seasonPicksDraft';

import { PendingPickSubmitter } from './PendingPickSubmitter';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const RACE_ID = 'race_1' as Id<'races'>;
const DRIVERS = ['d1', 'd2', 'd3', 'd4', 'd5'] as unknown as Id<'drivers'>[];

const convexAuth = { isLoading: false, isAuthenticated: false };
const top5Spy = vi.fn().mockResolvedValue(null);
const h2hSpy = vi.fn().mockResolvedValue(null);
const seasonSpy = vi.fn().mockResolvedValue({ season: 2027, updatedAt: 1 });
const gateSpy = vi.fn();

const { analyticsSpy } = vi.hoisted(() => ({ analyticsSpy: vi.fn() }));
vi.mock('@/lib/analytics', () => ({ captureAnalyticsEvent: analyticsSpy }));

vi.mock('@/integrations/clerk/auth-curtain', () => ({
  useAuthCurtainGate: (ready: boolean) => gateSpy(ready),
}));

vi.mock('convex/react', () => ({
  useConvexAuth: () => convexAuth,
  useMutation: (name: string) =>
    name === 'predictions:submitPrediction'
      ? top5Spy
      : name === 'seasonPicks:saveMySeasonPicks'
        ? seasonSpy
        : h2hSpy,
}));

vi.mock('@convex-generated/api', () => ({
  api: {
    predictions: { submitPrediction: 'predictions:submitPrediction' },
    h2h: { submitH2HPredictions: 'h2h:submitH2HPredictions' },
    seasonPicks: { saveMySeasonPicks: 'seasonPicks:saveMySeasonPicks' },
  },
}));

const TOP5_KEY = getWebTop5DraftStorageKey(RACE_ID);
const H2H_KEY = getWebH2HDraftStorageKey(RACE_ID);

function seedTop5(picks: Id<'drivers'>[] = DRIVERS) {
  window.localStorage.setItem(TOP5_KEY, JSON.stringify({ picks }));
  window.sessionStorage.setItem(`${TOP5_KEY}:pending-submit`, '1');
}

function seedH2H(selections: Record<string, string> = { m1: 'd1', m2: 'd2' }) {
  window.localStorage.setItem(H2H_KEY, JSON.stringify({ selections }));
  window.sessionStorage.setItem(`${H2H_KEY}:pending-submit`, '1');
}

describe('PendingPickSubmitter', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    top5Spy.mockClear().mockResolvedValue(null);
    h2hSpy.mockClear().mockResolvedValue(null);
    seasonSpy.mockClear().mockResolvedValue({ season: 2027, updatedAt: 1 });
    gateSpy.mockClear();
    analyticsSpy.mockClear();
    convexAuth.isAuthenticated = false;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  async function render() {
    await act(async () => {
      root.render(<PendingPickSubmitter />);
    });
    // Let the drain loop's awaits settle.
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  it('submits both stranded drafts once auth lands, then clears them', async () => {
    seedTop5();
    seedH2H();
    convexAuth.isAuthenticated = true;

    await render();

    expect(top5Spy).toHaveBeenCalledWith({
      raceId: RACE_ID,
      picks: DRIVERS,
      sessionType: undefined,
    });
    expect(h2hSpy).toHaveBeenCalledWith({
      raceId: RACE_ID,
      picks: [
        { matchupId: 'm1', predictedWinnerId: 'd1' },
        { matchupId: 'm2', predictedWinnerId: 'd2' },
      ],
      sessionType: undefined,
    });
    expect(hasPendingSubmit(TOP5_KEY)).toBe(false);
    expect(hasPendingSubmit(H2H_KEY)).toBe(false);
    expect(loadPredictionDraft(TOP5_KEY)).toBeNull();
    expect(loadPredictionDraft(H2H_KEY)).toBeNull();
  });

  it('reports a landing draft as the end of the landing funnel', async () => {
    seedTop5();
    seedH2H();
    // What the landing card writes: its own name, not the bare flag.
    window.sessionStorage.setItem(`${TOP5_KEY}:pending-submit`, 'landing');
    window.sessionStorage.setItem(`${H2H_KEY}:pending-submit`, 'landing');
    convexAuth.isAuthenticated = true;

    await render();

    const events = analyticsSpy.mock.calls.map(([name]) => name);
    expect(
      events.filter((name) => name === 'landing_auth_completed'),
    ).toHaveLength(1);
    expect(analyticsSpy).toHaveBeenCalledWith(
      'prediction_saved',
      expect.objectContaining({
        source: 'landing',
        prediction_type: 'top5',
        after_sign_in: true,
      }),
    );
    expect(analyticsSpy).toHaveBeenCalledWith(
      'prediction_saved',
      expect.objectContaining({
        source: 'landing',
        prediction_type: 'h2h',
        after_sign_in: true,
      }),
    );
    expect(analyticsSpy).toHaveBeenCalledWith(
      'landing_prediction_saved',
      expect.objectContaining({ prediction_type: 'top5', after_sign_in: true }),
    );
    expect(analyticsSpy).toHaveBeenCalledWith(
      'landing_prediction_saved',
      expect.objectContaining({ prediction_type: 'h2h', after_sign_in: true }),
    );
  });

  it('leaves the landing funnel alone for a draft from anywhere else', async () => {
    seedTop5();
    window.sessionStorage.setItem(`${TOP5_KEY}:pending-submit`, 'writeup');
    convexAuth.isAuthenticated = true;

    await render();

    expect(top5Spy).toHaveBeenCalledTimes(1);
    const events = analyticsSpy.mock.calls.map(([name]) => name);
    expect(events).not.toContain('landing_auth_completed');
    expect(events).not.toContain('landing_prediction_saved');
    expect(analyticsSpy).toHaveBeenCalledWith(
      'pending_pick_draft_recovered',
      expect.objectContaining({ source: 'writeup' }),
    );
  });

  it('submits the Top 5 before the H2H card whichever order storage hands them over', async () => {
    // Seeded H2H first, which is the order that broke it. `Storage.key()` order
    // is implementation-defined: Chrome enumerates sorted, and `gpp:web:h2h:`
    // sorts ahead of `gpp:web:top5:`, so the drain sent the duels first every
    // time. `submitH2HPredictions` rejects a card from a player with no Top 5
    // for the race, so every first-time player lost their whole H2H half on
    // signup -- and a failed drain drops the intent, so nothing retried it.
    //
    // jsdom happens to enumerate in insertion order, so seeding H2H first is
    // what reproduces Chrome's ordering here.
    seedH2H();
    seedTop5();
    convexAuth.isAuthenticated = true;

    await render();

    expect(top5Spy).toHaveBeenCalled();
    expect(h2hSpy).toHaveBeenCalled();
    expect(top5Spy.mock.invocationCallOrder[0]).toBeLessThan(
      h2hSpy.mock.invocationCallOrder[0],
    );
  });

  it('does nothing at all while signed out', async () => {
    seedTop5();
    seedH2H();

    await render();

    expect(top5Spy).not.toHaveBeenCalled();
    expect(h2hSpy).not.toHaveBeenCalled();
    // The picks must survive for the picker to restore.
    expect(hasPendingSubmit(TOP5_KEY)).toBe(true);
    expect(loadPredictionDraft(TOP5_KEY)).not.toBeNull();
  });

  it('carries the session type through for a per-session draft', async () => {
    const key = getWebTop5DraftStorageKey(RACE_ID, 'sprint');
    window.localStorage.setItem(key, JSON.stringify({ picks: DRIVERS }));
    window.sessionStorage.setItem(`${key}:pending-submit`, '1');
    convexAuth.isAuthenticated = true;

    await render();

    expect(top5Spy).toHaveBeenCalledWith({
      raceId: RACE_ID,
      picks: DRIVERS,
      sessionType: 'sprint',
    });
  });

  it('drops the intent but keeps the draft when a submit fails', async () => {
    seedTop5();
    window.sessionStorage.setItem(`${TOP5_KEY}:pending-submit`, 'landing');
    top5Spy.mockRejectedValue(new Error('Session already locked'));
    convexAuth.isAuthenticated = true;

    await render();

    // Retrying on every page load of a locked session helps nobody, but the
    // player should still find their picks in the picker.
    expect(hasPendingSubmit(TOP5_KEY)).toBe(false);
    expect(loadPredictionDraft(TOP5_KEY)).not.toBeNull();
    const events = analyticsSpy.mock.calls.map(([name]) => name);
    expect(events).toContain('landing_auth_completed');
    expect(events).not.toContain('prediction_saved');
    expect(events).not.toContain('landing_prediction_saved');
  });

  it('never submits an incomplete Top 5', async () => {
    seedTop5(DRIVERS.slice(0, 3));
    convexAuth.isAuthenticated = true;

    await render();

    expect(top5Spy).not.toHaveBeenCalled();
    expect(hasPendingSubmit(TOP5_KEY)).toBe(false);
    expect(loadPredictionDraft(TOP5_KEY)).not.toBeNull();
  });

  it('clears a flag whose key it cannot parse, so it cannot retry forever', async () => {
    window.sessionStorage.setItem('something:else:pending-submit', '1');
    convexAuth.isAuthenticated = true;

    await render();

    expect(
      window.sessionStorage.getItem('something:else:pending-submit'),
    ).toBeNull();
    expect(top5Spy).not.toHaveBeenCalled();
  });

  it('holds the auth curtain only while a drain is in flight', async () => {
    seedTop5();
    convexAuth.isAuthenticated = true;

    await render();

    // Starts ready (nothing known to drain), holds during, releases after.
    expect(gateSpy.mock.calls[0]?.[0]).toBe(true);
    expect(gateSpy.mock.calls.some(([ready]) => ready === false)).toBe(true);
    expect(gateSpy.mock.calls.at(-1)?.[0]).toBe(true);
  });

  it('drains once even if auth re-reports', async () => {
    seedTop5();
    convexAuth.isAuthenticated = true;

    await render();
    await act(async () => {
      root.render(<PendingPickSubmitter />);
    });

    expect(top5Spy).toHaveBeenCalledTimes(1);
  });

  describe('season picks made before signing up', () => {
    const SEASON_KEY = seasonPicksDraftKey(2027);
    const TEAMMATES = [{ team: 'Ferrari', driverId: 'd1' }];

    function seedSeasonPicks(topFive: string[] = DRIVERS) {
      window.localStorage.setItem(
        SEASON_KEY,
        JSON.stringify({ topFive, teammatePicks: TEAMMATES }),
      );
      window.sessionStorage.setItem(
        `${SEASON_KEY}:pending-submit`,
        'landing_season_picks',
      );
    }

    it('saves them once auth lands, then clears them', async () => {
      seedSeasonPicks();
      convexAuth.isAuthenticated = true;

      await render();

      expect(seasonSpy).toHaveBeenCalledWith({
        season: 2027,
        topFive: DRIVERS,
        teammatePicks: TEAMMATES,
      });
      expect(top5Spy).not.toHaveBeenCalled();
      expect(hasPendingSubmit(SEASON_KEY)).toBe(false);
      expect(loadPredictionDraft(SEASON_KEY)).toBeNull();
      expect(analyticsSpy).toHaveBeenCalledWith('season_picks_saved', {
        season: 2027,
        surface: 'landing_season_picks',
        after_sign_in: true,
      });
      // Not the weekend landing funnel.
      const events = analyticsSpy.mock.calls.map(([name]) => name);
      expect(events).not.toContain('landing_auth_completed');
    });

    it('keeps the draft when the save is refused', async () => {
      seedSeasonPicks();
      seasonSpy.mockRejectedValueOnce(new Error('Season picks are locked'));
      convexAuth.isAuthenticated = true;

      await render();

      expect(hasPendingSubmit(SEASON_KEY)).toBe(false);
      expect(loadPredictionDraft(SEASON_KEY)).not.toBeNull();
      expect(analyticsSpy).toHaveBeenCalledWith(
        'pending_pick_draft_recovery_failed',
        expect.objectContaining({
          prediction_type: 'season_picks',
          season: 2027,
          reason: 'Season picks are locked',
        }),
      );
    });

    it('does not send a Top 5 that is not complete', async () => {
      seedSeasonPicks(DRIVERS.slice(0, 3));
      convexAuth.isAuthenticated = true;

      await render();

      expect(seasonSpy).not.toHaveBeenCalled();
      expect(hasPendingSubmit(SEASON_KEY)).toBe(false);
      expect(loadPredictionDraft(SEASON_KEY)).not.toBeNull();
    });
  });
});
