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
import { CircuitLapMap } from './CircuitLapMap';
import { ReadingTitle } from './ReadingTitle';

/**
 * The race screen's track section: the circuit piece and this weekend's
 * notes, from the same files the web page renders
 * (`packages/shared/src/raceContent`, `docs/race-weekend-page.md`).
 *
 * Renders nothing until the circuit has a reviewed piece.
 */
export function TrackStory({
  raceSlug,
  withMap = false,
}: {
  raceSlug: string;
  /** Once the podium has taken the map's place at the top of the page. */
  withMap?: boolean;
}) {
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
    <View className="gap-4">
      <View>
        <ReadingTitle>{circuit?.name ?? raceSlug}</ReadingTitle>
        {circuit ? (
          <Text className="text-muted text-[15px] font-bold">
            {circuit.locality === circuit.country
              ? circuit.country
              : `${circuit.locality}, ${circuit.country}`}
          </Text>
        ) : null}
      </View>
      {withMap ? <CircuitLapMap raceSlug={raceSlug} /> : null}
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
            className="text-foreground pt-1 text-[20px] leading-[24px] font-black"
          >
            {block.text}
          </Text>
        ) : (
          // oxlint-disable-next-line react/no-array-index-key
          <Text
            key={index}
            className="text-foreground text-[17px] leading-[26px]"
          >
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
          className="font-bold text-accent underline"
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
    <Text className="text-muted text-[14px] leading-[20px]">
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
