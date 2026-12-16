import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  STALE_ENTRY_RELOAD_KEY,
  STALE_ENTRY_RELOAD_SCRIPT,
} from './staleEntryReload';

/**
 * The script ships as a string, so these tests run the emitted source rather
 * than a copy of its logic. Each run adds a capture listener to the window;
 * the listener removes itself once it schedules a reload, and the tests that
 * do not schedule one fail an element the listener ignores.
 */
const reload = vi.fn();

function runScript() {
  // eslint-disable-next-line no-eval -- running the shipped source is the point
  (0, eval)(STALE_ENTRY_RELOAD_SCRIPT);
}

function failAsset(tag: 'script' | 'link', path: string, rel = 'stylesheet') {
  // Resolved here: jsdom resolves a relative src against its own localhost.
  const url = new URL(path, 'https://grandprixpicks.com').href;
  const element = document.createElement(tag);
  if (element instanceof HTMLScriptElement) {
    element.src = url;
  } else if (element instanceof HTMLLinkElement) {
    element.rel = rel;
    element.href = url;
  }
  document.head.append(element);
  element.dispatchEvent(new Event('error'));
  element.remove();
}

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  reload.mockReset();
  vi.stubGlobal('location', {
    href: 'https://grandprixpicks.com/races',
    origin: 'https://grandprixpicks.com',
    reload,
  });
});

afterEach(() => {
  // Drain any listener a test left installed, so it cannot act on the next.
  failAsset('script', 'https://grandprixpicks.com/assets/drain.js');
  vi.runAllTimers();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('STALE_ENTRY_RELOAD_SCRIPT', () => {
  it('reloads a second after the entry bundle fails', () => {
    runScript();
    failAsset('script', 'https://grandprixpicks.com/assets/index-B0H2gbUe.js');
    vi.advanceTimersByTime(999);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('reloads for a missing stylesheet or module preload', () => {
    runScript();
    failAsset('link', '/assets/styles-DPc1b8_A.css');
    vi.advanceTimersByTime(1_000);
    expect(reload).toHaveBeenCalledOnce();

    reload.mockReset();
    runScript();
    failAsset('link', '/assets/react-eHBJ3KPg.js', 'modulepreload');
    vi.advanceTimersByTime(3_000);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('schedules one reload when several assets fail on the same page', () => {
    runScript();
    failAsset('link', '/assets/styles-DPc1b8_A.css');
    failAsset('script', '/assets/index-B0H2gbUe.js');
    vi.advanceTimersByTime(20_000);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('ignores third-party scripts and non-asset paths', () => {
    runScript();
    failAsset('script', 'https://static.cloudflareinsights.com/beacon.min.js');
    failAsset('script', 'https://www.rampify.dev/tracker.js');
    failAsset('script', 'https://grandprixpicks.com/sw.js');
    failAsset('link', '/assets/hero.png', 'icon');
    vi.advanceTimersByTime(20_000);
    expect(reload).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(STALE_ENTRY_RELOAD_KEY)).toBeNull();
  });

  it('spaces later attempts and stops after three in a minute', () => {
    const delays: number[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      reload.mockReset();
      runScript();
      failAsset('script', '/assets/index-B0H2gbUe.js');
      const before = Date.now();
      vi.advanceTimersByTime(10_000);
      if (reload.mock.calls.length > 0) {
        delays.push(before);
      }
    }
    expect(delays).toHaveLength(3);
  });

  it('starts a fresh run once the minute has passed', () => {
    sessionStorage.setItem(
      STALE_ENTRY_RELOAD_KEY,
      JSON.stringify({ firstAt: Date.now() - 61_000, count: 3 }),
    );
    runScript();
    failAsset('script', '/assets/index-B0H2gbUe.js');
    vi.advanceTimersByTime(1_000);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does not reload when it cannot count the attempt', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
      clear: () => {},
    });
    runScript();
    failAsset('script', '/assets/index-B0H2gbUe.js');
    vi.advanceTimersByTime(20_000);
    expect(reload).not.toHaveBeenCalled();
  });
});
