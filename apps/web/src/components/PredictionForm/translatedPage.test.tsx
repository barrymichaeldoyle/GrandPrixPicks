import type { ReactNode } from 'react';
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { seasonGridFixture } from '@/storybook/seasonPicksFixtures';

import { SubmitRow } from './SubmitRow';
import { Top5Picker } from './Top5Picker';

/**
 * What Chrome's page translation does: every text node is replaced by
 * `<font><font>text</font></font>`, except under `translate="no"`. React still
 * holds the detached text nodes, so inserting before one, or removing one,
 * throws NotFoundError and takes the whole route down.
 */
function translatePage(container: HTMLElement) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) {
    texts.push(walker.currentNode as Text);
  }
  for (const text of texts) {
    if (text.parentElement?.closest('[translate="no"]')) {
      continue;
    }
    const outer = document.createElement('font');
    const inner = document.createElement('font');
    inner.textContent = text.data;
    outer.appendChild(inner);
    text.replaceWith(outer);
  }
}

describe('picker on a browser-translated page', () => {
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

  function render(node: ReactNode) {
    act(() => root.render(node));
  }

  it('survives adding and removing picks', () => {
    const drivers = seasonGridFixture().drivers;
    function picker(count: number) {
      return (
        <Top5Picker
          id="translated"
          drivers={drivers}
          picks={drivers.slice(0, count).map((d) => d._id)}
          onChange={() => {}}
        />
      );
    }
    render(picker(2));
    translatePage(container);
    render(picker(1));
    render(picker(5));
    render(picker(0));

    const card = container.querySelector(
      `[data-testid="driver-${drivers[0]!.code}"]`,
    );
    expect(card?.textContent).toContain(drivers[0]!.code);
    expect(card?.textContent).not.toContain('already picked');
  });

  it('survives the save button changing label', () => {
    function row(state: { showSaving?: boolean; saved?: boolean }) {
      return (
        <SubmitRow
          showSaving={state.showSaving ?? false}
          saved={state.saved ?? false}
          picksLeft={0}
          disabled={false}
          isAuthenticated
          isEdit
          showSuccess={false}
          errorMessage={null}
          onSubmit={() => {}}
        />
      );
    }
    function label() {
      return container.querySelector('[data-testid="submit-prediction"]')
        ?.textContent;
    }
    render(row({}));
    translatePage(container);
    render(row({ saved: true }));
    expect(label()).toBe('Saved');
    translatePage(container);
    render(row({}));
    expect(label()).toBe('Save Changes');
  });
});
