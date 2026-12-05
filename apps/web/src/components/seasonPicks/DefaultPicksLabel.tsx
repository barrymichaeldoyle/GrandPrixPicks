/**
 * Marks picks a session's lock wrote from the player's default picks
 * (`docs/season-picks.md`, "Applied at the lock"). One label, the same
 * everywhere a player's own picks are shown, so a pick they did not make is
 * never presented as one they did.
 *
 * Renders whenever such a pick exists. It needs no announcement flag: no
 * default is applied before 2027, so nothing shows it until then.
 */
export function DefaultPicksLabel({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-sm border border-border px-1.5 text-xs leading-5 font-medium text-text-muted ${className}`}
      data-testid="default-picks-label"
    >
      Default picks
    </span>
  );
}
