import { describe, expect, it } from 'vitest';

import { cornerMentions } from './cornerMentions';

describe('cornerMentions', () => {
  it.each([
    ['into Turn 5 to win his first title', ['5']],
    ['under braking into Turns 1, 4 and 11.', ['1', '4', '11']],
    ['At Turns 8 and 9 it is 7.6 metres wide', ['8', '9']],
    ['Between Turns 12 to 14, three right-hand apexes', ['12', '13', '14']],
    ['Turns 2 to 4 and 12 to 13', ['2', '3', '4', '12', '13']],
    ['the Turn 22-23 esses were tightened', ['22', '23']],
    ['No corner here, in 1996.', []],
  ])('%s', (text, expected) => {
    expect(cornerMentions(text, [])).toEqual(expected);
  });

  it('finds a corner by its name', () => {
    expect(cornerMentions('Eau Rouge is flat', [['2', 'Eau Rouge']])).toEqual([
      '2',
    ]);
  });

  it('leaves out a corner that has gone or is somewhere else', () => {
    expect(cornerMentions('the Turn 9-10 chicane was removed', [])).toEqual([]);
    expect(cornerMentions('Turn 8 at Istanbul Park in reverse', [])).toEqual(
      [],
    );
  });
});
