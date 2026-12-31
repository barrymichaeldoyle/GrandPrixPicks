type UpdateMode = 'correction' | 'amendment';

export function UpdateModeSelector({
  updateMode,
  onUpdateModeChange,
  amendmentNote,
  onAmendmentNoteChange,
  amendmentSourceUrl,
  onAmendmentSourceUrlChange,
  amendmentSourceUrlInvalid,
  amendedAt,
  previousAmendmentNote,
  pauseRecheck,
  onPauseRecheckChange,
}: {
  updateMode: UpdateMode;
  onUpdateModeChange: (mode: UpdateMode) => void;
  amendmentNote: string;
  onAmendmentNoteChange: (note: string) => void;
  amendmentSourceUrl: string;
  onAmendmentSourceUrlChange: (url: string) => void;
  amendmentSourceUrlInvalid: boolean;
  amendedAt?: number | null;
  previousAmendmentNote?: string | null;
  pauseRecheck: boolean;
  onPauseRecheckChange: (pause: boolean) => void;
}) {
  return (
    <div className="mb-6 rounded-lg border border-border bg-surface-sunken p-4">
      <p className="mb-3 text-sm font-semibold text-text">
        How should this update go out?
      </p>
      <div className="space-y-2">
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors has-checked:border-yellow-500/60 has-checked:bg-yellow-500/5">
          <input
            type="radio"
            name="update-mode"
            checked={updateMode === 'correction'}
            onChange={() => onUpdateModeChange('correction')}
            className="mt-0.5 accent-yellow-500"
          />
          <span>
            <span className="block text-sm font-medium text-text">
              Silent correction
            </span>
            <span className="block text-sm text-text-muted">
              I entered the results wrong. Recalculate scores quietly. Players
              won't be notified.
            </span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors has-checked:border-yellow-500/60 has-checked:bg-yellow-500/5">
          <input
            type="radio"
            name="update-mode"
            checked={updateMode === 'amendment'}
            onChange={() => onUpdateModeChange('amendment')}
            className="mt-0.5 accent-yellow-500"
          />
          <span>
            <span className="block text-sm font-medium text-text">
              Official amendment
            </span>
            <span className="block text-sm text-text-muted">
              The real-world result changed (penalty, stewards&apos; decision).
              Players who predicted this session are rescored and notified, and
              your note is shown on the race page.
            </span>
          </span>
        </label>
      </div>
      {updateMode === 'amendment' && (
        <div className="mt-3">
          <textarea
            value={amendmentNote}
            onChange={(e) => onAmendmentNoteChange(e.target.value)}
            rows={2}
            maxLength={280}
            placeholder={`e.g. "Stewards' decision: Gasly retains P3 after post-race review"`}
            className="w-full rounded-lg border border-border bg-surface-sunken px-3 py-2 text-sm text-text placeholder:text-text-muted focus:border-yellow-500 focus:outline-none"
          />
          <p className="mt-1 text-xs text-text-muted">
            Shown to players word-for-word. Say what changed and why.
          </p>
          <label className="mt-3 block">
            <span className="block text-sm font-medium text-text">
              FIA decision link (optional)
            </span>
            <input
              type="url"
              value={amendmentSourceUrl}
              onChange={(e) => onAmendmentSourceUrlChange(e.target.value)}
              placeholder="https://www.fia.com/system/files/decision-document/..."
              aria-invalid={amendmentSourceUrlInvalid}
              className="mt-1 w-full rounded-lg border border-border bg-surface-sunken px-3 py-2 text-sm text-text placeholder:text-text-muted focus:border-yellow-500 focus:outline-none aria-invalid:border-red-500"
            />
            <span
              className={`mt-1 block text-xs ${amendmentSourceUrlInvalid ? 'text-red-400' : 'text-text-muted'}`}
            >
              {amendmentSourceUrlInvalid
                ? 'Must be an https link on fia.com.'
                : 'Linked beside your note on the race page.'}
            </span>
          </label>
        </div>
      )}
      <label className="mt-3 flex cursor-pointer items-start gap-3 border-t border-border pt-3">
        <input
          type="checkbox"
          checked={pauseRecheck}
          onChange={(e) => onPauseRecheckChange(e.target.checked)}
          className="mt-0.5 accent-yellow-500"
        />
        <span>
          <span className="block text-sm font-medium text-text">
            Stop auto-reconciling this session
          </span>
          <span className="block text-sm text-text-muted">
            Normally we re-check this session against the official results feed
            for three days and amend it if the classification changed. Tick this
            only when the feed is wrong and your order should stand.
          </span>
        </span>
      </label>
      {amendedAt != null && previousAmendmentNote && (
        <p className="mt-3 text-xs text-text-muted">
          Previously amended {new Date(amendedAt).toLocaleString()}: &ldquo;
          {previousAmendmentNote}&rdquo;
        </p>
      )}
    </div>
  );
}
