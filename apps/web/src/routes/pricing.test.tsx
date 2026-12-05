import { getFunctionName } from 'convex/server';
import type { FunctionReference } from 'convex/server';
import { act } from 'react';
import type { ComponentType, ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  signedIn: false,
  onSale: undefined as boolean | undefined,
  hasPass: undefined as boolean | undefined,
}));

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: object) => ({
    ...options,
    useNavigate: () => vi.fn(),
    useSearch: () => ({}),
  }),
  Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
}));

vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isAuthenticated: state.signedIn, isLoading: false }),
}));

vi.mock('@/integrations/convex/query', () => ({
  useConvexAuth: () => ({ isAuthenticated: state.signedIn, isLoading: false }),
  useQuery: (ref: FunctionReference<'query'>, args: unknown) => {
    if (args === 'skip') {
      return undefined;
    }
    return getFunctionName(ref) === 'billing:isSeasonPassOnSale'
      ? state.onSale
      : state.hasPass;
  },
}));

vi.mock('@/integrations/clerk/useViewerSession', () => ({
  useViewerSession: () => ({ isSignedIn: state.signedIn, isLoaded: true }),
}));

vi.mock('@/integrations/clerk/runtime-control', () => ({
  useClerkRuntimeControl: () => ({
    requestSignIn: vi.fn(),
    signInPending: false,
  }),
  useClerkWarmHandlers: () => ({}),
}));

vi.mock('@/hooks/useSessionDraft', () => ({
  SEND_AFTER_SIGN_IN_WINDOW_MS: 0,
  useSessionDraft: vi.fn(),
}));

vi.mock('@/lib/analytics', () => ({ captureAnalyticsEvent: vi.fn() }));

import { Route } from './pricing';

const Page = (Route as unknown as { component: ComponentType }).component;

describe('pricing page', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    state.signedIn = false;
    state.onSale = undefined;
    state.hasPass = undefined;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function renderPage() {
    act(() => root.render(<Page />));
    return {
      offSale: container.querySelector('[data-testid="pass-off-sale"]'),
      buttons: [...container.querySelectorAll('button')].map(
        (button) => button.textContent,
      ),
      text: container.textContent ?? '',
    };
  }

  it('offers the pass while the season is running', () => {
    state.onSale = true;
    const page = renderPage();

    expect(page.buttons).toContain('Sign in to continue');
    expect(page.offSale).toBeNull();
  });

  it('gives a signed-in player without a pass the buy button', () => {
    state.signedIn = true;
    state.onSale = true;
    state.hasPass = false;
    const page = renderPage();

    expect(
      page.buttons.some((label) => /^Get \d{4} Season Pass/.test(label)),
    ).toBe(true);
  });

  it('takes the buy button away once the season has finished', () => {
    state.signedIn = true;
    state.onSale = false;
    state.hasPass = false;
    const page = renderPage();

    expect(page.offSale?.textContent).toMatch(
      /season has finished, so this pass is no longer on sale\./,
    );
    expect(
      page.buttons.some((label) => /^Get \d{4} Season Pass/.test(label)),
    ).toBe(false);
    expect(page.text).not.toMatch(/Paddle to complete/);
  });

  it('still tells a holder they have the pass after the season', () => {
    state.signedIn = true;
    state.onSale = false;
    state.hasPass = true;
    const page = renderPage();

    expect(page.text).toMatch(/You have the \d{4} Season Pass\./);
    expect(page.offSale).toBeNull();
  });
});
