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
      <div className="flex gap-1 rounded-lg border border-slate-700 bg-slate-900/50 p-1">
        {sessions.map((session) => (
          <button
            key={session}
            onClick={() => onSelect(session)}
            className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              selectedSession === session
                ? 'bg-yellow-500 text-black'
                : 'text-slate-400 hover:bg-slate-700 hover:text-white'
            }`}
          >
            {SESSION_LABELS[session]}
          </button>
        ))}
      </div>
    </div>
  );
}
