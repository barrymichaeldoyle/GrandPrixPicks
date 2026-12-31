import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { scoreTopFive } from '@grandprixpicks/shared/scoring';
import { RefreshCw } from 'lucide-react';

import { Button } from '@/components/Button/Button';
import { CodePlate } from '@/components/night/CodePlate';
import { Kerb } from '@/components/night/Kerb';
import { Podium } from '@/components/night/Podium';
import { PodiumSlot } from '@/components/night/PodiumSlot';
import { ScoringBands } from '@/components/ScoringBands';
import { pickMood } from '@/components/TopFivePodium';
import { captureAnalyticsEvent } from '@/lib/analytics';

const DRIVERS = {
  NOR: { name: 'Norris', team: 'McLaren' },
  LEC: { name: 'Leclerc', team: 'Ferrari' },
  VER: { name: 'Verstappen', team: 'Red Bull Racing' },
  PIA: { name: 'Piastri', team: 'McLaren' },
  RUS: { name: 'Russell', team: 'Mercedes' },
  HAM: { name: 'Hamilton', team: 'Ferrari' },
  ALO: { name: 'Alonso', team: 'Aston Martin' },
  SAI: { name: 'Sainz', team: 'Williams' },
} as const;
type Code = keyof typeof DRIVERS;

const picks: Code[] = ['NOR', 'LEC', 'VER', 'PIA', 'RUS'];
const finishes: Code[][] = [
  ['NOR', 'PIA', 'LEC', 'HAM', 'VER', 'ALO', 'SAI', 'RUS'],
  ['LEC', 'NOR', 'VER', 'PIA', 'HAM', 'RUS'],
  picks,
];

/** Five picks on the podium, what each scored, and the finish under them. */
function ExampleScore() {
  const [index, setIndex] = useState(0);
  const finish = finishes[index]!;
  const { total, breakdown } = scoreTopFive({ picks, classification: finish });
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-xl font-black text-text">Example score</h3>
        <span
          aria-live="polite"
          aria-atomic="true"
          className="font-bold text-text-muted tabular-nums"
        >
          <strong className="text-5xl leading-none font-black tracking-display text-accent">
            {total}
          </strong>{' '}
          / 25
          <span className="sr-only"> points</span>
        </span>
      </div>
      {/* The podium is the picture; this list is the same facts in words. */}
      <ol className="sr-only">
        {breakdown.map(
          ({ driverId, predictedPosition, actualPosition, points }) => (
            <li key={driverId}>
              {DRIVERS[driverId].name}: picked P{predictedPosition}, finished P
              {actualPosition}, {points} {points === 1 ? 'point' : 'points'}
            </li>
          ),
        )}
      </ol>
      <div aria-hidden="true" className="mt-4">
        <Podium>
          {breakdown.map(({ driverId, predictedPosition, points }) => (
            <PodiumSlot
              key={driverId}
              position={predictedPosition}
              driver={{ code: driverId, team: DRIVERS[driverId].team }}
              points={points}
              mood={pickMood(points)}
            />
          ))}
        </Podium>
        <Kerb className="mt-2 mb-2.5" />
        <ol className="grid grid-cols-5 gap-[7px] md:gap-3">
          {finish.slice(0, 5).map((code) => (
            <li key={code} className="min-w-0">
              <CodePlate
                code={code}
                team={DRIVERS[code].team}
                size="md"
                className="w-full min-w-0! justify-center"
              />
            </li>
          ))}
        </ol>
        <p className="mt-2 text-center text-sm text-text-muted">
          How they finished
        </p>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="md"
        leftIcon={RefreshCw}
        className="mt-4 w-full"
        onClick={() => setIndex((i) => (i + 1) % finishes.length)}
      >
        Try another finish
      </Button>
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
            <h2 id="landing-scoring-heading" className="night-title">
              How scoring works
            </h2>
            <p className="mt-3 text-lg text-text">
              Pick the top five in order for up to 25 points per session.
            </p>
            <ScoringBands variant="list" className="mt-6" />
          </div>
          <ExampleScore />
        </div>
        <div className="mt-8 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-text">
            Earn 1 extra point for each team-mate battle you call correctly.
          </p>
          <Link
            to="/how-to-play"
            className="night-link inline-flex min-h-11 shrink-0 items-center font-bold"
            onClick={() =>
              captureAnalyticsEvent('landing_scoring_rules_clicked', {
                source: 'landing_scoring',
              })
            }
          >
            Full scoring rules
          </Link>
        </div>

        {/* Kept for the guides' sake: the home page is the strongest page
            linking to them. It was a headed, ruled block of three accent
            links, which read as a section of its own with nothing in it. */}
        <nav aria-label="F1 prediction guides" className="mt-1">
          <ul className="flex flex-wrap gap-x-6 text-sm">
            <li>
              <Link
                to="/f1-standings"
                className="inline-flex min-h-11 items-center text-text-muted underline underline-offset-4 hover:text-text"
              >
                F1 standings
              </Link>
            </li>
            <li>
              <Link
                to="/guides/$guideSlug"
                params={{ guideSlug: 'f1-points-system-explained' }}
                className="inline-flex min-h-11 items-center text-text-muted underline underline-offset-4 hover:text-text"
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
