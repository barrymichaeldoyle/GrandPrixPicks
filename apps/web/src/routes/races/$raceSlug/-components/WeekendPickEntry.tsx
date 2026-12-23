import type { Doc } from '@convex-generated/dataModel';
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/Button/Button';
import { formatLockCountdown } from '@grandprixpicks/shared/picks';
import { getNextSessionLock } from '@/lib/raceSessions';
import { SESSION_LABELS } from '@/lib/sessions';
import { useNow } from '@/lib/testing/now';
import { useUserDateFormat } from '@/lib/useUserDateFormat';

export function WeekendPickEntry({
  race,
  onStartPicks,
  signInLink,
}: {
  race: Doc<'races'>;
  onStartPicks: () => void;
  signInLink?: ReactNode;
}) {
  const now = useNow();
  const nextLock = getNextSessionLock(race, now);
  const { settings, formatDate, formatTime, formatTimeZoneAbbreviation } =
    useUserDateFormat();
  const timezone =
    settings.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!nextLock) {
    return null;
  }

  return (
    <section className="flex flex-col gap-4 bg-[#eaf2ff] p-4 text-broadcast-base sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-5">
      <div className="min-w-0">
        <p
          className="gpp-mono text-xs font-semibold text-balance text-[#1738aa] uppercase"
          suppressHydrationWarning
        >
          {SESSION_LABELS[nextLock.session]} locks {formatDate(nextLock.lockAt)}{' '}
          ·{' '}
          <span className="whitespace-nowrap">
            {formatTime(nextLock.lockAt)}{' '}
            {formatTimeZoneAbbreviation(nextLock.lockAt, timezone)}
          </span>
        </p>
        <h2 className="mt-1 text-xl leading-tight font-extrabold uppercase italic sm:text-2xl">
          {signInLink ? `Predict the ${race.name} top 5` : 'Top 5 predictions'}
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span
            className="gpp-mono text-sm text-[#1738aa]"
            suppressHydrationWarning
          >
            {formatLockCountdown(nextLock.lockAt - now)} until lock
          </span>
          {!signInLink && (
            <p className="text-sm">
              Pick your top 5 drivers. Your picks apply to all open sessions
              until you edit them.
            </p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-stretch text-center">
        <Button
          size="md"
          rightIcon={ArrowRight}
          onClick={onStartPicks}
          data-testid={signInLink ? undefined : 'top5-start-button'}
        >
          {signInLink ? 'Make your picks' : 'Pick your Top 5'}
        </Button>
        {signInLink}
      </div>
    </section>
  );
}
