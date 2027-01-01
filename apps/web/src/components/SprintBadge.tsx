import { Zap } from 'lucide-react';

/**
 * `boltOnlyInRail` hides the word from sight between `md` and `xl`, where the
 * side rail is too narrow for a race name beside it.
 */
export function SprintBadge({
  boltOnlyInRail = false,
}: {
  boltOnlyInRail?: boolean;
}) {
  return (
    <span className="night-chip w-fit shrink-0 border-2 bg-sprint-text px-1.5 py-0.5 text-xs text-ink">
      <Zap aria-hidden size={12} fill="currentColor" />
      <span className={boltOnlyInRail ? 'md:max-xl:sr-only' : undefined}>
        Sprint
      </span>
    </span>
  );
}
