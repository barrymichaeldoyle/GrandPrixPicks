import { act } from 'react';
import type { Root } from 'react-dom/client';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useAmendmentForm } from './useAmendmentForm';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let latest: ReturnType<typeof useAmendmentForm>;

function capture(value: typeof latest) {
  latest = value;
}

function Probe({ hasResult }: { hasResult: boolean }) {
  capture(useAmendmentForm({ hasResult }));
  return null;
}

function render(hasResult: boolean) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<Probe hasResult={hasResult} />));
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
});

describe('useAmendmentForm', () => {
  it('starts as a quiet correction with nothing to send', () => {
    render(true);
    expect(latest.isAmendment).toBe(false);
    expect(latest.amendmentNoteMissing).toBe(false);
    expect(latest.publishArgs).toEqual({
      amendmentNote: undefined,
      amendmentSourceUrl: undefined,
      pauseRecheck: false,
    });
  });

  it('is never an amendment without a saved result', () => {
    render(false);
    act(() => latest.setUpdateMode('amendment'));
    expect(latest.isAmendment).toBe(false);
    expect(latest.publishArgs.amendmentNote).toBeUndefined();
  });

  it('requires a note and sends the trimmed fields for an amendment', () => {
    render(true);
    act(() => latest.setUpdateMode('amendment'));
    expect(latest.amendmentNoteMissing).toBe(true);

    act(() => {
      latest.setAmendmentNote('  Penalty applied  ');
      latest.setAmendmentSourceUrl('   ');
    });
    expect(latest.amendmentNoteMissing).toBe(false);
    expect(latest.amendmentSourceUrlInvalid).toBe(false);
    expect(latest.publishArgs).toEqual({
      amendmentNote: 'Penalty applied',
      amendmentSourceUrl: undefined,
      pauseRecheck: false,
    });

    act(() => latest.setAmendmentSourceUrl('not a url'));
    expect(latest.amendmentSourceUrlInvalid).toBe(true);
  });

  it('reset clears every field and keeps its identity', () => {
    render(true);
    const reset = latest.reset;
    act(() => {
      latest.setUpdateMode('amendment');
      latest.setAmendmentNote('note');
      latest.setAmendmentSourceUrl('https://example.com');
      latest.setPauseRecheck(true);
    });
    act(() => latest.reset());
    expect(latest.reset).toBe(reset);
    expect(latest.updateMode).toBe('correction');
    expect(latest.amendmentNote).toBe('');
    expect(latest.amendmentSourceUrl).toBe('');
    expect(latest.pauseRecheck).toBe(false);
  });
});
