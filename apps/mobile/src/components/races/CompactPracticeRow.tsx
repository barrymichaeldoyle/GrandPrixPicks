import { practiceGapOrLap } from '@grandprixpicks/shared/practice';

import { Text, View } from '../../tw';
import { DriverBadge } from '../ui/DriverBadge';

type PracticeEntry = {
  position: number;
  code: string;
  displayName: string;
  driverNumber?: number;
  team?: string | null;
  bestLapSeconds?: number;
  gapToLeaderSeconds?: number;
};

/**
 * One line of a classification, matching web's `CompactPracticeRow`: position,
 * code plate, name, and the one figure pushed to the right edge so a column of
 * gaps can be compared down the page. The figures are tabular for that reason.
 */
export function CompactPracticeRow({
  entry,
  figure,
}: {
  entry: PracticeEntry;
  /** Replaces the lap-or-gap figure: a race row carries its race gap. */
  figure?: string;
}) {
  return (
    <View className="flex-row items-center gap-2.5 py-1">
      <Text
        className="text-foreground w-7 text-right text-[17px] font-black"
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}
      >
        {entry.position}
      </Text>
      <DriverBadge
        code={entry.code}
        displayName={entry.displayName}
        number={entry.driverNumber}
        team={entry.team}
      />
      <Text className="text-muted min-w-0 flex-1 text-[15px]" numberOfLines={1}>
        {entry.displayName}
      </Text>
      <Text
        className="text-foreground text-[15px] font-bold"
        numberOfLines={1}
        style={{ fontVariant: ['tabular-nums'] }}
      >
        {figure ?? practiceGapOrLap(entry)}
      </Text>
    </View>
  );
}
