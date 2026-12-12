import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { StandingsChartsSection } from './StandingsChartsSection';

const lifecycle = vi.hoisted(() => ({ mount: vi.fn() }));
vi.mock('./charts/standingsCharts', async () => {
  const { useEffect } = await import('react');
  function ProgressionChart() {
    useEffect(() => {
      lifecycle.mount();
    }, []);
    return <p data-testid="chart">Chart</p>;
  }
  return { ProgressionChart };
});

it('loads the chart only once it nears the viewport', async () => {
  let enterViewport: (() => void) | undefined;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        enterViewport = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    },
  );
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () =>
      root.render(
        <StandingsChartsSection
          idPrefix="test"
          unit="driver"
          series={[]}
          rounds={[]}
          summary=""
        />,
      ),
    );
    expect(lifecycle.mount).not.toHaveBeenCalled();
    // The no-JavaScript table of the same numbers is there from the start.
    expect(container.textContent).toContain('View as table');
    await act(async () => enterViewport!());
    await vi.waitFor(() => expect(lifecycle.mount).toHaveBeenCalledTimes(1));
    expect(container.querySelector('[data-testid="chart"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
