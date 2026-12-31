import type { LockStatusViewModel } from '@grandprixpicks/shared/picks';

import { Text, View } from '../../tw';

type LockBadgeProps = {
  lockStatus: LockStatusViewModel;
};

export function LockBadge({ lockStatus }: LockBadgeProps) {
  const isWarning = lockStatus.badgeTone === 'warning';
  const isLocked = lockStatus.isLocked;

  return (
    <View
      className={`self-start rounded-full border-[3px] border-ink px-2.5 py-[3px] ${
        isLocked ? 'bg-panel-deep' : isWarning ? 'bg-warning' : 'bg-success'
      }`}
    >
      <Text
        className={`text-[14px] font-black ${
          isLocked ? 'text-muted' : 'text-ink'
        }`}
        maxFontSizeMultiplier={1.6}
      >
        {lockStatus.label}
      </Text>
    </View>
  );
}
