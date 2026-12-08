import { act } from 'react';
import type { ReactElement } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SessionType } from '@/lib/sessions';

import { useAdminAction, useSessionAction } from './useAdminAction';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type Outcome = { ok: boolean; message: string };

let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function render(element: ReactElement) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(element));
}

describe('useAdminAction', () => {
  let latest: ReturnType<typeof useAdminAction>;
  function capture(value: typeof latest) {
    latest = value;
  }
  function Probe() {
    capture(useAdminAction());
    return null;
  }

  it('is pending while the task runs and lowers the flag on success', async () => {
    render(<Probe />);
    const task = deferred<void>();
    let running!: Promise<void>;
    act(() => {
      running = latest.run(() => task.promise);
    });
    expect(latest.isPending).toBe(true);
    await act(async () => {
      task.resolve();
      await running;
    });
    expect(latest.isPending).toBe(false);
  });

  it('hands a rejection to onError and still lowers the flag', async () => {
    render(<Probe />);
    const onError = vi.fn();
    const failure = new Error('nope');
    await act(() => latest.run(() => Promise.reject(failure), { onError }));
    expect(onError).toHaveBeenCalledWith(failure);
    expect(latest.isPending).toBe(false);
  });
});

describe('useSessionAction', () => {
  let latest: ReturnType<typeof useSessionAction<Outcome>>;
  function capture(value: typeof latest) {
    latest = value;
  }
  function Probe({ session }: { session: SessionType }) {
    capture(useSessionAction<Outcome>(session));
    return null;
  }

  function start(
    perform: (sessionType: SessionType) => Promise<Outcome>,
    applyIfStillSelected = vi.fn(),
  ) {
    let running!: Promise<void>;
    act(() => {
      running = latest.run({
        perform,
        toFailure: (error) => ({ ok: false, message: String(error) }),
        applyIfStillSelected,
      });
    });
    return { running, applyIfStillSelected };
  }

  it('labels the outcome with the session and applies it when still selected', async () => {
    render(<Probe session="quali" />);
    const perform = vi.fn(async () => ({ ok: true, message: 'done' }));
    const { running, applyIfStillSelected } = start(perform);
    expect(latest.isPending).toBe(true);
    await act(() => running);

    expect(perform).toHaveBeenCalledWith('quali');
    expect(latest.outcome).toEqual({
      sessionType: 'quali',
      ok: true,
      message: 'done',
    });
    expect(applyIfStillSelected).toHaveBeenCalledWith({
      ok: true,
      message: 'done',
    });
    expect(latest.isPending).toBe(false);
  });

  it('drops the form side effect and hides the outcome after a session switch', async () => {
    render(<Probe session="quali" />);
    const request = deferred<Outcome>();
    const { running, applyIfStillSelected } = start(() => request.promise);

    act(() => root!.render(<Probe session="race" />));
    await act(async () => {
      request.resolve({ ok: true, message: 'quali order' });
      await running;
    });

    expect(applyIfStillSelected).not.toHaveBeenCalled();
    expect(latest.isPending).toBe(false);
    expect(latest.outcome).toBeNull();

    // The answer was kept for the session it was asked for.
    act(() => root!.render(<Probe session="quali" />));
    expect(latest.outcome).toEqual({
      sessionType: 'quali',
      ok: true,
      message: 'quali order',
    });
  });

  it('turns a rejection into a failure outcome for the session', async () => {
    render(<Probe session="sprint" />);
    const { running, applyIfStillSelected } = start(() =>
      Promise.reject('offline'),
    );
    await act(() => running);

    expect(latest.outcome).toEqual({
      sessionType: 'sprint',
      ok: false,
      message: 'offline',
    });
    expect(applyIfStillSelected).not.toHaveBeenCalled();
    expect(latest.isPending).toBe(false);
  });

  it('clears the previous outcome when a new request starts', async () => {
    render(<Probe session="race" />);
    await act(
      () => start(async () => ({ ok: false, message: 'not yet' })).running,
    );
    expect(latest.outcome?.message).toBe('not yet');

    const request = deferred<Outcome>();
    const { running } = start(() => request.promise);
    expect(latest.outcome).toBeNull();
    await act(async () => {
      request.resolve({ ok: true, message: 'published' });
      await running;
    });
    expect(latest.outcome?.message).toBe('published');
  });
});
