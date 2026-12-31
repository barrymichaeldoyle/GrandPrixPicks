import type { ReactNode } from 'react';
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { hydrateRoot } from 'react-dom/client';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { resetSessionTimeView } from '@/lib/sessionTimeView';

import { RaceWriteupWeekendSchedule } from './RaceWriteupWeekendSchedule';

// The amendment note reads the viewer's date settings, and links to the policy.
vi.mock('@/lib/useUserDateFormat', () => ({
  useUserDateFormat: () => ({ formatDate: () => 'Sun 6 Dec' }),
}));
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

/** A zone the test runner is definitely not in, so the toggle has a job. */
const DEVICE_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const FOREIGN_ZONE = DEVICE_ZONE === 'Asia/Tokyo' ? 'UTC' : 'Asia/Tokyo';

/** The yellow row: the next session whose picks lock. */
function nextRows(html: string) {
  const el = document.createElement('div');
  el.innerHTML = html;
  return [...el.querySelectorAll('li.night-you')].map(
    (row) => row.querySelector('span > span')?.textContent,
  );
}

const FIELD = Array.from({ length: 22 }, (_, index) => ({
  code: `D${index + 1}`,
  displayName: `Driver ${index + 1}`,
  team: 'Ferrari',
  status: index === 21 ? ('dnf' as const) : null,
}));

describe('RaceWriteupWeekendSchedule', () => {
  it('server-renders the whole classification behind a closed row', () => {
    const el = document.createElement('div');
    el.innerHTML = renderToStaticMarkup(
      <RaceWriteupWeekendSchedule
        race={{ qualiStartAt: 100, raceStartAt: 200 }}
        timeZone="UTC"
        timeZoneLabel="Track time"
        outcomes={[
          {
            startsAt: 200,
            live: false,
            order: FIELD,
            amendment: { note: 'Driver 3 was demoted.', amendedAt: 300 },
          },
        ]}
      />,
    );
    const button = el.querySelector('li button')!;
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.textContent).toContain(
      'Top three: Driver 1, Driver 2, Driver 3',
    );
    // Closed, not absent: a crawler must not index a 22-car result as three.
    const panel = el.querySelector<HTMLElement>(
      `[id="${button.getAttribute('aria-controls')}"]`,
    )!;
    expect(panel.hidden).toBe(true);
    expect(panel.querySelectorAll('ol li')).toHaveLength(22);
    expect(panel.textContent).toContain('Did not finish: Driver 22');
    expect(panel.textContent).toContain('Driver 3 was demoted.');
  });

  it('shows a running session as live, with nothing to open', () => {
    const html = renderToStaticMarkup(
      <RaceWriteupWeekendSchedule
        race={{ raceStartAt: 200 }}
        timeZone="UTC"
        timeZoneLabel="Track time"
        outcomes={[{ startsAt: 200, live: true, order: FIELD }]}
      />,
    );
    expect(html).toContain('>Live<');
    expect(html).toContain('Running order');
    expect(html).not.toContain('aria-expanded');
  });

  it('shows the sprint sessions instead of unused practice slots', () => {
    const html = renderToStaticMarkup(
      <RaceWriteupWeekendSchedule
        race={{
          hasSprint: true,
          fp1StartAt: Date.parse('2026-10-09T08:30:00Z'),
          sprintQualiStartAt: Date.parse('2026-10-09T12:30:00Z'),
          sprintStartAt: Date.parse('2026-10-10T09:00:00Z'),
          qualiStartAt: Date.parse('2026-10-10T13:00:00Z'),
          raceStartAt: Date.parse('2026-10-11T12:00:00Z'),
        }}
        timeZone="Asia/Singapore"
        timeZoneLabel="SINGAPORE TIME"
      />,
    );

    expect(html).toContain('Sprint Qualifying');
    const el = document.createElement('div');
    el.innerHTML = html;
    const rows = [...el.querySelectorAll('li')].map((row) => row.textContent);
    expect(rows[1]).toBe('Sprint Qualifying Fri 9 Oct20:30');
    expect(rows[2]).toBe('Sprint Sat 10 Oct17:00');
    expect(html).not.toContain('Practice 2');
    expect(html).not.toContain('Practice 3');
    expect(html).not.toContain('To be confirmed');
  });

  it('keeps all three practice sessions on a standard weekend', () => {
    const html = renderToStaticMarkup(
      <RaceWriteupWeekendSchedule
        race={{
          fp1StartAt: 1,
          fp2StartAt: 2,
          fp3StartAt: 3,
          qualiStartAt: 4,
          raceStartAt: 5,
        }}
        timeZone="UTC"
        timeZoneLabel="TRACK TIME"
      />,
    );

    expect(html).toContain('Practice 1');
    expect(html).toContain('Practice 2');
    expect(html).toContain('Practice 3');
    expect(html).not.toContain('Sprint Qualifying');
  });

  it('leads with the next session whose picks lock, not the next to run', () => {
    const fp1 = Date.parse('2026-11-20T02:30:00Z');
    const html = renderToStaticMarkup(
      <RaceWriteupWeekendSchedule
        race={{
          fp1StartAt: fp1,
          fp2StartAt: fp1 + 4 * 3_600_000,
          fp3StartAt: fp1 + 24 * 3_600_000,
          qualiStartAt: fp1 + 28 * 3_600_000,
          raceStartAt: fp1 + 52 * 3_600_000,
        }}
        timeZone="UTC"
        timeZoneLabel="TRACK TIME"
        now={fp1 - 3_600_000}
      />,
    );

    expect(nextRows(html)).toEqual(['Qualifying, next lock']);
  });

  it('moves the highlight at the pick deadline even before the session starts', () => {
    const html = renderToStaticMarkup(
      <RaceWriteupWeekendSchedule
        race={{ qualiStartAt: 200, raceStartAt: 500 }}
        getLockAt={(session) => (session === 'quali' ? 100 : 400)}
        timeZone="UTC"
        timeZoneLabel="Track time"
        now={100}
      />,
    );
    expect(nextRows(html)).toEqual(['Grand Prix, next lock']);
  });

  it('server-renders track time only, so a cached page carries nobody’s zone', () => {
    const html = renderToStaticMarkup(
      <RaceWriteupWeekendSchedule
        race={{ raceStartAt: Date.parse('2026-09-13T13:00:00Z') }}
        timeZone="Europe/Madrid"
        timeZoneLabel="MADRID TIME"
      />,
    );

    const el = document.createElement('div');
    el.innerHTML = html;
    expect(el.textContent).toContain('Sun 13 Sept15:00');
    // The toggle is in the cached markup, because taking up its width only
    // after hydration would shift the whole card. What is not in the markup is
    // any reader's zone: track time is what the server can honestly render.
    expect(html).toContain('My time');
    expect(html).not.toContain(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
  });

  describe('after hydration', () => {
    let container: HTMLDivElement | null = null;
    let root: Root | null = null;

    afterEach(() => {
      act(() => root?.unmount());
      container?.remove();
      container = null;
      root = null;
      resetSessionTimeView();
    });

    function render(timeZone: string) {
      const schedule = (
        <RaceWriteupWeekendSchedule
          race={{ raceStartAt: Date.parse('2026-09-13T13:00:00Z') }}
          timeZone={timeZone}
          timeZoneLabel="TRACK TIME"
        />
      );
      container = document.createElement('div');
      container.innerHTML = renderToString(schedule);
      expect(container.textContent).toContain('TRACK TIME');
      document.body.append(container);
      const onRecoverableError = vi.fn();
      act(() => {
        root = hydrateRoot(container!, schedule, { onRecoverableError });
      });
      expect(onRecoverableError).not.toHaveBeenCalled();
      return container!;
    }

    it('defaults to the viewer’s own zone once hydrated', () => {
      const el = render(FOREIGN_ZONE);
      // "My time" is the default, so the schedule already reads in the
      // viewer's zone and the track-time label is gone without a click.
      expect(el.textContent).not.toContain('TRACK TIME');
      const myTime = [...el.querySelectorAll('button')].find(
        (button) => button.textContent === 'My time',
      );
      expect(myTime?.getAttribute('aria-pressed')).toBe('true');
      expect(el.querySelectorAll('time')).toHaveLength(1);
      expect(el.querySelector('time')?.textContent).toBe(
        new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: DEVICE_ZONE,
        }).format(Date.parse('2026-09-13T13:00:00Z')),
      );
    });

    it('hydrates a saved track-time choice without switching to viewer time', () => {
      localStorage.setItem('gpp:session-time-view', 'track');
      const el = render(FOREIGN_ZONE);
      expect(el.textContent).toContain('TRACK TIME');
      const trackTime = [...el.querySelectorAll('button')].find(
        (button) => button.textContent === 'Track time',
      );
      expect(trackTime?.getAttribute('aria-pressed')).toBe('true');
    });

    it('switches to track time on request and saves the choice', () => {
      const el = render(FOREIGN_ZONE);
      function raceTime() {
        return el.querySelector('time')?.textContent;
      }
      const viewerTime = raceTime();

      const trackTime = [...el.querySelectorAll('button')].find(
        (button) => button.textContent === 'Track time',
      );
      expect(trackTime).toBeDefined();
      act(() => trackTime!.click());

      expect(raceTime()).not.toBe(viewerTime);
      expect(el.textContent).toContain('TRACK TIME');
      // The choice is saved, so it holds across a reload.
      expect(localStorage.getItem('gpp:session-time-view')).toBe('track');
    });

    it('offers no toggle to a reader already in the track’s zone', () => {
      const el = render(DEVICE_ZONE);
      expect(el.querySelector('button')).toBeNull();
      expect(el.textContent).toContain('TRACK TIME');
    });
  });
});
