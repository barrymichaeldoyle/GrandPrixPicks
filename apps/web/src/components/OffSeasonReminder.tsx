import { api } from '@convex-generated/api';
import { useMutation } from 'convex/react';
import { ConvexError } from 'convex/values';
import type { SubmitEvent } from 'react';
import { useId, useState } from 'react';

import { Button } from '@/components/Button/Button';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { SEASON_REMINDER_ANCHOR } from '@/lib/seasonReminderAnchor';

const FAILED = 'Your email wasn’t saved. Try again.';

/**
 * "Email me when picks open", in `OffSeasonHero` and, before season picks
 * open, in the `PicksCallToAction` panel that closes the public pages.
 *
 * Between seasons there is no picker, so this is the only thing a visitor who
 * would have played can do. No account: the address is all it needs, and
 * `seasonReminders.join` is rate-limited for that reason. It gets one email,
 * sent by hand when the first race is open (`docs/season-rollover.md`).
 */
export function OffSeasonReminder({
  season,
  className = 'mt-7 max-w-md',
  placement = 'home',
  marksPageCta = true,
}: {
  season: number;
  /** Placement: margin and width. */
  className?: string;
  /**
   * Which page the form sits on, sent with `season_reminder_joined` so the
   * landing page and each public page can be compared.
   */
  placement?: string;
  /**
   * Whether the form counts as the page's lead action, which hides the
   * header's own button (see `.gpp-public-header-cta` in styles.css). True on
   * the landing page, where the header points here. False at the foot of a
   * public page, where the header button is the reader's way in at the top.
   */
  marksPageCta?: boolean;
}) {
  const join = useMutation(api.seasonReminders.join);
  const inputId = useId();
  const errorId = useId();
  /** The address that joined, for the confirmation line. */
  const [joinedEmail, setJoinedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Read from the form on submit, not held in state: an address the browser
  // autofills, or one typed before the page hydrates, fires no change event.
  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(
      new FormData(event.currentTarget).get('email') ?? '',
    ).trim();
    if (!email || isSubmitting) {
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await join({ email });
      captureAnalyticsEvent('season_reminder_joined', { season, placement });
      setJoinedEmail(email);
    } catch (err) {
      // An expected refusal carries its own sentence; anything else is ours.
      setError(
        err instanceof ConvexError && typeof err.data === 'string'
          ? err.data
          : FAILED,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (joinedEmail !== null) {
    return (
      <p
        id={SEASON_REMINDER_ANCHOR}
        className={`${className} text-text`}
        aria-live="polite"
        data-testid="season-reminder-joined"
        data-page-cta={marksPageCta ? 'true' : undefined}
      >
        We’ll email <span className="break-all">{joinedEmail}</span> when{' '}
        {season} picks open.
      </p>
    );
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      id={SEASON_REMINDER_ANCHOR}
      className={className}
      data-testid="season-reminder-form"
      // The hero leads with this, so the header's own button, which points
      // here between seasons, hides while it is on the page.
      data-page-cta={marksPageCta ? 'true' : undefined}
    >
      <label htmlFor={inputId} className="block text-sm text-text-muted">
        Get one email when {season} picks open
      </label>
      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
        <input
          id={inputId}
          type="email"
          name="email"
          onChange={() => setError(null)}
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={254}
          placeholder="you@example.com"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="min-h-11 w-full min-w-0 rounded-sm border border-border bg-page px-3 text-base text-text placeholder:text-text-muted focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
        />
        <Button
          type="submit"
          size="md"
          className="shrink-0"
          loading={isSubmitting}
        >
          Email me
        </Button>
      </div>
      {error ? (
        <p id={errorId} className="mt-2 text-sm text-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
