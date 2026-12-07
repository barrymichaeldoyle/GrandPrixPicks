import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { RaceContent } from './RaceContent';

describe('RaceContent', () => {
  it('renders headings, paragraphs, emphasis and source links', () => {
    const html = renderToStaticMarkup(
      <RaceContent
        body={`
          ## The lap

          Turn 1 is *the* overtaking spot, per [Pirelli](https://press.pirelli.com/x/).
        `}
      />,
    );
    expect(html).toContain('<h3');
    expect(html).toContain('The lap</h3>');
    expect(html).toContain('<em>the</em>');
    expect(html).toContain('href="https://press.pirelli.com/x/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('(opens in a new tab)');
  });
});
