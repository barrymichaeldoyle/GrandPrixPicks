import type { LucideIcon } from 'lucide-react';
import { Lock } from 'lucide-react';

import { Button } from './Button/Button';
import { StepBadge } from './StepBadge';

interface StartPicksCtaProps {
  /** Step number in the weekend picks flow; shown next to the title. */
  step?: number;
  /** Omit when a section heading already names the picks type. */
  title?: string;
  description: string;
  icon: LucideIcon;
  actionLabel: string;
  onStart?: () => void;
  /**
   * When set, the step is locked: the note replaces the button, with a lock
   * beside it. A dimmed button read as broken (2.6:1 on the card, with the
   * reason in 12px under it); a lock says the step is waiting on the one
   * before, and the reason is the only line.
   */
  disabledNote?: string;
  'data-testid'?: string;
}

/** Big "start your picks" call to action shared by the Top 5 and H2H flows. */
export function StartPicksCta({
  step,
  title,
  description,
  icon: Icon,
  actionLabel,
  onStart,
  disabledNote,
  'data-testid': testId,
}: StartPicksCtaProps) {
  return (
    <div className="py-6 text-center">
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <Icon className="size-10 text-text-muted" aria-hidden />
        {(step != null || title) && (
          <div className="flex items-center gap-2">
            {step != null && <StepBadge step={step} done={false} />}
            {/* h2: these are top-level sections of the race page. */}
            {title ? (
              <h2 className="text-2xl font-black text-text">{title}</h2>
            ) : null}
          </div>
        )}
        <p className="text-base text-text-muted">{description}</p>
        {disabledNote ? (
          <p
            className="night-row flex w-full items-center justify-center gap-2 px-3 py-2 text-base font-semibold text-text-muted"
            data-testid={testId}
          >
            <Lock className="h-4 w-4 shrink-0" aria-hidden />
            {disabledNote}
          </p>
        ) : (
          <Button
            variant="primary"
            size="lg"
            onClick={onStart}
            data-testid={testId}
            className="w-full px-3!"
          >
            {actionLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
