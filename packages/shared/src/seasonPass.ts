/**
 * The season the Season Pass is sold for and checked against on the web.
 *
 * One number, because a pass covers one season and there is one Paddle price
 * (`PADDLE_SEASON_PASS_PRICE_ID`). The pricing page, the checkout route, the
 * Paddle webhook and the settings page all read it, so they cannot disagree
 * about which pass is on sale. Moving it to the next season is a step in
 * `docs/season-rollover.md`, alongside the new Paddle price.
 *
 * What a pass unlocks is decided in Convex by `resolvePlan`, against the
 * season the calendar is in (`getCurrentSeason`), not against this.
 */
export const SEASON_PASS_SEASON = 2026;
