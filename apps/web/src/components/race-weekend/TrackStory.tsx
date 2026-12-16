import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import type {
  RaceContentPiece,
  RaceContentSource,
} from '@grandprixpicks/shared/raceContent';

import { CircuitGuide } from '@/components/CircuitGuide';
import type { CircuitGuide as CircuitGuideContent } from '@/lib/circuitGuides';
import { ExternalSource } from '@/components/race-writeups/ExternalSource';

import { RaceContent } from './RaceContent';

/** Stable, so a shared link can land on the section. */
const TRACK_STORY_ANCHOR = 'the-track';

/**
 * The hand-written part of a race weekend page: the circuit piece, then this
 * weekend's notes when there are any. See `docs/race-weekend-page.md`.
 *
 * Until a circuit has a reviewed piece, the older `CircuitGuide` stands in,
 * so no page goes without something about the place.
 *
 * The piece, notes and guide come from the route's loader
 * (`lib/circuitContent.ts`), not an import: all 24 circuits in the
 * bundle were most of the first download.
 */
export function TrackStory({
  raceSlug,
  raceName,
  piece,
  notes,
  guide,
}: {
  raceSlug: string;
  raceName: string;
  /** The reviewed circuit piece (`getCircuitPieceForRace`), or null. */
  piece: RaceContentPiece | null;
  /** This weekend's reviewed notes (`getRaceNotes`), or null. */
  notes: RaceContentPiece | null;
  /** The older circuit guide, shown while there is no piece. */
  guide: CircuitGuideContent | null;
}) {
  if (!piece) {
    return (
      <CircuitGuide guide={guide} raceSlug={raceSlug} raceName={raceName} />
    );
  }
  const circuit = getCircuitForRace(raceSlug);
  const sources = uniqueSources([...piece.sources, ...(notes?.sources ?? [])]);

  return (
    <section
      id={TRACK_STORY_ANCHOR}
      aria-labelledby="track-story-heading"
      className="mt-10 scroll-mt-24 border-t border-border pt-8"
    >
      <h2
        id="track-story-heading"
        className="text-2xl leading-tight font-normal tracking-tight text-text sm:text-3xl"
      >
        {circuit?.name ?? raceName}
      </h2>
      {circuit ? (
        <p className="mt-1 text-sm text-text-muted">
          {/* City-states (Singapore, Monaco) would read "Singapore, Singapore". */}
          {circuit.locality === circuit.country
            ? circuit.country
            : `${circuit.locality}, ${circuit.country}`}
        </p>
      ) : null}
      <div className="mt-6 space-y-8">
        <RaceContent body={piece.body} />
        {notes ? <RaceContent body={notes.body} /> : null}
      </div>
      <p className="mt-8 max-w-[68ch] text-sm leading-relaxed text-text-muted">
        Sources:{' '}
        {sources.map((source, index) => (
          <span key={source.href}>
            {index > 0 ? ', ' : null}
            <ExternalSource href={source.href}>{source.label}</ExternalSource>
          </span>
        ))}
        .
      </p>
    </section>
  );
}

function uniqueSources(
  sources: readonly RaceContentSource[],
): RaceContentSource[] {
  const seen = new Set<string>();
  return sources.filter((source) => {
    if (seen.has(source.href)) {
      return false;
    }
    seen.add(source.href);
    return true;
  });
}
