import { act } from 'react';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { RaceWriteupFigure, RaceWriteupSection } from './RaceWriteupSection';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * The shells every race write-up pours its prose into.
 *
 * They exist because five sibling pages had grown five copies of this markup,
 * and the copies had drifted: two pages' FAQ accordions had no disclosure
 * icon and a sub-44px summary while the other three did. These assertions are
 * what keep the answer in one place.
 */
describe('race write-up sections', () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    container = null;
    root = null;
  });

  function render(node: ReactNode): HTMLDivElement {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => root!.render(node));
    return container;
  }

  describe('RaceWriteupSection', () => {
    it('names the landmark from the heading', () => {
      const el = render(
        <RaceWriteupSection id="the-lap" heading="What the lap looks like">
          <p>Sector 1 is the long run from Turn 1.</p>
        </RaceWriteupSection>,
      );

      const section = el.querySelector('section');
      expect(section?.getAttribute('aria-labelledby')).toBe('the-lap');
      expect(el.querySelector('h2')?.id).toBe('the-lap');
      expect(el.querySelector('h2')?.textContent).toBe(
        'What the lap looks like',
      );
      expect(el.textContent).toContain('Sector 1 is the long run from Turn 1.');
    });

    it('puts a margin card beside the copy and extra content below both', () => {
      const el = render(
        <RaceWriteupSection
          id="f3-test"
          heading="What Formula 3 testing showed"
          aside={<p>The car that has run here.</p>}
          extra={<p>19 red flags</p>}
        >
          <p>Formula 3 tested in August.</p>
        </RaceWriteupSection>,
      );

      expect(el.querySelector('section')?.getAttribute('aria-labelledby')).toBe(
        'f3-test',
      );
      expect(el.textContent).toContain('The car that has run here.');
      expect(el.textContent).toContain('19 red flags');
    });
  });

  describe('RaceWriteupFigure', () => {
    it('sets the figure in bold inside the sentence it belongs to', () => {
      const el = render(
        <p>
          The lap is <RaceWriteupFigure>6.003 km</RaceWriteupFigure> long.
        </p>,
      );

      expect(el.querySelector('strong')?.textContent).toBe('6.003 km');
      expect(el.textContent).toBe('The lap is 6.003 km long.');
    });
  });
});
