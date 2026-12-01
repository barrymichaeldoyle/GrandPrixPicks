import { describe, expect, it } from 'vitest';

import {
  clearReturningPlayerHint,
  hasReturningPlayerHint,
  returningPlayerSetCookie,
} from './returningPlayerHint';

function withCookies(cookie: string) {
  const writes: string[] = [];
  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: () => cookie,
    set: (value: string) => {
      writes.push(value);
    },
  });
  return writes;
}

describe('returning player hint', () => {
  it('is read from the cookie the server set', () => {
    withCookies('theme=dark; gpp_returning=1');
    expect(hasReturningPlayerHint()).toBe(true);
  });

  it('is absent for a browser the server has never seen signed in', () => {
    withCookies('theme=dark; not_gpp_returning=1');
    expect(hasReturningPlayerHint()).toBe(false);
  });

  // Script-written cookies are the ones WebKit expires after seven days, so
  // the lasting copy has to come from a response header.
  it('lasts 400 days and is readable by the page', () => {
    const header = returningPlayerSetCookie();
    expect(header).toContain('Max-Age=34560000');
    expect(header).not.toMatch(/httponly/i);
  });

  it('is cleared by expiring it on the path it was set for', () => {
    const writes = withCookies('gpp_returning=1');
    clearReturningPlayerHint();
    expect(writes).toEqual([
      'gpp_returning=; Path=/; Max-Age=0; Secure; SameSite=Lax',
    ]);
  });
});
