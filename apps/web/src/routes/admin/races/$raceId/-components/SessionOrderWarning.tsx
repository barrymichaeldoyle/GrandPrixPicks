import { CircleAlert } from 'lucide-react';

import type { SessionType } from '@/lib/sessions';
import { SESSION_LABELS } from '@/lib/sessions';

/** Results go in weekend order: shown while earlier sessions are missing. */
export function SessionOrderWarning({
  missingEarlierSessions,
  selectedSession,
}: {
  missingEarlierSessions: SessionType[];
  selectedSession: SessionType;
}) {
  return (
    <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
      <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
      <p className="text-sm text-amber-300">
        Results are published in weekend order. Publish{' '}
        {missingEarlierSessions
          .map((session) => SESSION_LABELS[session])
          .join(' and ')}{' '}
        results before {SESSION_LABELS[selectedSession]}.
      </p>
    </div>
  );
}
