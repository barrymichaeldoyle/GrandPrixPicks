import {
  parseRaceContent,
  type RaceContentInline,
} from '@grandprixpicks/shared/raceContent';

import { ExternalSource } from '@/components/race-writeups/ExternalSource';

/**
 * Hand-written race content (`packages/shared/src/raceContent`), as HTML.
 *
 * Mobile renders the same files through its own `RaceContent`. Anything this
 * draws, that one has to draw too, which is why the markup is so small.
 */
export function RaceContent({ body }: { body: string }) {
  const blocks = parseRaceContent(body);
  return (
    <div className="max-w-[68ch] space-y-4">
      {blocks.map((block, index) =>
        block.kind === 'heading' ? (
          <h3
            // Content is static; order is the identity.
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            className="pt-2 text-xl leading-tight font-medium tracking-tight text-text"
          >
            {block.text}
          </h3>
        ) : (
          // oxlint-disable-next-line react/no-array-index-key
          <p key={index} className="gpp-reading-copy text-text-muted">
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
