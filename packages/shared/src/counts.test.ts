import { describe, expect, it } from 'vitest';

import { formatWeekendCount, ordinal } from './counts';

describe('ordinal', () => {
  it('suffixes by the last digit', () => {
    expect([1, 2, 3, 4, 21, 22, 23, 101].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '21st',
      '22nd',
      '23rd',
      '101st',
    ]);
  });

  it('uses th for the teens', () => {
    expect([11, 12, 13, 111, 112, 113].map(ordinal)).toEqual([
      '11th',
      '12th',
      '13th',
      '111th',
      '112th',
      '113th',
    ]);
  });
});

describe('formatWeekendCount', () => {
  it('pluralises', () => {
    expect(formatWeekendCount(1)).toBe('1 weekend');
    expect(formatWeekendCount(0)).toBe('0 weekends');
    expect(formatWeekendCount(4)).toBe('4 weekends');
  });
});
