import { Text, View } from '../../tw';
import { FlagImage } from '../ui/FlagImage';
import { nightPanel } from '../night/classes';

/** Every block of the feed is this one panel, with its own space around it. */
export const feedPanel = `mx-3 my-1.5 ${nightPanel}`;

/** What a feed panel is about: one heading, and the race it belongs to. */
export function FeedPanelTitle({
  title,
  note,
  raceSlug,
}: {
  title: string;
  /** Quiet, at the far end: the race, or how long ago. */
  note?: string;
  raceSlug?: string;
}) {
  return (
    <View className="min-h-[48px] flex-row flex-wrap items-center gap-x-2 gap-y-0.5 px-3 py-2">
      <Text
        accessibilityRole="header"
        className="text-foreground grow text-[21px] leading-[25px] font-black"
      >
        {title}
      </Text>
      {raceSlug ? <FlagImage raceSlug={raceSlug} /> : null}
      {note ? (
        <Text className="text-muted text-[14px] font-bold">{note}</Text>
      ) : null}
    </View>
  );
}
