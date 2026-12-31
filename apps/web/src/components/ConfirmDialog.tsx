import type { ReactNode } from 'react';
import { useRef } from 'react';
import { createPortal } from 'react-dom';

import { useModalDialog } from '@/hooks/useModalDialog';

import { Button } from './Button/Button';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
  error?: string | null;
  /**
   * Which button takes focus on open. `cancel` for a confirm that loses
   * something, so a reflexive Enter keeps it.
   */
  initialFocus?: 'confirm' | 'cancel';
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  loading = false,
  error = null,
  initialFocus = 'confirm',
}: ConfirmDialogProps) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // While it is working, the dialog stops answering Escape: closing mid-write
  // would leave the user unsure whether the thing they confirmed happened.
  // Only Escape, though. `suspended` also dropped the focus trap, and the
  // confirm button disables itself while loading, so focus fell to the body
  // and the next Tab reached the page behind a modal dialog.
  const dialogRef = useModalDialog<HTMLDivElement>({
    open,
    onClose: loading ? undefined : onClose,
    initialFocusRef: initialFocus === 'cancel' ? cancelRef : confirmRef,
  });

  if (!open) {
    return null;
  }

  // Above Clerk's popovers (z-[120] in the Clerk provider): a blocked
  // navigation from the account menu raised this dialog underneath the still
  // open menu.
  return createPortal(
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center bg-black/70"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        className="night-panel mx-4 w-full max-w-md p-5 sm:p-6"
      >
        <h2
          id="confirm-dialog-title"
          className="mb-2 flex items-center gap-2 text-2xl font-black text-text"
        >
          {title}
        </h2>
        <p
          id="confirm-dialog-description"
          className="mb-6 text-base text-text-muted"
        >
          {description}
        </p>
        {error && (
          <p className="mb-4 text-sm text-error" aria-live="assertive">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <Button
            ref={cancelRef}
            variant="secondary"
            onClick={onClose}
            disabled={loading}
            className="min-w-0 flex-1"
          >
            Cancel
          </Button>
          <Button
            ref={confirmRef}
            onClick={onConfirm}
            loading={loading}
            className="min-w-0 flex-1"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
