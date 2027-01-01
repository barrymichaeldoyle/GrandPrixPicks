/**
 * Stands in for a picks editor whose session locked while it was open.
 *
 * Shown by `PredictionForm` and `H2HPredictionForm` in place of the editor
 * itself: the picks on screen may never have reached the server, and leaving
 * them up under a dead save button reads as "these are locked in". The saved
 * picks are on the page underneath. Mobile's `Top5Editor` says the same.
 */
export function SessionLockedNotice({ lostChanges }: { lostChanges: boolean }) {
  return (
    <p
      role="status"
      className="py-10 text-center text-base font-bold text-balance text-warning"
      data-testid="session-locked-notice"
    >
      {lostChanges
        ? 'The session locked before you saved, so your changes won’t count.'
        : 'This session is locked. You can’t change your picks.'}
    </p>
  );
}
