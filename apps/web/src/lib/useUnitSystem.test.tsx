import { act } from 'react';
import type { Root } from 'react-dom/client';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UnitSystemProvider, useUnitSystem } from './useUnitSystem';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const viewer = vi.hoisted(() => ({
  isSignedIn: true,
  me: undefined as { units?: 'metric' | 'uk' | 'us' } | null | undefined,
}));

vi.mock('@/integrations/clerk/useViewerSession', () => ({
  useViewerSession: () => ({
    isSignedIn: viewer.isSignedIn,
    confirmedSignedIn: viewer.isSignedIn,
    isLoaded: true,
  }),
}));

vi.mock('@/integrations/convex/query', () => ({
  useQuery: (_query: unknown, args: unknown) =>
    args === 'skip' ? undefined : viewer.me,
}));

function Units() {
  return <span>{useUnitSystem()}</span>;
}

describe('UnitSystemProvider', () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    container = null;
    root = null;
    document.cookie = 'gpp_units=; Path=/; Max-Age=0';
  });

  function hydrate(ssrUnits: 'metric' | 'uk' | 'us') {
    const tree = (
      <UnitSystemProvider ssrUnits={ssrUnits}>
        <Units />
      </UnitSystemProvider>
    );
    container = document.createElement('div');
    container.innerHTML = renderToString(tree);
    const serverText = container.textContent;
    document.body.append(container);
    const onRecoverableError = vi.fn();
    act(() => {
      root = hydrateRoot(container!, tree, { onRecoverableError });
    });
    return { serverText, onRecoverableError };
  }

  it("hydrates on the server's units, then applies the saved choice", () => {
    viewer.isSignedIn = true;
    viewer.me = { units: 'uk' };

    const { serverText, onRecoverableError } = hydrate('us');

    expect(serverText).toBe('us');
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container?.textContent).toBe('uk');
    expect(document.cookie).toContain('gpp_units=uk');
  });

  it('keeps the server units while the player record loads', () => {
    viewer.isSignedIn = true;
    viewer.me = undefined;

    const { onRecoverableError } = hydrate('uk');

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container?.textContent).toBe('uk');
  });

  it('keeps a signed-out visitor on metric', () => {
    viewer.isSignedIn = false;
    viewer.me = undefined;

    const { serverText, onRecoverableError } = hydrate('metric');

    expect(serverText).toBe('metric');
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container?.textContent).toBe('metric');
  });
});
