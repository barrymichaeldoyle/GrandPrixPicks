import { api } from '@convex-generated/api';
import { useMutation } from 'convex/react';
import { Check, X } from 'lucide-react';
import type { SubmitEvent } from 'react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '@/components/Button/Button';
import { useModalDialog } from '@/hooks/useModalDialog';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { toUserFacingMessage } from '@/lib/userFacingError';

export type FeedbackCategory = 'feedback' | 'bug' | 'question';

const CATEGORIES: { id: FeedbackCategory; label: string }[] = [
  { id: 'feedback', label: 'Feedback' },
  { id: 'bug', label: 'Bug' },
  { id: 'question', label: 'Question' },
];

const PLACEHOLDERS: Record<FeedbackCategory, string> = {
  feedback: 'What would make the game better?',
  bug: 'What went wrong, and what were you doing at the time?',
  question: 'What do you want to know?',
};

const MAX_MESSAGE_LENGTH = 5000;

/**
 * Feedback where the player already is, rather than a page they have to go to.
 *
 * `/support` still exists and still handles the long conversation, but it asks
 * for a subject, a category and a message on a route nobody visits mid-game.
 * The thought people actually have ("this column should be sortable") is one
 * sentence long and evaporates in the time it takes to navigate, so this is one
 * box and a send button. The subject the inbox needs is derived from the first
 * line server-side (see `support.submitRequest`), which is the field this
 * deliberately does not ask for.
 *
 * Signed-in only: it writes as the viewer, so there is no sign-in dance here.
 * A signed-out visitor gets `/support`, which handles that case properly.
 */
export function FeedbackModal({
  open,
  onClose,
  source,
}: {
  open: boolean;
  onClose: () => void;
  /** Where the modal was opened from, for analytics only. */
  source: string;
}) {
  const submitRequest = useMutation(api.support.submitRequest);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useModalDialog<HTMLDivElement>({
    open,
    onClose,
    initialFocusRef: messageRef,
  });

  const [category, setCategory] = useState<FeedbackCategory>('feedback');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  if (!open) {
    return null;
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || isSubmitting) {
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      await submitRequest({ message: trimmed, category });
      captureAnalyticsEvent('feedback_widget_submitted', {
        category,
        source,
        length: trimmed.length,
      });
      setSent(true);
      setMessage('');
    } catch (err) {
      captureAnalyticsEvent('feedback_widget_submit_failed', {
        category,
        source,
      });
      setError(
        err instanceof Error
          ? toUserFacingMessage(err, 'Your feedback wasn’t sent. Try again.')
          : 'Your feedback wasn’t sent. Try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-modal-heading"
        tabIndex={-1}
        className="night-panel w-full max-w-md outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 pt-3 sm:px-5 sm:pt-4">
          <h2
            id="feedback-modal-heading"
            className="text-2xl font-black tracking-tight text-text"
          >
            {sent ? 'Thanks' : 'Send feedback'}
          </h2>
          <button
            type="button"
            aria-label="Close feedback"
            onClick={onClose}
            className="-mr-2 inline-flex size-11 items-center justify-center rounded-md text-text-muted hover:text-text"
          >
            <X className="size-6" strokeWidth={3} aria-hidden />
          </button>
        </div>

        {sent ? (
          <div className="px-4 py-6 text-center">
            <Check
              className="mx-auto mb-3 size-12 text-success"
              strokeWidth={4}
              aria-hidden
            />
            <p className="text-text">
              Every message gets read, and the good ones get built.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSent(false);
                  setError(null);
                }}
              >
                Send another
              </Button>
              <Button size="sm" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 px-4 pt-2 pb-4 sm:px-5 sm:pb-5"
          >
            <div
              className="night-tog flex"
              role="group"
              aria-label="Feedback type"
            >
              {CATEGORIES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={category === option.id}
                  onClick={() => setCategory(option.id)}
                  data-active={category === option.id}
                  className="night-tog-option flex-1 px-2!"
                >
                  {option.label}
                </button>
              ))}
            </div>

            <label htmlFor="feedback-message" className="sr-only">
              Your message
            </label>
            <textarea
              id="feedback-message"
              ref={messageRef}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={MAX_MESSAGE_LENGTH}
              rows={4}
              required
              placeholder={PLACEHOLDERS[category]}
              className="night-input w-full resize-y px-3 py-2 text-base"
            />

            {error ? (
              <p role="alert" className="text-sm text-error">
                {error}
              </p>
            ) : null}

            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-text-muted">
                Sent with your account, so we can reply.
              </p>
              <Button
                type="submit"
                size="md"
                loading={isSubmitting}
                disabled={!message.trim()}
              >
                {isSubmitting ? 'Sending' : 'Send'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}
