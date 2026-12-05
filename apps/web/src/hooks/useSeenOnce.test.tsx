import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSeenOnce } from './useSeenOnce';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type ObserverCallback = (entries: { isIntersecting: boolean }[]) => void;

let observers: {
  callback: ObserverCallback;
  disconnect: ReturnType<typeof vi.fn>;
}[] = [];
let root: Root | null = null;

function Block({ onSeen }: { onSeen: () => void }) {
  const ref = useSeenOnce(onSeen);
  return <div ref={ref} />;
}

function mount(onSeen: () => void) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<Block onSeen={onSeen} />));
}

function report(isIntersecting: boolean) {
  act(() => observers[0]!.callback([{ isIntersecting }]));
}

describe('useSeenOnce', () => {
  beforeEach(() => {
    observers = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        disconnect = vi.fn();
        observe = vi.fn();
        constructor(callback: ObserverCallback) {
          observers.push({ callback, disconnect: this.disconnect });
        }
      },
    );
  });

  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    vi.unstubAllGlobals();
  });

  it('stays quiet while the element is off screen', () => {
    const onSeen = vi.fn();
    mount(onSeen);

    report(false);

    expect(onSeen).not.toHaveBeenCalled();
  });

  it('reports the first time on screen and never again', () => {
    const onSeen = vi.fn();
    mount(onSeen);

    report(true);
    report(true);
    act(() => root!.render(<Block onSeen={onSeen} />));

    expect(onSeen).toHaveBeenCalledTimes(1);
    expect(observers[0]!.disconnect).toHaveBeenCalled();
    expect(observers).toHaveLength(1);
  });
});
