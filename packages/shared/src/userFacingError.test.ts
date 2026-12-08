import { describe, expect, it } from 'vitest';

import { errorMessageText } from './userFacingError';

describe('errorMessageText', () => {
  it('reads a ConvexError string payload, not its decorated message', () => {
    // Shaped like convex/values' ConvexError, which this package cannot import.
    const error = Object.assign(
      new Error('[Request ID: abc] Server Error\nUncaught ConvexError'),
      { data: 'Race not found', [Symbol.for('ConvexError')]: true },
    );
    expect(errorMessageText(error)).toBe('Race not found');
  });

  it('reads a plain error message', () => {
    expect(errorMessageText(new Error('Network down'))).toBe('Network down');
  });

  it('stringifies anything else', () => {
    expect(errorMessageText('oops')).toBe('oops');
    expect(errorMessageText(undefined)).toBe('');
    expect(errorMessageText(null)).toBe('');
  });
});

it('ignores a string data field on an unbranded error', () => {
  const error = Object.assign(new Error('Network down'), { data: 'other' });
  expect(errorMessageText(error)).toBe('Network down');
});
