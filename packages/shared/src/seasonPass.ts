/**
 * The season a Season Pass is granted for by the Paddle webhook.
 *
 * Nothing is on sale: the pricing, checkout and settings surfaces were removed
 * on 2026-12-06 (`docs/pro-subscription-migration.md`). The webhook and this
 * constant stay as dormant infrastructure, so a pass cannot be granted for any
 * other season if a checkout is ever opened by hand.
 *
 * What a pass unlocks is decided in Convex by `resolvePlan`, against the
 * season the calendar is in (`getCurrentSeason`), not against this.
 */
export const SEASON_PASS_SEASON = 2026;
