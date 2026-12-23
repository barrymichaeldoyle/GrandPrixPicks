import type { ReactNode } from 'react';

type PageHeaderProps = {
  title: ReactNode;
  /**
   * Show the title as a placeholder because the data behind it has not arrived.
   *
   * For a title that changes once a query lands ("Your race weekend" becoming
   * "Welcome back, Barry"), the fallback wording is not a neutral default: it
   * is a different sentence, and swapping it under the reader is the same
   * wrong-then-right flash the page's cards already avoid with skeletons.
   *
   * `title` is still what assistive tech reads, so the page never carries an
   * unlabelled `h1`, and the placeholder is sized to the rendered line so
   * nothing moves when the real title replaces it.
   */
  titleLoading?: boolean;
  subtitle?: ReactNode;
  highlight?: ReactNode;
  /** Buttons or links rendered beneath the supporting copy. */
  actions?: ReactNode;
  /**
   * Where `actions` sit. Content pages want them below the copy; index pages
   * (leaderboard, leagues, races) want the primary action beside the title on
   * wide screens, dropping under it on mobile.
   */
  actionsPlacement?: 'below' | 'trailing';
  className?: string;
};

/** Shared title panel for index and reading pages. */
export function PageHeader({
  title,
  titleLoading = false,
  subtitle,
  highlight,
  actions,
  actionsPlacement = 'below',
  className,
}: PageHeaderProps) {
  const placeholderClass =
    'block h-9 w-72 max-w-full animate-pulse rounded bg-surface-muted sm:h-10';
  const subtitleClass = 'mt-2 max-w-2xl text-sm leading-relaxed text-white';
  const copy = (
    <>
      <h1 className="broadcast-title text-white">
        {titleLoading ? (
          <>
            <span className="sr-only">{title}</span>
            <span aria-hidden className={placeholderClass} />
          </>
        ) : (
          title
        )}
      </h1>
      {/* A string is the common case and gets a paragraph. Anything richer
          is rendered
          as-is, because nesting block content inside that <p> is invalid. */}
      {typeof subtitle === 'string' ? (
        <p className={subtitleClass}>{subtitle}</p>
      ) : subtitle ? (
        <div className={subtitleClass}>{subtitle}</div>
      ) : null}
    </>
  );
  const heading = (
    <div className="broadcast-field min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6">
      {highlight ? (
        <div className="@container">
          <div className="grid items-center gap-5 @lg:grid-cols-[3fr_2fr]">
            <div>{copy}</div>
            {highlight}
          </div>
        </div>
      ) : (
        copy
      )}
    </div>
  );

  const headerClass = `mb-6 ${className ?? ''}`;

  if (actions && actionsPlacement === 'trailing') {
    return (
      <header className={headerClass}>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          {heading}
          {actions}
        </div>
      </header>
    );
  }

  return (
    <header className={headerClass}>
      {heading}
      {actions ? <div className="mt-6">{actions}</div> : null}
    </header>
  );
}
