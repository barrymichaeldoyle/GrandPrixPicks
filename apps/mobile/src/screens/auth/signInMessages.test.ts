import { describe, expect, it } from 'vitest';

import {
  authFailureReason,
  clerkMessage,
  accountHasNoPassword,
  appleFailedInstantly,
  emailCodeFirstFactor,
  emailCodeSecondFactor,
  isAlreadySignedInError,
  needsUsernameOnly,
  unfinishedAuthMessage,
  closedAuthBrowser,
} from './signInMessages';

describe('needsUsernameOnly', () => {
  it('asks for a username when that is all the sign-up lacks', () => {
    expect(
      needsUsernameOnly({
        status: 'missing_requirements',
        missingFields: ['username'],
      }),
    ).toBe(true);
  });

  it('leaves other missing fields to the web', () => {
    expect(
      needsUsernameOnly({
        status: 'missing_requirements',
        missingFields: ['username', 'phone_number'],
      }),
    ).toBe(false);
    expect(
      needsUsernameOnly({ status: 'missing_requirements', missingFields: [] }),
    ).toBe(false);
    expect(
      needsUsernameOnly({ status: 'complete', missingFields: ['username'] }),
    ).toBe(false);
    expect(needsUsernameOnly(null)).toBe(false);
  });
});

describe('unfinishedAuthMessage', () => {
  it('never shows a raw Clerk status', () => {
    for (const status of ['needs_identifier', 'abandoned', null, undefined]) {
      expect(unfinishedAuthMessage(status)).toBe(
        'Sign-in didn’t finish. Try again.',
      );
    }
  });

  it('sends a password reset to "Forgot password?"', () => {
    expect(unfinishedAuthMessage('needs_new_password')).toContain(
      'Forgot password?',
    );
  });
});

describe('clerkMessage', () => {
  it('prefers the long message, then the short, then the fallback', () => {
    expect(
      clerkMessage(
        { errors: [{ longMessage: 'Long', message: 'Short' }] },
        'Fallback',
      ),
    ).toBe('Long');
    expect(clerkMessage({ errors: [{ message: 'Short' }] }, 'Fallback')).toBe(
      'Short',
    );
    expect(clerkMessage({}, 'Fallback')).toBe('Fallback');
  });
});

describe('isAlreadySignedInError', () => {
  it('matches by code or by message', () => {
    expect(
      isAlreadySignedInError({ errors: [{ code: 'session_exists' }] }),
    ).toBe(true);
    expect(
      isAlreadySignedInError({ message: "You're already signed in." }),
    ).toBe(true);
    expect(
      isAlreadySignedInError({ errors: [{ code: 'form_password' }] }),
    ).toBe(false);
  });
});

describe('signing in with an emailed code', () => {
  it('finds the email factor and ignores the others', () => {
    expect(
      emailCodeFirstFactor([
        { strategy: 'password' },
        { strategy: 'email_code', emailAddressId: 'idn_1' },
      ]),
    ).toEqual({ emailAddressId: 'idn_1', safeIdentifier: undefined });
    expect(emailCodeFirstFactor([{ strategy: 'password' }])).toBeNull();
    expect(emailCodeFirstFactor(null)).toBeNull();
  });

  it('tells an account without a password from a wrong password', () => {
    expect(
      accountHasNoPassword({ errors: [{ code: 'strategy_for_user_invalid' }] }),
    ).toBe(true);
    expect(
      accountHasNoPassword({ errors: [{ code: 'form_password_incorrect' }] }),
    ).toBe(false);
    expect(accountHasNoPassword(new Error('offline'))).toBe(false);
  });
});

describe('emailCodeSecondFactor', () => {
  const factors = [
    { strategy: 'phone_code', phoneNumberId: 'phn_1' },
    {
      strategy: 'email_code',
      emailAddressId: 'idn_1',
      safeIdentifier: 'b***@x.com',
    },
  ];

  it('finds the email code for a new-device check and for two-step', () => {
    for (const status of ['needs_client_trust', 'needs_second_factor']) {
      expect(emailCodeSecondFactor(status, factors)).toEqual({
        emailAddressId: 'idn_1',
        safeIdentifier: 'b***@x.com',
      });
    }
  });

  it('returns nothing when there is no email code to send', () => {
    expect(
      emailCodeSecondFactor('needs_client_trust', [
        { strategy: 'totp' },
        { strategy: 'email_code' },
      ]),
    ).toBeNull();
    expect(emailCodeSecondFactor('needs_client_trust', null)).toBeNull();
  });

  it('ignores every other status', () => {
    expect(emailCodeSecondFactor('complete', factors)).toBeNull();
    expect(emailCodeSecondFactor('needs_new_password', factors)).toBeNull();
  });
});

describe('authFailureReason', () => {
  it('uses the Clerk error code, then the native code', () => {
    expect(
      authFailureReason({ errors: [{ code: 'form_password_incorrect' }] }),
    ).toBe('form_password_incorrect');
    expect(authFailureReason({ code: 'ERR_REQUEST_CANCELED' })).toBe(
      'ERR_REQUEST_CANCELED',
    );
  });

  it('never passes on free text', () => {
    expect(authFailureReason({ code: 'has spaces and an@email.com' })).toBe(
      'unknown',
    );
    expect(authFailureReason(new TypeError('boom'))).toBe('error_TypeError');
    expect(authFailureReason(undefined)).toBe('unknown');
  });
});

describe('closedAuthBrowser', () => {
  it('is true for both platforms’ way of closing it, and nothing else', () => {
    expect(closedAuthBrowser({ type: 'cancel' })).toBe(true);
    expect(closedAuthBrowser({ type: 'dismiss' })).toBe(true);
    expect(closedAuthBrowser({ type: 'success' })).toBe(false);
    expect(closedAuthBrowser({ type: 'locked' })).toBe(false);
    expect(closedAuthBrowser(null)).toBe(false);
  });
});

describe('appleFailedInstantly', () => {
  const unknown = { code: 'ERR_REQUEST_UNKNOWN' };

  it('is true for an unknown failure too quick to have shown a prompt', () => {
    expect(appleFailedInstantly(unknown, 97)).toBe(true);
  });

  it('is false once the player has had time to close a prompt', () => {
    expect(appleFailedInstantly(unknown, 1000)).toBe(false);
  });

  it('is false for a cancelled sheet and other errors', () => {
    expect(appleFailedInstantly({ code: 'ERR_REQUEST_CANCELED' }, 97)).toBe(
      false,
    );
    expect(appleFailedInstantly(new Error('boom'), 97)).toBe(false);
    expect(appleFailedInstantly(undefined, 97)).toBe(false);
  });
});
