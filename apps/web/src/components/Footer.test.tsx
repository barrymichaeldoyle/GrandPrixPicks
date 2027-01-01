import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { footerPrimaryLink } from '@/lib/navigation';
import { siteConfig } from '@/lib/site';

import { Footer } from './Footer';

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    className,
  }: {
    children: React.ReactNode;
    to: string;
    className?: string;
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('Footer', () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    container = null;
    root = null;
  });

  function render() {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    act(() => root!.render(<Footer />));
    return container;
  }

  it('leads with the predictions hub', () => {
    const html = render();
    const link = html.querySelector(`a[href="${footerPrimaryLink.to}"]`);

    expect(link, 'missing hub link').not.toBeNull();
    expect(link!.textContent).toContain(footerPrimaryLink.label);
  });

  it('links the App Store and Google Play listings', () => {
    const html = render();
    const ios = html.querySelector('a[href*="apps.apple.com"]');
    const android = html.querySelector('a[href*="play.google.com"]');

    expect(ios?.getAttribute('href')).toBe(siteConfig.apps.ios.url);
    expect(ios?.textContent).toBe('iPhone and iPad app');
    expect(android?.getAttribute('href')).toBe(siteConfig.apps.android.url);
    expect(android?.textContent).toBe('Android app');
  });
});
