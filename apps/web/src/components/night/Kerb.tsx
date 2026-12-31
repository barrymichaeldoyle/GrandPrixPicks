/** Where the game stops and the reading starts. */
export function Kerb({ className = '' }: { className?: string }) {
  return <div className={`night-kerb ${className}`} aria-hidden="true" />;
}
