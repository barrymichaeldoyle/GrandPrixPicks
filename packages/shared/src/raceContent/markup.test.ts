import { describe, expect, it } from 'vitest';

import {
  parseRaceContent,
  raceContentLinks,
  raceContentPlainText,
  RaceContentSyntaxError,
} from './markup';

describe('parseRaceContent', () => {
  it('parses headings, paragraphs, links and emphasis', () => {
    const blocks = parseRaceContent(`
      ## The lap

      The main straight is over a kilometre long (1,068 m), and
      the braking zone at the end is *where* most passing happens.

      See [Pirelli's preview](https://press.pirelli.com/x/).
    `);
    expect(blocks).toEqual([
      { kind: 'heading', text: 'The lap' },
      {
        kind: 'paragraph',
        inlines: [
          {
            kind: 'text',
            text: 'The main straight is over a kilometre long (1,068 m), and the braking zone at the end is ',
          },
          { kind: 'emphasis', text: 'where' },
          { kind: 'text', text: ' most passing happens.' },
        ],
      },
      {
        kind: 'paragraph',
        inlines: [
          { kind: 'text', text: 'See ' },
          {
            kind: 'link',
            text: "Pirelli's preview",
            href: 'https://press.pirelli.com/x/',
          },
          { kind: 'text', text: '.' },
        ],
      },
    ]);
  });

  it.each([
    ['a level-one heading', '# Lusail'],
    ['a level-three heading', '### Lusail'],
    ['a list', '- one\n- two'],
    ['a numbered list', '1. one'],
    ['a quote', '> said someone'],
    ['a table', '| a | b |'],
    ['raw HTML', '<b>bold</b>'],
    ['a code fence', '```\ncode\n```'],
    ['an http link', '[F1](http://formula1.com)'],
    ['a bare bracket', 'Turn [1] is tight'],
    ['an unclosed emphasis', 'a *bold claim'],
    ['a link inside emphasis', '*see [F1](https://formula1.com)*'],
    ['inline code', 'use `x`'],
    ['a heading with more lines', '## Heading\ntext under it'],
    ['a heading with a link', '## [F1](https://formula1.com)'],
  ])('rejects %s', (_name, body) => {
    expect(() => parseRaceContent(body)).toThrow(RaceContentSyntaxError);
  });
});

describe('raceContentPlainText and raceContentLinks', () => {
  it('flattens text and collects link targets', () => {
    const blocks = parseRaceContent(
      '## Head\n\nRead [this](https://a.example/) and *that*.',
    );
    expect(raceContentPlainText(blocks)).toBe('Head\n\nRead this and that.');
    expect(raceContentLinks(blocks)).toEqual(['https://a.example/']);
  });
});
