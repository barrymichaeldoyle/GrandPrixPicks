import type { Id } from '@convex-generated/dataModel';
import { act, useState } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { seasonGridFixture } from '@/storybook/seasonPicksFixtures';

import { Top5Picker } from './Top5Picker';

/**
 * Season picks and default picks use `Top5Picker`, not `PredictionForm`.
 * Without its own `accessibility` prop dnd-kit fell back to its defaults,
 * which read Convex ids aloud.
 */
describe('Top5Picker accessibility', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    // jsdom has no matchMedia; the picker reads it for a responsive tooltip.
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('moves focus to the picks at five, and back to the tray at four', () => {
    const drivers = seasonGridFixture().drivers;
    function render(count: number) {
      act(() =>
        root.render(
          <Top5Picker
            id="season-top5"
            drivers={drivers}
            picks={drivers.slice(0, count).map((d) => d._id)}
            onChange={() => {}}
          />,
        ),
      );
    }
    render(4);
    const review = container.querySelector('[data-testid="your-picks"]');
    container
      .querySelector<HTMLButtonElement>(
        '[data-testid="driver-selection"] button:enabled',
      )!
      .focus();
    render(5);
    expect(document.activeElement).toBe(review);
    render(4);
    expect(document.activeElement).toBe(
      container.querySelector(
        '[data-testid="driver-selection"] button:enabled',
      ),
    );
  });

  it('moves focus to the next driver after picks one to four', () => {
    const drivers = seasonGridFixture().drivers;
    function Controlled() {
      const [picks, setPicks] = useState<Id<'drivers'>[]>([]);
      return (
        <Top5Picker
          id="season-top5"
          drivers={drivers}
          picks={picks}
          onChange={setPicks}
        />
      );
    }
    act(() => root.render(<Controlled />));
    function tiles() {
      return Array.from(
        container.querySelectorAll<HTMLButtonElement>(
          '[data-testid="driver-pool"] button[data-testid^="driver-"]',
        ),
      );
    }
    tiles()[0]!.focus();
    for (let pick = 1; pick <= 4; pick++) {
      act(() => (document.activeElement as HTMLButtonElement).click());
      expect(document.activeElement).toBe(tiles()[pick]);
    }
  });

  it('gives dnd-kit the pickers’ own instructions, not its defaults', () => {
    const drivers = seasonGridFixture().drivers;
    act(() => {
      root.render(
        <Top5Picker
          id="season-top5"
          drivers={drivers}
          picks={[drivers[0]!._id]}
          onChange={() => {}}
        />,
      );
    });
    expect(document.body.textContent).toContain(
      'To move a pick, press the left or right arrow key',
    );
    expect(document.body.textContent).not.toContain(
      'To pick up a draggable item',
    );
  });
});
