/**
 * The few numbers both sides of the chart boundary need.
 *
 * The section reserves a chart's height before the chart itself is fetched, so
 * it has to know how tall each one will be. Keeping these here rather than in
 * `standingsCharts.tsx` is what keeps that module lazy: a value imported from
 * it would pull the whole chart bundle into the page's first payload.
 */

/** Height of the progression chart, in pixels. */
export const PLOT_HEIGHT = 300;
