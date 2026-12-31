import { Link } from '@tanstack/react-router';
import { CalendarDays, Home } from 'lucide-react';
import { useEffect } from 'react';

import { primaryButtonStyles } from '@/components/Button/Button';
import { PlayerCar } from '@/components/night/PlayerCar';

/**
 * The 404.
 *
 * Its own module rather than a function inside `__root`: five routes render it
 * for their own "no such record" cases, and it now reads Convex, which is
 * worth a test of its own. `__root` re-exports it so those imports are
 * unchanged.
 */
export function NotFoundPage() {
  useEffect(() => {
    document.title = 'Page Not Found | Grand Prix Picks';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => {
      meta.remove();
    };
  }, []);

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg text-center">
        <PlayerCar
          player={{ userId: '404', carColor: 'yellow', helmetColor: 'cream' }}
          mood="sad"
          className="mx-auto mb-6 max-w-56"
        />

        <h1 className="night-title mb-4">Page not found</h1>

        {/* No apology and no "wrong turn": the voice guide rules out friendly
            filler in errors, and the only useful facts are that the URL is
            dead and where to go instead. Shorter also breaks cleanly at this
            width. */}
        <p className="mb-8 text-lg text-text">
          This page doesn't exist, or it has moved.
        </p>

        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Link to="/" className={primaryButtonStyles('lg')}>
            <Home className="h-6 w-6" aria-hidden="true" />
            Go home
          </Link>
        </div>

        {/*
         * Most 404s here are a stale shared race URL, so the two links that
         * actually rescue that visit are this weekend's reading and the
         * calendar. Deliberately NOT a redirect: bouncing a dead URL to the
         * homepage is a soft 404 to Google and hides the typo from the reader.
         *
         * Secondary, under the primary action, and only ever two — an error
         * state is not a place to put a site map.
         */}
        <div className="mt-6 flex flex-col items-center gap-2 text-sm sm:flex-row sm:justify-center sm:gap-6">
          <Link to="/races" className="night-btn night-btn-dark night-btn-md">
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
            Race calendar
          </Link>
        </div>
      </div>
    </div>
  );
}
