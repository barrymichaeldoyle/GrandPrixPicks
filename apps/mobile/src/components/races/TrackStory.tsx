import { getCircuitForRace } from '@grandprixpicks/shared/circuits';
import {
  getCircuitPieceForRace,
  getRaceNotes,
  parseRaceContent,
  type RaceContentInline,
  type RaceContentSource,
} from '@grandprixpicks/shared/raceContent';
import * as WebBrowser from 'expo-web-browser';

import { Text, View } from '../../tw';

/**
 * The race screen's track section: the circuit piece and this weekend's
 * notes, from the same files the web page renders
 * (`packages/shared/src/raceContent`, `docs/race-weekend-page.md`).
 *
 * Renders nothing until the circuit has a reviewed piece.
 */
export function TrackStory({ raceSlug }: { raceSlug: string }) {
  const piece = getCircuitPieceForRace(raceSlug);
  if (!piece) {
    return null;
  }
  const notes = getRaceNotes(raceSlug);
  const circuit = getCircuitForRace(raceSlug);
  const seen = new Set<string>();
  const sources = [...piece.sources, ...(notes?.sources ?? [])].filter(
    (source) => !seen.has(source.href) && Boolean(seen.add(source.href)),
  );

  return (
    <View className="gap-3">
      <View className="gap-0.5">
        <Text
          accessibilityRole="header"
          className="text-foreground text-lg font-bold"
        >
          {circuit?.name ?? raceSlug}
        </Text>
        {circuit ? (
          <Text className="text-muted text-xs">
            {circuit.locality === circuit.country
              ? circuit.country
              : `${circuit.locality}, ${circuit.country}`}
          </Text>
        ) : null}
      </View>
      <RaceContent body={piece.body} />
      {notes ? <RaceContent body={notes.body} /> : null}
      <Sources sources={sources} />
    </View>
  );
}

function RaceContent({ body }: { body: string }) {
  return (
    <View className="gap-3">
      {parseRaceContent(body).map((block, index) =>
        block.kind === 'heading' ? (
          <Text
            // Content is static; order is the identity.
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            accessibilityRole="header"
            className="text-foreground pt-1 text-base font-bold"
          >
            {block.text}
          </Text>
        ) : (
          // oxlint-disable-next-line react/no-array-index-key
          <Text key={index} className="text-muted text-sm leading-6">
            {block.inlines.map((inline, inlineIndex) => (
              // oxlint-disable-next-line react/no-array-index-key
              <Inline key={inlineIndex} inline={inline} />
            ))}
          </Text>
        ),
      )}
    </View>
  );
}

function Inline({ inline }: { inline: RaceContentInline }) {
  switch (inline.kind) {
    case 'text':
      return inline.text;
    case 'emphasis':
      return <Text className="italic">{inline.text}</Text>;
    case 'link':
      return (
        <Text
          accessibilityRole="link"
          className="text-foreground font-semibold underline"
          onPress={() => {
            void WebBrowser.openBrowserAsync(inline.href);
          }}
        >
          {inline.text}
        </Text>
      );
  }
}

function Sources({ sources }: { sources: readonly RaceContentSource[] }) {
  return (
    <Text className="text-muted text-xs leading-5">
      Sources:{' '}
      {sources.map((source, index) => (
        <Text key={source.href}>
          {index > 0 ? ', ' : null}
          <Text
            accessibilityRole="link"
            className="underline"
            onPress={() => {
              void WebBrowser.openBrowserAsync(source.href);
            }}
          >
            {source.label}
          </Text>
        </Text>
      ))}
      .
    </Text>
  );
}
