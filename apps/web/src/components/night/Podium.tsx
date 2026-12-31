import type { ReactNode } from 'react';
import { Children } from 'react';

type PodiumProps = {
  /** `PodiumSlot`s, or buttons holding one, in finishing order. */
  children: ReactNode;
  /**
   * `line`: five steps going down, left to right. `podium`: three, with the
   * winner in the middle under a spotlight.
   */
  layout?: 'line' | 'podium';
  className?: string;
};

export function Podium({
  children,
  layout = 'line',
  className = '',
}: PodiumProps) {
  return (
    <ol className={`night-podium ${className}`} data-layout={layout}>
      {Children.map(children, (child) => (
        <li>{child}</li>
      ))}
    </ol>
  );
}
