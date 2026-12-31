import type { ReactNode } from 'react';

export function FeedItemSkeleton() {
  return (
    <div className="night-panel flex animate-pulse items-center gap-3 px-4 py-4">
      <div className="size-9 shrink-0 rounded-full bg-row-hover" />
      <div className="flex-1 space-y-2">
        <div className="h-4 w-3/4 rounded bg-row-hover" />
        <div className="h-3 w-24 rounded bg-row-hover" />
      </div>
    </div>
  );
}

export function FeedEmptyState({
  title,
  message,
  children,
}: {
  title?: string;
  message: string;
  children?: ReactNode;
}) {
  return (
    <div className="night-panel px-5 py-6 text-center">
      {title ? (
        <h2 className="text-xl leading-tight font-black">{title}</h2>
      ) : null}
      <p className={`${title ? 'mt-2' : ''} text-text-soft`}>{message}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}
