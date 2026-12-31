import { Text, View } from '../../tw';

export function RankMarker({
  rank,
  isViewer,
}: {
  rank: number | null;
  isViewer?: boolean;
}) {
  return (
    <View className="min-h-8 min-w-9 items-center justify-center">
      <Text
        className={`font-black ${
          rank === null
            ? 'text-muted'
            : isViewer
              ? 'text-accent'
              : 'text-foreground'
        }`}
        maxFontSizeMultiplier={1.15}
        style={{ fontSize: rank !== null && rank > 99 ? 16 : 21 }}
      >
        {rank ?? '–'}
      </Text>
    </View>
  );
}
