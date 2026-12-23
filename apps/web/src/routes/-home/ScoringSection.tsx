import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { scoreTopFive, scoreBand } from '@grandprixpicks/shared/scoring';
import { ArrowRight, RefreshCw } from 'lucide-react';

import { ScoringBands } from '@/components/ScoringBands';
import { captureAnalyticsEvent } from '@/lib/analytics';

const picks = ['Norris', 'Leclerc', 'Verstappen', 'Piastri', 'Russell'];
const finishes = [
  [
    'Norris',
    'Piastri',
    'Leclerc',
    'Hamilton',
    'Verstappen',
    'Alonso',
    'Sainz',
    'Russell',
  ],
  ['Leclerc', 'Norris', 'Verstappen', 'Piastri', 'Hamilton', 'Russell'],
  picks,
];
const awards = {
  exact: ['Exact position', 'text-result-exact'],
  near: ['1 place off', 'text-result-near'],
  top5: ['In the top five', 'text-result-top5'],
  miss: ['Outside the top five', 'text-text-muted'],
} as const;

function ExampleScore() {
  const [index, setIndex] = useState(0);
  const { total, breakdown } = scoreTopFive({
    picks,
    classification: finishes[index]!,
  });
  return (
    <div className="bg-surface">
      <div className="broadcast-field flex items-center justify-between px-4 py-3 text-white sm:px-5">
        <h3 className="font-title text-xl font-semibold">Example score</h3>
        <span
          aria-live="polite"
          aria-atomic="true"
          className="gpp-mono text-sm"
        >
          <strong className="text-3xl">{total}</strong> / 25
          <span className="sr-only"> points</span>
        </span>
      </div>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">
          Example picks and finishing positions
        </caption>
        <thead className="text-xs text-text-muted">
          <tr>
            <th className="py-2 pl-3 font-medium sm:pl-5">Driver</th>
            <th className="w-10 text-center font-medium sm:w-20">Pick</th>
            <th className="w-4" aria-label="to" />
            <th className="w-12 text-center font-medium sm:w-20">Finish</th>
            <th className="w-14 pr-3 text-right font-medium sm:w-24 sm:pr-5">
              Pts
            </th>
          </tr>
        </thead>
        <tbody>
          {breakdown.map(
            ({ driverId, predictedPosition, actualPosition, points }) => {
              const [label, color] = awards[scoreBand(points)];
              return (
                <tr key={driverId} className="border-t border-border">
                  <th scope="row" className="py-2 pl-3 font-semibold sm:pl-5">
                    {driverId}
                    <span className="block text-xs font-normal text-text-muted">
                      {label}
                    </span>
                  </th>
                  <td className="gpp-mono text-center text-text-muted">
                    P{predictedPosition}
                  </td>
                  <td>
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 text-text-muted"
                    />
                  </td>
                  <td className="gpp-mono text-center font-semibold">
                    P{actualPosition}
                  </td>
                  <td
                    className={`gpp-mono pr-3 text-right text-xl font-bold sm:pr-5 ${color}`}
                  >
                    {points ? `+${points}` : 0}
                  </td>
                </tr>
              );
            },
          )}
        </tbody>
      </table>
      <button
        type="button"
        onClick={() => setIndex((i) => (i + 1) % finishes.length)}
        className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 border-y border-border text-sm font-semibold hover:bg-surface-muted"
      >
        <RefreshCw aria-hidden="true" className="size-4" />
        Try another finish
      </button>
    </div>
  );
}

export function ScoringSection() {
  return (
    <section
      aria-labelledby="landing-scoring-heading"
      className="py-10 sm:py-16"
    >
      <div className="landing-frame">
        <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 id="landing-scoring-heading" className="broadcast-title">
              How scoring works
            </h2>
            <p className="gpp-reading-copy-lg mt-3 text-text-muted">
              Pick the top five in order for up to 25 points per session.
            </p>
            <ScoringBands variant="list" className="mt-6" />
          </div>
          <ExampleScore />
        </div>
        <div className="mt-7 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="gpp-reading-copy text-text-muted">
            <strong className="text-text">Team-mate picks:</strong> each correct
            call adds 1 point to your Combined score.
          </p>
          <Link
            to="/how-to-play"
            className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-accent hover:underline"
            onClick={() =>
              captureAnalyticsEvent('landing_scoring_rules_clicked', {
                source: 'landing_scoring',
              })
            }
          >
            Full scoring rules
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        {/* Kept for the guides' sake: the home page is the strongest page
            linking to them. It was a headed, ruled block of three accent
            links, which read as a section of its own with nothing in it. */}
        <nav aria-label="F1 prediction guides" className="mt-5">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <li>
              <Link
                to="/f1-standings"
                className="text-text-muted underline decoration-border-strong underline-offset-4 hover:text-text"
              >
                2026 F1 standings
              </Link>
            </li>
            <li>
              <Link
                to="/guides/$guideSlug"
                params={{ guideSlug: 'f1-points-system-explained' }}
                className="text-text-muted underline decoration-border-strong underline-offset-4 hover:text-text"
              >
                F1 points system explained
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </section>
  );
}
