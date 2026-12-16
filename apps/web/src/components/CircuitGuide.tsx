import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';

import type { CircuitGuide as CircuitGuideContent } from '@/lib/circuitGuides';
import { getRaceWriteup } from '@/lib/raceWriteups';

/** Prose fields in reading order. `character` is shown above as the intro. */
type ProseKey = Exclude<keyof CircuitGuideContent, 'traits' | 'character'>;

const SECTIONS: readonly { key: ProseKey; heading: string }[] = [
  { key: 'layout', heading: 'What the lap demands' },
  { key: 'racing', heading: 'How the racing unfolds' },
  { key: 'predicting', heading: 'Picking a Top 5 here' },
];

type CircuitGuideProps = {
  /**
   * The guide for this race's circuit (`getCircuitGuide`), or null. It comes
   * from the route's loader (`lib/circuitContent.ts`) rather than an import,
   * so the bundle does not carry every circuit's guide to show one.
   */
  guide: CircuitGuideContent | null;
  raceSlug: string;
  raceName: string;
};

/**
 * Circuit briefing rendered on every race page, server-side and independent of
 * auth. It is the page's substantive content before a weekend has run: without
 * it a future race is a schedule table and a "not yet open" line.
 *
 * This runs the guide in full. It used to share that ground with
 * `/circuits/:slug`, which reproduced about 70% of it on a page of its own;
 * that page is gone and this is the only place the briefing is published now,
 * so there is nothing left to trim it against.
 */
export function CircuitGuide({ guide, raceSlug, raceName }: CircuitGuideProps) {
  if (!guide) {
    return null;
  }
  const circuit = getCircuitForRace(raceSlug);
  // From the registry, not a hardcoded slug. This read `raceSlug ===
  // 'italy-2026'` and had already fallen behind: the Madring write-up shipped
  // and this nav never learned about it.
  const writeup = getRaceWriteup(raceSlug);

  return (
    <section
      aria-labelledby="circuit-guide-heading"
      className="mt-10 border-t border-border pt-8"
    >
      {/*
        Muted, not accent. The eyebrow takes the accent only when the section
        is a step in the picks flow; reference material is not, and on
        a scored race page this was one of the loudest chartreuse elements
        below the fold while the page's actual call to action had none.
      */}
      <p className="gpp-label">Circuit guide</p>
      {/*
        Headline role, matching "Session results" above it. At `2xl`/600 this
        heading outweighed both of them and, before the race name was given
        its display role, it was the largest text on the page.
      */}
      <h2
        id="circuit-guide-heading"
        className="mt-2 text-2xl leading-tight font-normal tracking-tight text-text sm:text-3xl"
      >
        {circuit ? circuit.name : raceName}
      </h2>
      {circuit && (
        <p className="mt-1 text-sm text-text-muted">
          {/* City-states (Singapore, Monaco) would read "Singapore, Singapore". */}
          {circuit.locality === circuit.country
            ? circuit.country
            : `${circuit.locality}, ${circuit.country}`}
        </p>
      )}

      <p className="gpp-reading-copy mt-4 max-w-3xl text-text-muted">
        {guide.character}
      </p>

      <dl className="mt-6 grid gap-px border border-border bg-border sm:grid-cols-3">
        {guide.traits.map((trait) => (
          <div key={trait.label} className="bg-surface px-4 py-3">
            <dt className="gpp-label">{trait.label}</dt>
            <dd className="gpp-mono mt-1 text-sm text-text">{trait.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid gap-8 md:grid-cols-3">
        {SECTIONS.map((section) => (
          <div key={section.key}>
            <h3 className="text-xl leading-tight font-medium tracking-tight text-text">
              {section.heading}
            </h3>
            <p className="gpp-reading-copy mt-2 text-text-muted">
              {guide[section.key]}
            </p>
          </div>
        ))}
      </div>

      {writeup && (
        <nav
          aria-label={`${raceName} guides`}
          className="mt-6 flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:gap-x-6"
        >
          {writeup && (
            <Link
              to={writeup.to}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:text-accent-hover hover:decoration-current"
            >
              {writeup.cta}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
