import { api } from '@convex-generated/api';
import type { Id } from '@convex-generated/dataModel';
import { useConvexAuth, useMutation } from 'convex/react';
import { useQuery } from '@/integrations/convex/query';
import { User, UserCheck, UserPlus } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useState } from 'react';

import { captureAnalyticsEvent } from '@/lib/analytics';

interface FollowButtonProps {
  followeeId: Id<'users'>;
  source?: string;
  /**
   * Pass this when the caller already knows the follow state (feed rows carry
   * it on the event) to skip a per-row query. Omit it and the button fetches
   * its own state.
   */
  isFollowing?: boolean;
  /**
   * Shrinks the hit area for a dense list of rows (suggested follows, a
   * followers list) where the default size forced a wrap onto its own line
   * and doubled every row's height. Same icons and copy, just less padding
   * and a lower minimum width.
   */
  compact?: boolean;
  /**
   * Below `sm` the label is read to screen readers only and the button
   * shrinks to its icon. For a table row on a phone, where a 96px button
   * cost the player's name its last ten letters.
   */
  iconOnlyOnPhone?: boolean;
  /**
   * Below `sm` the icon and the reserved width go and the word stays. For a
   * feed row, which shares its line with a name, a duel score and a total:
   * the word is what says the row's player is someone you could follow, and
   * the 88px the full button holds cost a 320px phone the name entirely.
   */
  labelOnlyOnPhone?: boolean;
  /**
   * The button is its icon between `md` and `xl`, where the side rail is too
   * narrow for a player's name and the word. Below and above that, both fit.
   */
  iconOnlyInRail?: boolean;
  /**
   * A dark icon button with its label read to screen readers only. For a long
   * list, where a yellow button on every row would drown the list itself.
   */
  quiet?: boolean;
}

export function FollowButton({
  followeeId,
  source = 'follow_button',
  isFollowing: isFollowingProp,
  compact = false,
  iconOnlyOnPhone = false,
  labelOnlyOnPhone = false,
  iconOnlyInRail = false,
  quiet = false,
}: FollowButtonProps) {
  const { isAuthenticated } = useConvexAuth();
  const queriedIsFollowing = useQuery(
    api.follows.isFollowing,
    isAuthenticated && isFollowingProp === undefined ? { followeeId } : 'skip',
  );
  const isFollowing = isFollowingProp ?? queriedIsFollowing;
  const followMutation = useMutation(api.follows.follow);
  const unfollowMutation = useMutation(api.follows.unfollow);
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  /*
   * The pointer has not left since the user acted, so the button is only under
   * the cursor because they just clicked it.
   *
   * Without this the hover swap eats its own confirmation: you click Follow,
   * the cursor is still on the button, and "Following" immediately reads
   * "Unfollow" in error red — which looks like the follow did not take. The
   * swap is for *returning* to the button, so it waits for a real departure.
   */
  const [heldSinceAction, setHeldSinceAction] = useState(false);

  const following = optimistic ?? isFollowing;
  const offeringUnfollow = isHovered && !heldSinceAction;

  if (!isAuthenticated || isFollowing === undefined) {
    return null;
  }

  async function handleClick(e: MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      return;
    }
    const willFollow = !following;
    setOptimistic(willFollow);
    setHeldSinceAction(true);
    try {
      if (willFollow) {
        await followMutation({ followeeId });
        captureAnalyticsEvent('user_followed', {
          followee_id: followeeId,
          source,
        });
      } else {
        await unfollowMutation({ followeeId });
        captureAnalyticsEvent('user_unfollowed', {
          followee_id: followeeId,
          source,
        });
      }
    } catch {
      setOptimistic(null);
    }
  }

  if (quiet) {
    const Icon = following ? (offeringUnfollow ? User : UserCheck) : UserPlus;
    return (
      <button
        type="button"
        onClick={handleClick}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') {
            setIsHovered(true);
          }
        }}
        onPointerLeave={() => {
          setIsHovered(false);
          setHeldSinceAction(false);
        }}
        onBlur={() => setHeldSinceAction(false)}
        className={`night-btn night-btn-sm w-10 shrink-0 px-0 pointer-coarse:w-11 ${
          following && offeringUnfollow ? 'night-btn-danger' : 'night-btn-dark'
        }`}
      >
        <Icon
          className={`h-4 w-4 ${following && !offeringUnfollow ? 'text-accent' : ''}`}
          strokeWidth={3}
          aria-hidden
        />
        <span className="sr-only">
          {following ? (offeringUnfollow ? 'Unfollow' : 'Following') : 'Follow'}
        </span>
      </button>
    );
  }

  const buttonClass = `${
    compact
      ? 'night-btn night-btn-sm min-h-8 min-w-[6rem] justify-start gap-1 px-2 text-xs'
      : 'night-btn night-btn-sm min-w-[7.75rem] justify-start gap-1.5 px-3'
  }${iconOnlyOnPhone ? ' max-sm:min-w-0 max-sm:gap-0 max-sm:px-2.5' : ''}${
    labelOnlyOnPhone ? ' max-sm:min-w-0' : ''
  }${
    iconOnlyInRail ? ' md:max-xl:min-w-0 md:max-xl:gap-0 md:max-xl:px-2.5' : ''
  }`;
  const labelClass = `flex-1${iconOnlyOnPhone ? ' max-sm:sr-only' : ''}${
    iconOnlyInRail ? ' md:max-xl:sr-only' : ''
  }`;
  const iconClass = compact ? 'h-3 w-3' : 'h-3.5 w-3.5';
  const iconWrapClass = `${
    compact
      ? 'relative flex h-3 w-3 shrink-0 items-center justify-center'
      : 'relative flex h-3.5 w-3.5 shrink-0 items-center justify-center'
  }${labelOnlyOnPhone ? ' max-sm:hidden' : ''}`;

  if (following) {
    return (
      <button
        type="button"
        onClick={handleClick}
        // Pointer events, not mouse events, and only for a real mouse: a tap
        // fires the compatibility mouse events with no `mouseleave` to follow,
        // which used to leave a phone showing "Unfollow" until the next tap.
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') {
            setIsHovered(true);
          }
        }}
        onPointerLeave={() => {
          setIsHovered(false);
          setHeldSinceAction(false);
        }}
        onBlur={() => setHeldSinceAction(false)}
        className={`${buttonClass} ${
          offeringUnfollow ? 'night-btn-danger' : 'night-btn-dark'
        }`}
      >
        <span className={iconWrapClass}>
          <span
            className={`absolute inset-0 flex items-center justify-center transition-opacity ${
              offeringUnfollow ? 'opacity-0' : 'opacity-100'
            }`}
            aria-hidden
          >
            <UserCheck className={iconClass} />
          </span>
          <span
            className={`absolute inset-0 flex -translate-x-0.5 items-center justify-center transition-opacity ${
              offeringUnfollow ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden
          >
            <User className={iconClass} />
          </span>
        </span>
        <span className={labelClass}>
          {offeringUnfollow ? 'Unfollow' : 'Following'}
        </span>
      </button>
    );
  }

  return (
    <button type="button" onClick={handleClick} className={buttonClass}>
      <span
        className={`flex shrink-0 items-center justify-center ${compact ? 'h-3 w-3' : 'h-3.5 w-3.5'}${labelOnlyOnPhone ? ' max-sm:hidden' : ''}`}
      >
        <UserPlus className={iconClass} />
      </span>
      <span className={labelClass}>Follow</span>
    </button>
  );
}
