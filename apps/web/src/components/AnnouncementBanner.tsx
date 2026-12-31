import { sanitizeInternalPath } from '@grandprixpicks/shared/internalPath';
import { api } from '@convex-generated/api';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@/integrations/convex/query';
import { Megaphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useNow } from '@/lib/testing/now';

const DISMISSED_STORAGE_KEY = 'gpp-dismissed-announcement';

/** Site-wide manual announcements and scheduled unattended-results notices. */
export function AnnouncementBanner() {
  const manualAnnouncement = useQuery(api.announcements.getActive);
  const unattendedNotices = useQuery(
    api.openF1Results.getUnattendedDelayBanners,
  );
  // Coarse tick: appearing/disappearing within ~30s of the boundary is fine.
  const now = useNow(30_000);
  // Read after mount — localStorage isn't available during SSR.
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    // localStorage is an external client-only source and must be read post-SSR.
    // oxlint-disable-next-line react/set-state-in-effect
    setDismissedKey(localStorage.getItem(DISMISSED_STORAGE_KEY));
    setHydrated(true);
  }, []);

  const manualIsActive =
    manualAnnouncement != null &&
    (manualAnnouncement.startsAt == null ||
      now >= manualAnnouncement.startsAt) &&
    (manualAnnouncement.expiresAt == null ||
      now < manualAnnouncement.expiresAt);
  const unattendedNotice = unattendedNotices?.find(
    (notice) => now >= notice.startsAt && now < notice.expiresAt,
  );
  // A deliberate site-wide admin announcement takes priority if both overlap.
  const announcement = manualIsActive ? manualAnnouncement : unattendedNotice;

  if (!announcement || !hydrated) {
    return null;
  }

  const announcementKey = `${announcement._id}:${announcement.updatedAt}`;
  if (dismissedKey === announcementKey) {
    return null;
  }

  function handleDismiss() {
    localStorage.setItem(DISMISSED_STORAGE_KEY, announcementKey);
    setDismissedKey(announcementKey);
  }

  // The banner is site-wide, so an off-origin CTA here would read as a link the
  // domain vouches for. The mutation rejects one, and so does this.
  const cta =
    'linkPath' in announcement && announcement.linkPath
      ? {
          to: sanitizeInternalPath(announcement.linkPath),
          label: announcement.linkLabel ?? 'View announcement',
        }
      : undefined;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="announcement-banner"
      className="flex items-center justify-center gap-2.5 border-b-4 border-ink bg-text px-4 py-2 text-sm font-medium text-ink"
    >
      <Megaphone size={20} aria-hidden="true" className="shrink-0" />
      <p className="min-w-0 whitespace-pre-line">
        {announcement.message}
        {cta?.to ? (
          <>
            {' '}
            <Link
              to={cta.to}
              className="font-bold underline decoration-2 underline-offset-2"
            >
              {cta.label}
            </Link>
          </>
        ) : null}
      </p>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss announcement"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-ink/10 pointer-coarse:h-11 pointer-coarse:w-11"
      >
        <X size={20} strokeWidth={3} aria-hidden="true" />
      </button>
    </div>
  );
}
