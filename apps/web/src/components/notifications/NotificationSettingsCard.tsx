import { Link } from '@tanstack/react-router';
import { SlidersHorizontal } from 'lucide-react';

/**
 * Rail link to the delivery preferences. The page itself only reads the in-app
 * bell feed, so anything about push or email belongs in settings.
 */
export function NotificationSettingsCard() {
  return (
    <Link
      to="/settings"
      hash="notifications"
      className="night-row flex items-center gap-2.5 px-4 py-3 font-bold"
    >
      <SlidersHorizontal
        className="size-5 shrink-0"
        strokeWidth={2.5}
        aria-hidden
      />
      Notification settings
    </Link>
  );
}
