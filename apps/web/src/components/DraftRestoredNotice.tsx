import { RotateCcw } from 'lucide-react';
import { createPortal } from 'react-dom';

import { Button } from './Button/Button';

export function DraftRestoredNotice({
  target,
  onDiscard,
}: {
  target?: HTMLElement | null;
  onDiscard: () => void;
}) {
  if (target) {
    return createPortal(
      <div
        className="flex h-0 items-center justify-end gap-2 text-xs text-text-muted"
        data-testid="draft-restored-notice"
      >
        <span>We kept your last picks</span>
        <Button
          variant="text"
          size="inline"
          leftIcon={RotateCcw}
          aria-label="Start over with empty picks"
          onClick={onDiscard}
        >
          Start over
        </Button>
      </div>,
      target,
    );
  }

  return (
    <div
      className="mb-2 flex flex-wrap items-center justify-center gap-x-2 text-sm text-text-muted"
      data-testid="draft-restored-notice"
    >
      <span>We kept your last picks</span>
      <Button
        variant="text"
        size="sm"
        leftIcon={RotateCcw}
        aria-label="Start over with empty picks"
        onClick={onDiscard}
      >
        Start over
      </Button>
    </div>
  );
}
