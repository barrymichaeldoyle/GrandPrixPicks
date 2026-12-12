import { lazy, Suspense, useEffect, useRef, useState } from 'react';

import type { ChartRound, ChartSeries } from './charts/series';
import { PLOT_HEIGHT } from './charts/chartLayout';

const ProgressionChart = lazy(() =>
  import('./charts/standingsCharts').then((module) => ({
    default: module.ProgressionChart,
  })),
);

/**
 * Loads the chart once it is close to the viewport.
 *
 * It sits below a table that already carries every final number, so nobody
 * is waiting on it: the chart code should not be in the way of the page
 * rendering, and on a visit that never scrolls that far it is never fetched.
 */
function useNearViewport() {
  const ref = useRef<HTMLElement | null>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) {
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      // Cannot be derived during render: the server has no
      // IntersectionObserver either, so a render-time check would say
      // "show the charts" on the server and "observe" on the client, and
      // hydration would disagree. Only a browser old enough to lack the
      // observer reaches this, and it gets the charts immediately.
      // oxlint-disable-next-line react/set-state-in-effect
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return { ref, near };
}

function ChartPlaceholder({ height }: { height: number }) {
  return (
    <div style={{ minHeight: height }}>
      <div
        aria-hidden
        style={{ height }}
        className="w-full rounded-lg border border-border/60 bg-surface-muted/30"
      />
      <noscript>
        <p className="mt-2 text-xs text-text-muted">
          The chart needs JavaScript. The same figures are in the table below.
        </p>
      </noscript>
    </div>
  );
}

/**
 * The same numbers as a chart, in a table.
 *
 * Server-rendered inside a collapsed disclosure rather than built on demand:
 * closed `<details>` content is still in the document, so the progression a
 * chart draws is readable with JavaScript off and indexable by a crawler that
 * never runs it.
 */
function RoundMatrixTable({
  caption,
  rounds,
  series,
  value,
}: {
  caption: string;
  rounds: readonly ChartRound[];
  series: readonly ChartSeries[];
  value: (entry: ChartSeries, round: ChartRound) => string | number | undefined;
}) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-accent underline-offset-2 hover:underline">
        View as table
      </summary>
      <div
        role="region"
        aria-label={caption}
        tabIndex={0}
        className="mt-2 overflow-x-auto rounded-lg border border-border"
      >
        <table className="w-full border-collapse text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="bg-surface-muted/50 text-left text-text-muted">
              <th scope="col" className="px-2 py-2">
                Round
              </th>
              {series.map((entry) => (
                <th
                  key={entry.key}
                  scope="col"
                  className="px-2 py-2 text-right"
                >
                  {entry.shortLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rounds.map((round) => (
              <tr key={round.round} className="border-t border-border/70">
                <th scope="row" className="px-2 py-1.5 text-left font-normal">
                  {round.round}. {round.name}
                  {round.hasSprint ? ' (sprint)' : ''}
                </th>
                {series.map((entry) => (
                  <td
                    key={entry.key}
                    className="gpp-mono px-2 py-1.5 text-right text-text-muted"
                  >
                    {value(entry, round) ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * Championship points round by round, under one championship table.
 *
 * The one chart the page keeps, because it is the one thing the table cannot
 * show: how the season got to the final order. A bar chart of the gaps and a
 * position-by-round chart used to sit beside it on tabs; the first restated
 * the table and the second restated this.
 */
export function StandingsChartsSection({
  idPrefix,
  unit,
  series,
  rounds,
  summary,
}: {
  idPrefix: string;
  /** What a row is ("driver", "team"), for the screen-reader heading. */
  unit: string;
  series: readonly ChartSeries[];
  rounds: readonly ChartRound[];
  summary: string;
}) {
  const { ref, near } = useNearViewport();
  const headingId = `${idPrefix}-progression-chart`;

  return (
    <section
      ref={ref}
      aria-labelledby={headingId}
      className="mt-8 border-t border-border pt-6"
    >
      <h3 id={headingId} className="mb-3 text-base font-semibold text-text">
        Points by round
        <span className="sr-only"> ({unit}s)</span>
      </h3>
      <div style={{ minHeight: PLOT_HEIGHT }}>
        {near ? (
          <Suspense fallback={<ChartPlaceholder height={PLOT_HEIGHT} />}>
            <ProgressionChart
              series={series}
              rounds={rounds}
              summary={summary}
            />
          </Suspense>
        ) : (
          <ChartPlaceholder height={PLOT_HEIGHT} />
        )}
      </div>
      <RoundMatrixTable
        caption={`Championship points after each round, by ${unit}`}
        rounds={rounds}
        series={series}
        value={(entry, round) =>
          entry.rounds.find((row) => row.round === round.round)?.cumulative
        }
      />
    </section>
  );
}
