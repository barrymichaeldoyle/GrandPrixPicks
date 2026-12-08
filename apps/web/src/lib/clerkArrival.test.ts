import { describe, expect, it } from 'vitest';

import {
  detectClerkArrival,
  hasClerkCallbackParam,
  isClerkAccountsReferrer,
} from './clerkArrival';

const base = {
  referrer: '',
  search: '',
  initialSignedIn: false,
  hasSessionCookie: false,
};

describe('hasClerkCallbackParam', () => {
  it('finds any parameter starting with __clerk', () => {
    expect(hasClerkCallbackParam('?__clerk_handshake=abc')).toBe(true);
    expect(hasClerkCallbackParam('?a=1&__clerk_db_jwt=x')).toBe(true);
    expect(hasClerkCallbackParam('__clerk_status=ok')).toBe(true);
  });

  it('ignores other parameters and values', () => {
    expect(hasClerkCallbackParam('')).toBe(false);
    expect(hasClerkCallbackParam('?utm_source=__clerk')).toBe(false);
    expect(hasClerkCallbackParam('?x__clerk=1')).toBe(false);
  });
});

describe('isClerkAccountsReferrer', () => {
  it('matches an accounts.dev host', () => {
    expect(
      isClerkAccountsReferrer('https://rare-chimp-58.accounts.dev/sign-in'),
    ).toBe(true);
  });

  it('rejects empty, unparseable and other hosts', () => {
    expect(isClerkAccountsReferrer('')).toBe(false);
    expect(isClerkAccountsReferrer('not a url')).toBe(false);
    expect(
      isClerkAccountsReferrer('https://clerk.grandprixpicks.com/v1/client'),
    ).toBe(false);
    expect(isClerkAccountsReferrer('https://example.com/?r=accounts.dev')).toBe(
      false,
    );
  });
});

describe('detectClerkArrival', () => {
  it('a plain signed-out visit has nothing to hand off', () => {
    expect(detectClerkArrival(base)).toEqual({
      fromClerk: false,
      hasClerkCallback: false,
      missedSession: false,
      returningFromClerk: false,
      handoff: 'nothing-to-hand-off',
    });
  });

  it('a session cookie the server did not render is a missed session', () => {
    expect(detectClerkArrival({ ...base, hasSessionCookie: true })).toEqual({
      fromClerk: false,
      hasClerkCallback: false,
      missedSession: true,
      returningFromClerk: true,
      handoff: 'session-missed',
    });
  });

  it('a signed-in render with the cookie is not a missed session', () => {
    expect(
      detectClerkArrival({
        ...base,
        initialSignedIn: true,
        hasSessionCookie: true,
      }),
    ).toEqual({
      fromClerk: false,
      hasClerkCallback: false,
      missedSession: false,
      returningFromClerk: false,
      handoff: 'nothing-to-hand-off',
    });
  });

  it('a Clerk callback on a signed-out render watches for the cookie', () => {
    expect(
      detectClerkArrival({ ...base, search: '?__clerk_handshake=x' }),
    ).toEqual({
      fromClerk: false,
      hasClerkCallback: true,
      missedSession: false,
      returningFromClerk: true,
      handoff: 'watch-for-session',
    });
  });

  it('a Clerk callback on a signed-in render has nothing to hand off', () => {
    expect(
      detectClerkArrival({
        ...base,
        search: '?__clerk_handshake=x',
        initialSignedIn: true,
      }),
    ).toMatchObject({
      hasClerkCallback: true,
      returningFromClerk: true,
      handoff: 'nothing-to-hand-off',
    });
  });

  it('a Clerk callback with the cookie already here is a missed session', () => {
    expect(
      detectClerkArrival({
        ...base,
        search: '?__clerk_handshake=x',
        hasSessionCookie: true,
      }),
    ).toMatchObject({
      hasClerkCallback: true,
      missedSession: true,
      handoff: 'session-missed',
    });
  });

  it('an accounts.dev referrer needs the runtime but watches nothing', () => {
    expect(
      detectClerkArrival({
        ...base,
        referrer: 'https://rare-chimp-58.accounts.dev/sign-in',
      }),
    ).toEqual({
      fromClerk: true,
      hasClerkCallback: false,
      missedSession: false,
      returningFromClerk: true,
      handoff: 'nothing-to-hand-off',
    });
  });
});
