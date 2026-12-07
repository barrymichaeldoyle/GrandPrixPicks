/**
 * The markup hand-written race content is written in, and its parser.
 *
 * Circuit pieces and weekend notes are rendered by the web app and the mobile
 * app from the same file, so the markup is deliberately tiny: anything one
 * renderer supports the other has to support too. The parser throws on every
 * construct outside this list instead of passing it through as text, so a
 * stray `#`, a list or raw HTML fails a test rather than shipping as literal
 * characters on one platform. See `docs/race-weekend-page.md`.
 *
 * Supported:
 * - paragraphs, separated by a blank line (lines inside one are joined);
 * - `## Heading` on a line of its own, as its own block, plain text only;
 * - `[link text](https://...)`, https only;
 * - `*emphasis*`, plain text only (no link inside).
 */

export type RaceContentInline =
  | { kind: 'text'; text: string }
  | { kind: 'emphasis'; text: string }
  | { kind: 'link'; text: string; href: string };

export type RaceContentBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'paragraph'; inlines: RaceContentInline[] };

export class RaceContentSyntaxError extends Error {
  constructor(message: string, block: string) {
    super(`${message} in: ${block.slice(0, 80)}`);
    this.name = 'RaceContentSyntaxError';
  }
}

/** Characters that are only legal as part of a link or emphasis. */
const RESERVED = /[[\]*<>`#|\\]/;

const LINK = /^\[([^[\]*]+)\]\((https:\/\/[^\s()]+)\)/;
const EMPHASIS = /^\*([^*[\]]+)\*/;

export function parseRaceContent(body: string): RaceContentBlock[] {
  const blocks = body
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length > 0);

  return blocks.map((lines) => {
    const raw = lines.join('\n');
    const first = lines[0];
    if (first.startsWith('## ')) {
      if (lines.length > 1) {
        throw new RaceContentSyntaxError(
          'A heading must be a block of its own',
          raw,
        );
      }
      const text = first.slice(3).trim();
      if (!text || RESERVED.test(text)) {
        throw new RaceContentSyntaxError('A heading is plain text only', raw);
      }
      return { kind: 'heading', text };
    }
    for (const line of lines) {
      if (/^(#|[-+>|]\s|\d+\.\s|```|<)/.test(line)) {
        throw new RaceContentSyntaxError('Unsupported block syntax', raw);
      }
    }
    return { kind: 'paragraph', inlines: parseInlines(lines.join(' '), raw) };
  });
}

function parseInlines(text: string, raw: string): RaceContentInline[] {
  const inlines: RaceContentInline[] = [];
  let buffer = '';
  let rest = text;

  const flush = () => {
    if (buffer) {
      inlines.push({ kind: 'text', text: buffer });
      buffer = '';
    }
  };

  while (rest.length > 0) {
    const char = rest[0];
    if (char === '[') {
      const match = LINK.exec(rest);
      if (!match) {
        throw new RaceContentSyntaxError(
          'A link must be [text](https://...)',
          raw,
        );
      }
      flush();
      inlines.push({ kind: 'link', text: match[1], href: match[2] });
      rest = rest.slice(match[0].length);
      continue;
    }
    if (char === '*') {
      const match = EMPHASIS.exec(rest);
      if (!match) {
        throw new RaceContentSyntaxError(
          'Emphasis must be *text* with no link inside',
          raw,
        );
      }
      flush();
      inlines.push({ kind: 'emphasis', text: match[1] });
      rest = rest.slice(match[0].length);
      continue;
    }
    if (RESERVED.test(char)) {
      throw new RaceContentSyntaxError(`Unsupported character "${char}"`, raw);
    }
    buffer += char;
    rest = rest.slice(1);
  }
  flush();
  return inlines;
}

/** The plain text of parsed content, for word counts and descriptions. */
export function raceContentPlainText(blocks: RaceContentBlock[]): string {
  return blocks
    .map((block) =>
      block.kind === 'heading'
        ? block.text
        : block.inlines.map((inline) => inline.text).join(''),
    )
    .join('\n\n');
}

/** Every link target in parsed content, in order of appearance. */
export function raceContentLinks(blocks: RaceContentBlock[]): string[] {
  return blocks.flatMap((block) =>
    block.kind === 'paragraph'
      ? block.inlines.flatMap((inline) =>
          inline.kind === 'link' ? [inline.href] : [],
        )
      : [],
  );
}
