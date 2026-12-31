import { InlineLoader } from '@/components/InlineLoader';

/**
 * The weekend picks card while its data is still in flight.
 *
 * A spinner on the bare page, not a stand-in card. Earlier versions drew the
 * card shell at roughly the height the picker would take, on the theory that
 * reserving the space was worth it: the swap is this page's largest CLS
 * contributor, and collapsing it moves the feed underneath.
 *
 * In practice the reserve was the worse of the two. The shell carries a border
 * and the full-height accent stripe, so the placeholder read as a real card,
 * and every step of the load resized it — the guess is never the height the
 * picker actually lands at, and on a signed-in reload the outline visibly
 * jumped around before the content arrived. A line that moves twice draws far
 * more attention than content appearing once.
 *
 * So the loading state commits to being a loading state: nothing but a
 * spinner, and the card pops in whole. What moves now moves once.
 *
 * This is rendered from two boundaries on a signed-in load — the `lazy()`
 * Suspense fallback in `routes/index.tsx` and the dashboard's own pre-viewer
 * state — and they must agree, which is why it stays one shared component.
 * `React.lazy` suspends at least once on hydration even with the chunk cached,
 * so both are on the normal path, and rendering different things from them is
 * what used to make the page empty out and refill.
 *
 * It is not a way around `weekendReflectsViewer`: everything the capability
 * flags govern — which sessions are open, the countdown, what may still be
 * edited, the picks themselves — stays behind this until the authenticated
 * payload lands.
 */
export function WeekendCardSkeleton() {
  return (
    <div aria-busy="true">
      <InlineLoader
        label="Loading your race weekend"
        className="py-24 sm:py-28"
      />
    </div>
  );
}
