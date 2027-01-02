import { describe, expect, it } from 'vitest';

import { isLocalHost } from './localHost';

describe('isLocalHost', () => {
  it.each(['localhost', 'web.localhost', '127.0.0.1', '[::1]'])(
    'treats %s as this machine',
    (hostname) => expect(isLocalHost(hostname)).toBe(true),
  );

  it.each([
    'grandprixpicks.com',
    'www.grandprixpicks.com',
    'main.grandprixpicks.pages.dev',
    'localhost.example.com',
    '127.0.0.1.example.com',
  ])('keeps reporting on %s', (hostname) =>
    expect(isLocalHost(hostname)).toBe(false),
  );
});
