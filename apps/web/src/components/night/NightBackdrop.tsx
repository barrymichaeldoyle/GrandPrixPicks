export type NightBackdropVariant = 'full' | 'quiet';

/**
 * The floodlit night behind the page. `full` for scenes with little on them,
 * `quiet` behind dense pages. All CSS, so the server and client agree.
 */
export function NightBackdrop({
  variant = 'quiet',
}: {
  variant?: NightBackdropVariant;
}) {
  return (
    <div className="night-backdrop" data-variant={variant} aria-hidden="true">
      <div className="night-backdrop-glow" />
      <div className="night-backdrop-crowd" />
      {(['left', 'right'] as const).map((side) => (
        <div key={side} className="night-backdrop-side" data-side={side}>
          <div className="night-backdrop-beam" />
          <div className="night-backdrop-pole" />
          <div className="night-backdrop-lamp" />
        </div>
      ))}
    </div>
  );
}
