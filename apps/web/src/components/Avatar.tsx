import { sizedAvatarUrl } from '@/lib/avatar';

/**
 * Initials are sized as a fraction of their circle, not from the type scale:
 * they have to fit inside a fixed round container, so they cannot simply take
 * the reading floor the rest of the app now has. What they can do is scale.
 * `h-5` is already rem-based, so authoring the type in rem too means the glyph
 * and the circle grow together when the reader raises their font size — which
 * the old bare `9px` did not do.
 */
const SIZES = {
  xs: { className: 'h-5 w-5 text-[0.625rem]', px: 20 },
  sm: { className: 'h-8 w-8 text-sm', px: 32 },
  md: { className: 'h-12 w-12 text-lg', px: 48 },
  lg: {
    className:
      'h-12 w-12 text-xl sm:h-16 sm:w-16 sm:text-2xl lg:h-20 lg:w-20 lg:text-3xl',
    px: 80,
  },
} as const;

export function Avatar({
  avatarUrl,
  username,
  size = 'md',
}: {
  avatarUrl?: string | null;
  username?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const { className: sizeClass, px } = SIZES[size];
  // `||` not `??`: an empty username is as absent as a null one, and indexing
  // into '' would blow up on .toUpperCase().
  const name = username || '?';
  const initial = name[0].toUpperCase();

  // Decorative everywhere: every avatar sits beside the player's name, so
  // naming the picture as well made a screen reader say each name twice, and
  // the initial alone read "O OvercutKing" down the leaderboard.
  if (avatarUrl) {
    return (
      <img
        src={sizedAvatarUrl(avatarUrl, px)}
        alt=""
        width={px}
        height={px}
        loading="lazy"
        decoding="async"
        className={`${sizeClass} shrink-0 rounded-full border-2 border-ink object-cover`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full border-2 border-ink bg-panel font-black text-text`}
    >
      {initial}
    </span>
  );
}
