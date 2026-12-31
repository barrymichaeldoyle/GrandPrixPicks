import type { ReactNode } from 'react';

import { Pressable, Text, View } from '../../tw';
import { colors } from '../../theme/tokens';
import { nightRow, nightRowNext } from '../night/classes';
import { CodePlate } from '../night/CodePlate';
import { Ionicons } from '../ui/Ionicons';

export type SessionRowDriver = {
  code: string;
  displayName: string;
  team?: string | null;
};

/**
 * One session of a race weekend. Finished, it shows the top three and opens
 * the full classification; before that it shows when it starts. The next one
 * to lock is yellow.
 */
export function SessionRow({
  label,
  day,
  time,
  top3,
  next = false,
  note,
  onPress,
}: {
  label: string;
  day?: string;
  time?: string;
  top3?: readonly SessionRowDriver[];
  next?: boolean;
  /** Beside the time: a countdown, or that it has locked. */
  note?: ReactNode;
  onPress?: () => void;
}) {
  const ink = next ? 'text-ink' : 'text-foreground';
  const quiet = next ? 'text-ink' : 'text-muted';
  const words = (
    <View className="min-w-[112px] flex-1">
      <Text className={`text-[17px] leading-[20px] font-black ${ink}`}>
        {label}
      </Text>
      {day ? (
        <Text className={`text-[14px] leading-[18px] font-bold ${quiet}`}>
          {day}
        </Text>
      ) : null}
    </View>
  );

  if (top3 && top3.length > 0 && onPress) {
    return (
      <Pressable
        accessibilityHint="Shows the full result"
        accessibilityLabel={`${label}: ${top3
          .map((driver, index) => `${index + 1}, ${driver.displayName}`)
          .join('; ')}`}
        accessibilityRole="button"
        className={`${nightRow} flex-wrap active:bg-row-hover`}
        onPress={onPress}
      >
        {words}
        {/* One piece, so a narrow row drops all of it to a second line. */}
        <View className="ml-auto flex-row items-center gap-1">
          {top3.map((driver) => (
            <CodePlate
              code={driver.code}
              key={driver.code}
              size="sm"
              style={{ minHeight: 33, minWidth: 51 }}
              team={driver.team}
            />
          ))}
          <Ionicons color={colors.text} name="chevron-forward" size={18} />
        </View>
      </Pressable>
    );
  }

  return (
    <View className={`flex-wrap ${next ? nightRowNext : nightRow}`}>
      {words}
      {note}
      {time ? (
        <Text
          className={`text-[21px] font-black ${ink}`}
          maxFontSizeMultiplier={1.2}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {time}
        </Text>
      ) : null}
    </View>
  );
}
