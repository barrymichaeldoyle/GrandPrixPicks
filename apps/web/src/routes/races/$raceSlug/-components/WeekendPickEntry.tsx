import type { Doc } from '@convex-generated/dataModel';
import type { ReactNode } from 'react';

import { Button } from '@/components/Button/Button';
import { formatLockCountdown } from '@grandprixpicks/shared/picks';
import { getNextSessionLock } from '@/lib/raceSessions';
import { SESSION_LABELS } from '@/lib/sessions';
import { useNow } from '@/lib/testing/now';

/** The header's button while picks are open, and how long is left. */
export function WeekendPickEntry({
  race,
  onStartPicks,
  signInLink,
}: {
  race: Doc<'races'>;
  onStartPicks: () => void;
  /** Signed out only: the way in for somebody who already plays. */
  signInLink?: ReactNode;
}) {
  const now = useNow();
  const nextLock = getNextSessionLock(race, now);
  if (!nextLock) {
    return null;
  }

  return (
    <div className="flex flex-col items-stretch gap-2 md:items-start">
      <p className="text-lg font-bold" suppressHydrationWarning>
        {SESSION_LABELS[nextLock.session]} locks in{' '}
        {formatLockCountdown(nextLock.lockAt - now)}
      </p>
      <Button
        size="lg"
        onClick={onStartPicks}
        className="md:min-w-72"
        data-testid={signInLink ? undefined : 'top5-start-button'}
      >
        {signInLink ? 'Make your picks' : 'Pick your 5'}
      </Button>
      {signInLink}
    </div>
  );
}
