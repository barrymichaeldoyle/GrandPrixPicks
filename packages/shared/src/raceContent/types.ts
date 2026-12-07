/**
 * Hand-written race content: one circuit piece per venue, optional weekend
 * notes per race. Both apps render it through `parseRaceContent`.
 * See `docs/race-weekend-page.md`.
 */

export type RaceContentSource = {
  /** How the source is named on the page: "Pirelli 2025 preview". */
  label: string;
  href: string;
};

export type RaceContentPiece = {
  /** Body in the markup `markup.ts` accepts. */
  body: string;
  /**
   * Every page the prose relies on. Each inline link must be one of these,
   * so a claim's source is always listed, even where it is not linked inline.
   */
  sources: readonly RaceContentSource[];
  /**
   * ISO date every claim was last checked against the raw text of its
   * source, or null for a draft. A draft never renders and its race page
   * stays out of the sitemap.
   */
  reviewedAt: string | null;
};
