import type { StartingGridEntry } from '@/components/StartingGridTable';
import type { WriteUpNewsPhotoProps } from '@/components/WriteUpNewsPhoto';

export type NewsItem = {
  key: string;
  headline: string;
  body: string;
  affectsSessions: string[];
  sourceName: string;
  sourceUrl: string;
  /** When the source published the story. Older items do not have one. */
  sourcePublishedAt?: number;
  startingGrid?: StartingGridEntry[];
  // The photo's own props, not a copy: they are forwarded whole.
  writeUpImage?: WriteUpNewsPhotoProps;
};

/** Namespaced, so a news key can never collide with another id on the page. */
export function newsAnchor(key: string) {
  return `news-${key}`;
}
