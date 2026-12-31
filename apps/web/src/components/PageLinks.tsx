import type { ReactNode } from 'react';

/** A page's ways out, as one row of small buttons. Takes `<Link>`s. */
export function PageLinks({
  label,
  children,
  className = '',
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={`flex flex-wrap justify-center gap-2 ${className}`}
    >
      {children}
    </nav>
  );
}

export const PAGE_LINK = 'night-btn night-btn-dark night-btn-sm';
