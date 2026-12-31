import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import type {
  RaceContentPiece,
  RaceContentSource,
} from '@grandprixpicks/shared/raceContent';

import { CircuitGuide } from '@/components/CircuitGuide';
import { ExternalSource } from '@/components/race-writeups/ExternalSource';
import { READING_HEADING } from '@/components/reading/readingClasses';
import type { CircuitLap } from '@/lib/circuitContent';
import type { CircuitGuide as CircuitGuideContent } from '@/lib/circuitGuides';

import { RaceContent } from './RaceContent';
import { TrackPanel } from './TrackPanel';

/** Stable, so a shared link can land on the section. */
const TRACK_STORY_ANCHOR = 'the-track';

/**
 * The hand-written part of a race weekend page: the circuit piece, then this
 * weekend's notes when there are any. See `docs/race-weekend-page.md`.
 *
 * Until a circuit has a reviewed piece, the older `CircuitGuide` stands in,
 * so no page goes without something about the place.
 *
 * The piece, notes, guide and map come from the route's loader
 * (`lib/circuitContent.ts`), not an import: all 24 circuits in the
 * bundle were most of the first download.
 */
export function TrackStory({
  raceSlug,
  raceName,
  piece,
  notes,
  guide,
  lap,
  corners,
}: {
  raceSlug: string;
  raceName: string;
  /** The reviewed circuit piece (`getCircuitPieceForRace`), or null. */
  piece: RaceContentPiece | null;
  /** This weekend's reviewed notes (`getRaceNotes`), or null. */
  notes: RaceContentPiece | null;
  /** The older circuit guide, shown while there is no piece. */
  guide: CircuitGuideContent | null;
  /** The circuit's map, or null. */
  lap: CircuitLap | null;
  /** The map's legend: turn numbers with the names the piece uses. */
  corners: readonly (readonly [string, string])[];
}) {
  const circuitName = getCircuitForRace(raceSlug)?.name ?? raceName;
  if (!piece) {
    return (
      <CircuitGuide
        guide={guide}
        circuitName={circuitName}
        lap={lap}
        corners={corners}
      />
    );
  }
  const sources = uniqueSources([...piece.sources, ...(notes?.sources ?? [])]);

  return (
    <section
      id={TRACK_STORY_ANCHOR}
      aria-labelledby="track-story-heading"
      className="scroll-mt-(--nav-height)"
    >
      <TrackPanel lap={lap} circuitName={circuitName} corners={corners}>
        <h2
          id="track-story-heading"
          className={`${READING_HEADING} mb-4 md:text-5xl`}
        >
          {circuitName}
        </h2>
        <RaceContent body={piece.body} corners={corners} />
        {notes ? (
          <div className="mt-4">
            <RaceContent body={notes.body} corners={corners} />
          </div>
        ) : null}
        <p className="mt-8 max-w-[68ch] text-sm leading-relaxed text-rd-soft">
          Sources:{' '}
          {sources.map((source, index) => (
            <span key={source.href}>
              {index > 0 ? ', ' : null}
              <ExternalSource href={source.href}>{source.label}</ExternalSource>
            </span>
          ))}
          .
        </p>
      </TrackPanel>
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
