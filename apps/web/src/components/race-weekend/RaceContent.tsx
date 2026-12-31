import {
  parseRaceContent,
  type RaceContentInline,
} from '@grandprixpicks/shared/raceContent';

import { ExternalSource } from '@/components/race-writeups/ExternalSource';
import { READING_HEADING } from '@/components/reading/readingClasses';
import { cornerMentions } from '@/lib/cornerMentions';

/**
 * Hand-written race content (`packages/shared/src/raceContent`), as HTML.
 *
 * Mobile renders the same files through its own `RaceContent`. Anything this
 * draws, that one has to draw too, which is why the markup is so small.
 */
export function RaceContent({
  body,
  corners = [],
}: {
  body: string;
  /** Named corners, so each paragraph can say which ones it is about. */
  corners?: readonly (readonly [string, string])[];
}) {
  const blocks = parseRaceContent(body);
  return (
    <div className="max-w-[36em] space-y-4 text-[1.1875rem] leading-relaxed md:text-xl md:leading-relaxed">
      {blocks.map((block, index) =>
        block.kind === 'heading' ? (
          <h3
            // Content is static; order is the identity.
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            className={`pt-4 ${READING_HEADING}`}
          >
            {block.text}
          </h3>
        ) : (
          <p
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            data-corners={cornerMentions(
              block.inlines.map((inline) => inline.text).join(''),
              corners,
            ).join(' ')}
          >
            {block.inlines.map((inline, inlineIndex) => (
              // oxlint-disable-next-line react/no-array-index-key
              <Inline key={inlineIndex} inline={inline} />
            ))}
          </p>
        ),
      )}
    </div>
  );
}

function Inline({ inline }: { inline: RaceContentInline }) {
  switch (inline.kind) {
    case 'text':
      return inline.text;
    case 'emphasis':
      return <em>{inline.text}</em>;
    case 'link':
      return <ExternalSource href={inline.href}>{inline.text}</ExternalSource>;
  }
}
