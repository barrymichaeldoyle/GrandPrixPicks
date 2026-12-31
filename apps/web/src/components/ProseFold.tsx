import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';

/**
 * An editorial section that folds on a phone and reads in full elsewhere.
 *
 * The leaderboard and leagues pages close with a few paragraphs of prose
 * that earn their place on a wide screen and ran a phone past 5,000px after
 * the thing the player came for. The heading becomes the control below
 * `sm`; above it the heading is a plain `h2` and the copy is open. The copy
 * is in the HTML in both states, so what a crawler reads does not change.
 */
export function ProseFold({
  id,
  title,
  className = '',
  children,
}: {
  /** Ties the control to the folded copy for assistive tech. */
  id: string;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="night-row flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-lg leading-tight font-black sm:hidden"
      >
        {title}
        <ChevronDown
          className={`size-5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      <h2 className="gpp-display-h2 hidden sm:block">{title}</h2>
      <div id={id} className={open ? '' : 'max-sm:hidden'}>
        {children}
      </div>
    </section>
  );
}
