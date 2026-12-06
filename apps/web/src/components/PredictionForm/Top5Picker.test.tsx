import { act } from 'react';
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
      'To move a pick, press space or enter',
    );
    expect(document.body.textContent).not.toContain(
      'To pick up a draggable item',
    );
  });
});
