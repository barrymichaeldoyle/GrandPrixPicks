import type { ReactNode } from 'react';

type TrackProps = {
  /** `TrackLane`s, leader first. */
  children: ReactNode;
  className?: string;
};

/** Standings as a track: a lane per player. */
export function Track({ children, className = '' }: TrackProps) {
  return <ol className={`night-track ${className}`}>{children}</ol>;
}
