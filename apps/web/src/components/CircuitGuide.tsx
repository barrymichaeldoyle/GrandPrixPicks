import { TrackPanel } from '@/components/race-weekend/TrackPanel';
import { READING_HEADING } from '@/components/reading/readingClasses';
import type { CircuitLap } from '@/lib/circuitContent';
import type { CircuitGuide as CircuitGuideContent } from '@/lib/circuitGuides';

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
  circuitName: string;
  lap?: CircuitLap | null;
  corners?: readonly (readonly [string, string])[];
};

/**
 * Circuit briefing for a race without a reviewed circuit piece, on the reading
 * surface, server-side and independent of auth. This is the only place the
 * guide is published, so it runs in full.
 */
export function CircuitGuide({
  guide,
  circuitName,
  lap = null,
  corners = [],
}: CircuitGuideProps) {
  if (!guide) {
    return null;
  }

  return (
    <section aria-labelledby="circuit-guide-heading">
      <TrackPanel lap={lap} circuitName={circuitName} corners={corners}>
        <h2
          id="circuit-guide-heading"
          className={`${READING_HEADING} md:text-5xl`}
        >
          {circuitName}
        </h2>
        <p className="gpp-reading-copy mt-4 max-w-[36em]">{guide.character}</p>
        <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
          {guide.traits.map((trait) => (
            <div key={trait.label}>
              <dt className="text-sm text-rd-soft">{trait.label}</dt>
              <dd className="text-lg font-black text-rd-head">{trait.value}</dd>
            </div>
          ))}
        </dl>
        <div className={lap ? '' : 'md:grid md:grid-cols-3 md:gap-10'}>
          {SECTIONS.map((section) => (
            <div key={section.key} className="mt-8 max-w-[36em]">
              <h3 className="text-2xl leading-tight font-black tracking-tight">
                {section.heading}
              </h3>
              <p className="gpp-reading-copy mt-2">{guide[section.key]}</p>
            </div>
          ))}
        </div>
      </TrackPanel>
    </section>
  );
}
