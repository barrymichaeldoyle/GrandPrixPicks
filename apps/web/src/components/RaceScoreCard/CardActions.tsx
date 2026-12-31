import { Link } from '@tanstack/react-router';
import { Ban, Lock } from 'lucide-react';

import { useUserDateFormat } from '@/lib/useUserDateFormat';
import { SignInActionButton } from '@/integrations/clerk/SignInActionButton';
import type { CardDisplayState } from './state';
import type { WeekendCardData } from './types';

interface CardActionsProps {
  data: WeekendCardData;
  cardState: CardDisplayState;
  variant: 'full' | 'compact';
}

export function CardActions({ data, cardState, variant }: CardActionsProps) {
  const { formatDate, formatTime } = useUserDateFormat();

  if (cardState === 'cancelled') {
    return (
      <>
        <div className="mb-2 flex items-center gap-2">
          <Ban className="h-5 w-5 text-error" />
          <h2 className="text-2xl font-black text-text">Race called off</h2>
        </div>
        <p className="text-sm text-text-muted">
          No picks or points for this round.
        </p>
      </>
    );
  }

  if (cardState === 'not_yet_open') {
    return (
      <>
        <div className="mb-2 flex items-center gap-2">
          <Lock className="h-5 w-5 text-text-muted" />
          <h2 className="text-2xl font-black text-text">Not yet open</h2>
        </div>
        {/* No fallback line when the date is unknown: "Check back soon" is
            filler, and this is the only copy a visitor who cannot play yet
            gets. The date is loader-seeded on the race page so it is present
            in the server HTML too. */}
        <div className="text-sm text-text-muted">
          <p>Picks open after the previous race.</p>
          {data.predictionOpenAt != null && (
            <p className="mt-2">
              Picks open{' '}
              <strong className="text-text" suppressHydrationWarning>
                {formatDate(data.predictionOpenAt)} at{' '}
                {formatTime(data.predictionOpenAt)}
              </strong>
            </p>
          )}
        </div>
      </>
    );
  }

  if (cardState === 'open_no_picks_unauth' && variant === 'full') {
    return (
      <div className="px-4 py-8 text-center">
        <p className="mb-4 text-2xl font-black text-text">
          Sign in to make your picks
        </p>
        <SignInActionButton size="lg">Sign in</SignInActionButton>
      </div>
    );
  }

  if (cardState === 'open_no_picks_auth' && variant === 'compact') {
    return (
      <div className="border-t border-border/60 px-4 py-3 text-center">
        <Link
          to="/races/$raceSlug"
          params={{ raceSlug: data.raceSlug }}
          className="text-sm font-medium text-accent hover:text-accent/80"
        >
          Make your prediction
        </Link>
      </div>
    );
  }

  if (cardState === 'hidden_upcoming') {
    return (
      <div className="flex items-center justify-center gap-1.5 border-t border-border/60 px-4 py-3">
        <Lock className="h-3.5 w-3.5 text-text-muted/50" />
        <span className="text-sm text-text-muted">
          Picks submitted. Revealed when the session locks.
        </span>
      </div>
    );
  }

  return null;
}
