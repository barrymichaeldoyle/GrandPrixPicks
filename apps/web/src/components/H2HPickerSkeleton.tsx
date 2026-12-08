/*
 * Full class strings, not fragments, so Tailwind's scanner sees each one. This
 * is a Suspense and hydration fallback: the markup has to stay byte-identical
 * per call site, so each variant is spelled out rather than composed.
 */
const VARIANTS = {
  /** Dashboard focus overlay: a narrow sheet. */
  overlay: {
    grid: 'grid grid-cols-1 gap-2 pb-2 sm:grid-cols-2',
    tile: 'h-[88px] rounded-lg border border-border bg-surface-muted/40',
    count: 6,
  },
  /** Landing card: the full eleven duels, laid out as the form lays them. */
  page: {
    grid: 'grid grid-cols-1 gap-2 pb-2 lg:grid-cols-2 xl:grid-cols-3',
    tile: 'h-[88px] rounded-lg border border-border bg-surface',
    count: 11,
  },
} as const;

/** Placeholder tiles while the team-mate matchups or the form's chunk load. */
export function H2HPickerSkeleton({
  variant,
}: {
  variant: keyof typeof VARIANTS;
}) {
  const { grid, tile, count } = VARIANTS[variant];
  return (
    <div
      className={grid}
      role="status"
      aria-busy="true"
      aria-label="Loading team-mate matchups"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className={tile} />
      ))}
    </div>
  );
}
