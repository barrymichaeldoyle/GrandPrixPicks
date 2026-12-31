import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';

import { CircuitLapMap } from '@/components/race-writeups/CircuitLapMap';
import type { CircuitLap } from '@/lib/circuitContent';

/**
 * Text about a circuit with its map beside it, above it on a phone. The map
 * stays put while the text scrolls and marks the corners the paragraph being
 * read is about (`data-corners`, from `RaceContent`).
 */
export function TrackPanel({
  lap,
  circuitName,
  corners,
  children,
}: {
  /** Null where the circuit has no map: the text then runs alone. */
  lap: CircuitLap | null;
  circuitName: string;
  corners: readonly (readonly [string, string])[];
  children: ReactNode;
}) {
  const textRef = useRef<HTMLDivElement>(null);
  const [reading, setReading] = useState('');

  useEffect(() => {
    const paragraphs = textRef.current?.querySelectorAll('[data-corners]');
    if (!paragraphs?.length) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setReading(entry.target.getAttribute('data-corners') ?? '');
          }
        }
      },
      // A line just above the middle of the screen: whatever crosses it is
      // what is being read.
      { rootMargin: '-45% 0px -54% 0px' },
    );
    for (const paragraph of paragraphs) {
      observer.observe(paragraph);
    }
    return () => observer.disconnect();
  }, []);

  if (!lap) {
    return (
      <div className="mx-auto max-w-(--page-max) px-4 py-10 md:py-14">
        {children}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-(--page-max) md:grid md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-10 md:px-4 md:py-14 lg:grid-cols-2 lg:gap-14">
      {/* Night-coloured in either theme, so it restates the night's text. */}
      <div className="sticky top-(--nav-height) z-10 border-b-4 border-ink bg-page px-4 py-2 [--text-muted:rgb(var(--text-muted-rgb))] [--text:rgb(var(--text-rgb))] md:top-[calc(var(--nav-height)+1.5rem)] md:order-2 md:self-start md:rounded-3xl md:border-4 md:p-6">
        <CircuitLapMap
          lap={lap}
          circuitName={circuitName}
          corners={corners}
          highlight={reading.split(' ').filter(Boolean)}
          className="max-h-44 md:max-h-[min(30rem,60vh)]"
        />
      </div>
      <div ref={textRef} className="px-4 py-8 md:p-0">
        {children}
      </div>
    </div>
  );
}
