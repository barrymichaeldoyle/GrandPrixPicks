import { describe, expect, it } from 'vitest';
import { splitDriverName } from './driverName';

describe('splitDriverName', () => {
  it('puts the first name over the surname', () => {
    expect(splitDriverName('Liam Lawson')).toEqual({
      first: 'Liam',
      last: 'Lawson',
    });
  });

  it('keeps a surname of several words together', () => {
    expect(splitDriverName('Nyck de Vries').last).toBe('de Vries');
  });

  it('gives a one-word name a single row', () => {
    expect(splitDriverName('VER')).toEqual({ first: null, last: 'VER' });
  });
});
