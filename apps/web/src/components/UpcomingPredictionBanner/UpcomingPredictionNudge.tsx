import { X } from 'lucide-react';
import { useRef, useState } from 'react';

import { Flag as CountryFlag } from '@/components/Flag';
import { getCountryCodeForRace } from '@/lib/raceCountries';

const EXIT_ANIMATION_MS = 320;

interface UpcomingPredictionNudgeProps {
  raceName: string;
  raceSlug: string;
  ctaLabel?: string;
  onDismiss?: () => void;
  onMakePicks: () => void;
  /** The player is reaching for the CTA: a cue to start loading the picker. */
  onIntent?: () => void;
}

export function UpcomingPredictionNudge({
  raceName,
  raceSlug,
  ctaLabel = 'Make picks',
  onDismiss,
  onMakePicks,
  onIntent,
}: UpcomingPredictionNudgeProps) {
  const countryCode = getCountryCodeForRace({ slug: raceSlug });
  const [isExiting, setIsExiting] = useState(false);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleDismiss() {
    if (isExiting || !onDismiss) {
      return;
    }
    setIsExiting(true);
    exitTimerRef.current = setTimeout(() => {
      onDismiss();
    }, EXIT_ANIMATION_MS);
  }

  return (
    <div className={isExiting ? 'banner-drop-out' : 'banner-drop-in'}>
      <div className="banner-drop-inner night-you relative border-b border-ink">
        <button
          type="button"
          onClick={onMakePicks}
          onPointerEnter={onIntent}
          onFocus={onIntent}
          onTouchStart={onIntent}
          aria-haspopup="dialog"
          className="group relative mx-auto flex min-h-12 w-full max-w-(--page-max) items-center gap-2.5 px-4 py-1.5 pr-14 text-left"
        >
          {countryCode && (
            <CountryFlag code={countryCode} size="md" className="shrink-0" />
          )}
          <span className="min-w-0 flex-1 truncate text-lg leading-tight font-black text-text">
            {raceName}
          </span>
          <span className="shrink-0 text-base leading-none font-black text-text underline decoration-2 underline-offset-4">
            {ctaLabel}
          </span>
        </button>
        {onDismiss && (
          <button
            type="button"
            aria-label="Dismiss prediction banner"
            onClick={handleDismiss}
            disabled={isExiting}
            className="absolute top-1/2 right-1 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-text"
          >
            <X className="size-5" strokeWidth={3} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
