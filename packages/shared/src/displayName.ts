/**
 * How a user is labelled when they have no username yet (`users.username` is
 * optional in the schema, so this is reachable, not defensive).
 *
 * This exists because the same condition used to render three different ways:
 * feed rows said "Unknown", profiles and follow lists said "Anonymous", and
 * whether you saw either depended on which Convex function had applied its own
 * fallback before the data reached the client.
 *
 * Sentence-embedded copy is deliberately NOT covered here. The notification
 * bell says "Someone reacted to your pick", which reads better than "Anonymous
 * reacted to your pick"; keep that local to the sentence that needs it.
 */
export const ANONYMOUS_NAME = 'Anonymous';

/** The name to show for a user in lists, leaderboards, cards and headings. */
export function resolveDisplayName(user: {
  displayName?: string | null;
  username?: string | null;
}): string {
  return user.displayName ?? user.username ?? ANONYMOUS_NAME;
}

/**
 * Whether a board row's `username` names a real profile. Leaderboard queries
 * fill a missing username with {@link ANONYMOUS_NAME}, and linking that string
 * sent players and crawlers to `/p/Anonymous`, a 404. Real usernames are
 * lowercase only (`USERNAME_REGEX` in `users.ts`), so the capitalised
 * placeholder can never collide with one.
 */
export function hasProfile(username?: string | null): username is string {
  return !!username && username !== ANONYMOUS_NAME;
}

/**
 * How long a player waits between username changes. Enforced by
 * `users.updateProfile`; web and mobile settings read it to say when the next
 * change is allowed. A first username is not a change and starts no wait.
 */
export const USERNAME_COOLDOWN_MS = 90 * 24 * 60 * 60 * 1000;

/** A valid username: 3 to 30 lowercase letters, digits, `_` or `-`. */
export const USERNAME_PATTERN = /^[a-z0-9_-]{3,30}$/;
