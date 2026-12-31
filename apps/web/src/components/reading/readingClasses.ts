/** A section heading on the reading surface. */
export const READING_HEADING =
  'text-2xl leading-tight font-black tracking-[-0.02em] text-rd-head sm:text-3xl';

/** An inline link on the reading surface. */
export const READING_LINK = 'night-link text-rd-head';

/**
 * Hand-written pages (terms, privacy, about) are plain headings, paragraphs and
 * links. This styles them from the wrapper, so the legal text carries no
 * classes of its own.
 */
export const READING_PROSE = [
  'space-y-9 text-base leading-7 text-rd-text sm:text-lg sm:leading-8',
  '[&_h2]:text-2xl [&_h2]:leading-tight [&_h2]:font-black [&_h2]:tracking-[-0.02em]',
  '[&_h3]:mt-5 [&_h3]:font-bold',
  '[&_p]:mt-3',
  '[&_a]:font-bold [&_a]:text-rd-head [&_a]:underline [&_a]:decoration-rd-line [&_a]:decoration-3 [&_a]:underline-offset-4',
].join(' ');
