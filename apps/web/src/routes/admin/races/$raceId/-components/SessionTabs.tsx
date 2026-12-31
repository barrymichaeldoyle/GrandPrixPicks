import type { SessionType } from '@/lib/sessions';
import { SESSION_LABELS } from '@/lib/sessions';

export function SessionTabs({
  sessions,
  selectedSession,
  onSelect,
}: {
  sessions: readonly SessionType[];
  selectedSession: SessionType;
  onSelect: (session: SessionType) => void;
}) {
  return (
    <div className="mb-6">
      <div className="flex gap-1 rounded-lg border border-border bg-surface-sunken p-1">
        {sessions.map((session) => (
          <button
            key={session}
            onClick={() => onSelect(session)}
            className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              selectedSession === session
                ? 'bg-yellow-500 text-black'
                : 'text-text-muted hover:bg-surface-elevated hover:text-text'
            }`}
          >
            {SESSION_LABELS[session]}
          </button>
        ))}
      </div>
    </div>
  );
}
