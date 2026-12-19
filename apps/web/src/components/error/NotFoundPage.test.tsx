import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

const { NotFoundPage } = await import('./NotFoundPage');

let container: HTMLDivElement;
let root: Root;

function hrefs(): string[] {
  return Array.from(container.querySelectorAll('a')).map(
    (anchor) => anchor.getAttribute('href') ?? '',
  );
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe('NotFoundPage', () => {
  it('offers the home page and the calendar', () => {
    act(() => {
      root.render(<NotFoundPage />);
    });

    expect(hrefs()).toEqual(['/', '/races']);
    expect(container.textContent).toContain('Page not found');
  });
});
