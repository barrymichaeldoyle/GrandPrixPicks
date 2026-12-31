import type { ReactNode } from 'react';

/** The night title above a `ReadingSurface`. */
export function ReadingHeader({
  title,
  children,
  actions,
  className = 'max-w-3xl',
}: {
  title: string;
  /** One line under the title. */
  children?: ReactNode;
  actions?: ReactNode;
  /** Matches the reading column's width. */
  className?: string;
}) {
  return (
    <header
      className={`mx-auto w-full px-4 pt-8 pb-8 sm:pt-14 sm:pb-12 ${className}`}
    >
      <h1 className="night-title">{title}</h1>
      {children ? (
        <div className="mt-4 max-w-2xl text-base leading-relaxed text-text sm:text-lg">
          {children}
        </div>
      ) : null}
      {actions ? (
        <div className="mt-6 flex flex-wrap gap-3">{actions}</div>
      ) : null}
    </header>
  );
}
