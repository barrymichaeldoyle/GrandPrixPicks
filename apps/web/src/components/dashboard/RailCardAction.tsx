import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * The single action at the foot of a rail card: a row flush to the card's
 * edges, so there is no button box inside the card. Exported as a class so a
 * `<Link>` can be the row itself.
 */
export const railCardActionClass =
  'flex w-full items-center justify-center gap-2 border-t border-ink px-4 py-3 text-base font-black text-accent transition-colors hover:bg-row-hover hover:text-accent-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring focus-visible:outline-none pointer-coarse:min-h-11';

export function RailCardAction({
  icon: Icon,
  children,
  onClick,
}: {
  icon?: LucideIcon;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" className={railCardActionClass} onClick={onClick}>
      {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden /> : null}
      {children}
    </button>
  );
}
