import { Maximize2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useModalDialog } from '@/hooks/useModalDialog';

/**
 * A drawn circuit with a button that opens it larger, every corner numbered.
 * The legend pairs those numbers with the names the prose uses.
 */
export function RaceWriteupTrackMap({
  drawing,
  enlargedDrawing,
  corners,
  circuitName,
}: {
  drawing: ReactNode;
  enlargedDrawing: ReactNode;
  /** Corner numbers as printed on the map, paired with the name in the prose. */
  corners: readonly (readonly [string, string])[];
  /** Names the circuit in the enlarged view's heading, e.g. "Monza". */
  circuitName: string;
}) {
  const [enlarged, setEnlarged] = useState(false);

  return (
    <figure className="relative">
      {drawing}
      <button
        type="button"
        onClick={() => setEnlarged(true)}
        aria-label="Enlarge the map"
        className="night-btn night-btn-dark night-btn-sm absolute top-0 right-0 size-11 p-0"
      >
        <Maximize2 className="size-4" aria-hidden />
      </button>
      {enlarged ? (
        <EnlargedMap
          artwork={enlargedDrawing}
          corners={corners}
          circuitName={circuitName}
          onClose={() => setEnlarged(false)}
        />
      ) : null}
    </figure>
  );
}

function CornerLegend({
  corners,
  className,
}: {
  corners: readonly (readonly [string, string])[];
  className?: string;
}) {
  return (
    <p className={`flex flex-wrap gap-x-4 gap-y-1 text-sm ${className ?? ''}`}>
      {corners.map(([turns, name]) => (
        <span key={name}>
          <b className="font-black">{turns}</b> {name}
        </span>
      ))}
    </p>
  );
}

function EnlargedMap({
  artwork,
  corners,
  circuitName,
  onClose,
}: {
  artwork: ReactNode;
  corners: readonly (readonly [string, string])[];
  circuitName: string;
  onClose: () => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useModalDialog<HTMLDivElement>({
    onClose,
    initialFocusRef: closeButtonRef,
  });

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="enlarged-track-map-title"
        className="night-panel flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <h2 id="enlarged-track-map-title" className="text-xl font-black">
            {circuitName} lap map
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="-mr-1 grid size-11 place-items-center rounded-sm text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            aria-label="Close the lap map"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {/* A minimum width, so the corner numbers stay readable on a phone:
            the map scrolls sideways rather than shrinking. */}
        <div className="min-h-0 overflow-auto">
          <div className="min-w-[52rem]">{artwork}</div>
        </div>
        {corners.length > 0 ? (
          <CornerLegend corners={corners} className="px-4 py-3" />
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
