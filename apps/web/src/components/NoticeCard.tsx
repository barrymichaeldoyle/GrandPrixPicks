import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type NoticeCardProps = {
  /** Lucide icon shown above the title. Omit for a text-only notice. */
  icon?: LucideIcon;
  /** Omit for a card that is only a line of copy, e.g. "no results yet". */
  title?: ReactNode;
  description?: ReactNode;
  /** Button or link shown beneath the copy. */
  action?: ReactNode;
  /**
   * `page` owns the route and renders an h1 (sign-in gates, "not found").
   * `section` sits inside a page that already has a heading, so it renders an
   * h2 at a smaller size (empty states like "No scores yet"). `subsection` is
   * the same size as `section` but an h3, for cards nested under one.
   */
  level?: 'page' | 'section' | 'subsection';
  /** Extra classes on the card itself, e.g. a width constraint. */
  className?: string;
  'data-testid'?: string;
};

/**
 * The centred card the app uses for sign-in gates, "not found" states and empty
 * lists. This markup was duplicated 25 times across 14 route files before it was
 * extracted, which is why the icon and spacing are fixed rather than props:
 * the variance was drift, not intent.
 */
export function NoticeCard({
  icon: Icon,
  title,
  description,
  action,
  level = 'section',
  className = '',
  'data-testid': testId,
}: NoticeCardProps) {
  const Heading =
    level === 'page' ? 'h1' : level === 'subsection' ? 'h3' : 'h2';
  const headingClass =
    level === 'page'
      ? 'night-title mb-3 text-3xl sm:text-4xl'
      : 'mb-2 text-xl font-black text-text';

  return (
    <div
      className={`night-panel p-6 text-center sm:p-8 ${className}`}
      data-testid={testId}
    >
      {Icon ? (
        <Icon
          className="mx-auto mb-4 h-10 w-10 text-text-muted"
          strokeWidth={2.5}
          aria-hidden
        />
      ) : null}
      {title ? <Heading className={headingClass}>{title}</Heading> : null}
      {description ? (
        <p className={`text-text-muted ${action ? 'mb-5' : ''}`}>
          {description}
        </p>
      ) : null}
      {action}
    </div>
  );
}
