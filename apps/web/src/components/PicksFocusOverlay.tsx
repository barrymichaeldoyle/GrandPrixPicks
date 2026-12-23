import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { useModalDialog } from '@/hooks/useModalDialog';

/** Sentinel key marking the history entry pushed while the overlay is open. */
const HISTORY_KEY = 'picksFocusOverlay';

/**
 * How many overlays are open on screen right now.
 *
 * Read during the first render of a new overlay to tell a handoff from an
 * entrance. A picker that loads in stages (a Suspense fallback, then a
 * loading shell, then the form) is three overlays in a row, each replacing the
 * last in one commit. Each used to play the fade and rise afresh, so a single
 * tap on "Make picks" flickered twice before the picker settled. React renders
 * the replacement while the one it replaces is still mounted, so a non-zero
 * count here means "already on screen": carry on without an entrance.
 */
let openOverlays = 0;

interface PicksFocusOverlayProps {
  open: boolean;
  /** Called when the user asks to leave (close button, Escape, backdrop, Back). */
  onClose: () => void;
  /** While true the overlay ignores Escape/backdrop/Back and releases its
      focus trap — set this when a confirm dialog is stacked on top so the
      two don't fight over the same events. */
  suspended?: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  /**
   * Let the body stretch to the takeover's full height instead of stacking from
   * the top. Long forms want the default (scroll from the top); a single
   * question does not, because on a phone it leaves two thirds of the screen
   * empty under it. Only affects the mobile takeover — the desktop modal is
   * already sized to its content.
   */
  fillBody?: boolean;
  children: ReactNode;
}

/**
 * Focused picks experience: a full-screen takeover on mobile and a centered
 * modal on desktop. The body is the scroll container, padded px-3 py-4 on
 * mobile so the H2H form's sticky submit bar (-mx-3 -mb-4) sits flush.
 */
export function PicksFocusOverlay({
  open,
  onClose,
  suspended = false,
  title,
  subtitle,
  fillBody = false,
  children,
}: PicksFocusOverlayProps) {
  const reduceMotion = useReducedMotion();
  // Only the first open can be a handoff. Once this overlay has closed, the
  // next open is a real entrance and animates like one.
  const [isHandoff, setIsHandoff] = useState(() => open && openOverlays > 0);
  if (!open && isHandoff) {
    setIsHandoff(false);
  }
  const skipEntrance = reduceMotion || isHandoff;

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    openOverlays += 1;
    return () => {
      openOverlays -= 1;
    };
  }, [open]);
  const closeFromHistory = useEffectEvent(() => {
    if (!suspended) {
      onClose();
    }
  });

  // The overlay stays mounted and clickable for its exit animation, and those
  // frames still run the handlers from when it was open: a double-tap on Close
  // called `onClose` twice. Once the parent has said closed, they do nothing.
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  function requestClose() {
    if (openRef.current) {
      onClose();
    }
  }

  // Per instance: during a handoff two overlays are mounted at once, and a
  // shared id pointed the new dialog's name at the one leaving.
  const titleId = useId();

  // Scroll lock, focus trap, Escape and focus restore. `suspended` releases the
  // trap and Escape (not the lock) so a stacked confirm dialog owns them.
  const panelRef = useModalDialog<HTMLDivElement>({
    open,
    onClose,
    suspended,
  });

  // Make browser/hardware Back close the overlay instead of leaving the page
  // (it's a full-screen takeover on mobile, where Back is the natural close
  // gesture). We push a same-URL sentinel entry on open; popping it asks to
  // close. The handler re-pushes the sentinel before asking so that if the
  // close is declined (unsaved-changes confirm), Back still works next time;
  // when the overlay does close, the cleanup consumes the sentinel.
  useEffect(() => {
    if (!open) {
      return;
    }
    window.history.pushState(
      { ...window.history.state, [HISTORY_KEY]: true },
      '',
    );
    function handlePopState() {
      window.history.pushState(
        { ...window.history.state, [HISTORY_KEY]: true },
        '',
      );
      closeFromHistory();
    }
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (window.history.state?.[HISTORY_KEY]) {
        // Consume our sentinel. The resulting popstate is bookkeeping, not a
        // user Back — swallow it so a chained overlay (Top 5 save → H2H) that
        // mounted in the meantime doesn't treat it as a close request.
        function swallowOwnPop(e: PopStateEvent) {
          window.removeEventListener('popstate', swallowOwnPop);
          e.stopImmediatePropagation();
        }
        window.addEventListener('popstate', swallowOwnPop);
        window.history.back();
      }
    };
  }, [open]);

  // Portalling needs a document, and an overlay is never open during SSR.
  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    // The takeover used to vanish: `open` went false and the portal returned
    // null on the same frame, so a decision that had just been made ended in a
    // blink. It leaves now — the surface settles back and fades — which is
    // what makes the close read as the end of the flow rather than a glitch.
    // `AnimatePresence` is what holds it mounted long enough to do that.
    <AnimatePresence>
      {open ? (
        <m.div
          key="picks-focus-overlay"
          data-testid="picks-focus-overlay"
          className="fixed inset-0 z-50 flex bg-page sm:items-center sm:justify-center sm:bg-black/60 sm:p-4"
          initial={isHandoff ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !suspended) {
              requestClose();
            }
          }}
        >
          <m.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="flex h-full w-full flex-col bg-page outline-none sm:h-auto sm:max-h-[92vh] sm:max-w-5xl sm:overflow-hidden sm:rounded-lg sm:border sm:border-border"
            // One gesture that works at both sizes: a small rise on the way in
            // and a settle back on the way out. The panel is the whole screen
            // on a phone, where anything larger reads as the page itself
            // moving, and a modest scale is all a desktop dialog needs.
            initial={skipEntrance ? false : { opacity: 0, y: 12, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.99 }
            }
            transition={{
              duration: reduceMotion ? 0 : 0.22,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {/* A div, not a <header>: outside a sectioning element a header
                is the page's banner landmark, so the dialog announced a second
                one. The dialog is already named by the h2 below. */}
            <div className="broadcast-field flex shrink-0 items-center justify-between gap-3 px-3 py-2 sm:px-6 sm:py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="min-w-0">
                  <h2
                    id={titleId}
                    className="text-lg leading-tight font-black text-white uppercase italic sm:text-xl"
                  >
                    {title}
                  </h2>
                  {subtitle ? (
                    <p className="mt-1 text-xs text-white sm:text-sm">
                      {subtitle}
                    </p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close"
                data-testid="picks-focus-close"
                className="grid size-11 shrink-0 place-items-center rounded-sm text-white transition-colors hover:bg-black/20"
              >
                <X size={20} aria-hidden />
              </button>
            </div>
            {/* No bottom padding on mobile: a sticky bottom bar (H2H submit) can't
            enter the scroll container's padding, so padding would leave a gap
            under it. Content without its own bar should bring pb-4 sm:pb-0.

            There is no site header above this scroller, so sticky content
            pins to its top edge instead of `--nav-height` below it. The offset
            is the negative top padding: a sticky box stops at the padding
            edge, and content would show through the strip above it. */}
            <div
              className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-4 pb-0 [--picks-sticky-top:-1rem] sm:px-6 sm:py-5 sm:[--picks-sticky-top:-1.25rem] ${
                fillBody ? 'flex flex-col sm:block' : ''
              }`}
            >
              {children}
            </div>
          </m.div>
        </m.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
