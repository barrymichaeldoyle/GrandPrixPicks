import { X } from 'lucide-react';

import { captureAnalyticsEvent } from '@/lib/analytics';
import { siteConfig } from '@/lib/site';

import { Button } from './Button/Button';
import { XLogoIcon } from './ShareOnXButton';

const STORAGE_KEY = 'gpp:xFollowPromptDone';

/** True once the user has followed or dismissed the prompt on this device. */
export function hasCompletedFollowPrompt() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return true;
  }
}

function markFollowPromptCompleted() {
  try {
    localStorage.setItem(STORAGE_KEY, new Date().toISOString());
  } catch {
    // Storage unavailable — the prompt may show again, which is harmless.
  }
}

/**
 * One-time nudge to follow the brand X account, shown right after the user
 * saves their first prediction (the moment they're most invested).
 */
export function FollowXPrompt({ onDismiss }: { onDismiss: () => void }) {
  function complete(action: 'followed' | 'dismissed') {
    markFollowPromptCompleted();
    captureAnalyticsEvent('x_follow_prompt_completed', { action });
    onDismiss();
  }

  return (
    <div
      data-testid="follow-x-prompt"
      className="night-row flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3"
    >
      <p className="font-bold text-text">
        Race-week reminders and results on X
      </p>
      <div className="flex items-center gap-2">
        <Button asChild variant="light" size="sm">
          <a
            href={siteConfig.social.x.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => complete('followed')}
          >
            <XLogoIcon className="mr-1.5 size-3.5" />
            <span>Follow {siteConfig.social.x.handle}</span>
          </a>
        </Button>
        <button
          type="button"
          onClick={() => complete('dismissed')}
          aria-label="Dismiss"
          className="-mr-2 inline-flex size-11 items-center justify-center rounded-md text-text-muted hover:text-text"
        >
          <X className="size-5" strokeWidth={3} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
