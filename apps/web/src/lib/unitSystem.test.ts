import { describe, expect, it } from 'vitest';

import {
  preferredLanguage,
  readUnitSystemCookie,
  resolveServerUnitSystem,
} from './unitSystem';

describe('preferredLanguage', () => {
  it('takes the highest-weighted range, the first on a tie', () => {
    expect(preferredLanguage('en-GB,en-US;q=0.9,en;q=0.8')).toBe('en-GB');
    expect(preferredLanguage('de;q=0.5, en-US;q=0.9')).toBe('en-US');
    expect(preferredLanguage('fr-FR, en-US')).toBe('fr-FR');
  });

  it('is null with nothing usable', () => {
    expect(preferredLanguage(null)).toBeNull();
    expect(preferredLanguage('')).toBeNull();
    expect(preferredLanguage('*')).toBeNull();
  });
});

describe('readUnitSystemCookie', () => {
  it('reads a stored system and ignores anything else', () => {
    expect(readUnitSystemCookie('a=1; gpp_units=uk; b=2')).toBe('uk');
    expect(readUnitSystemCookie('gpp_units=imperial')).toBeNull();
    expect(readUnitSystemCookie('xgpp_units=us')).toBeNull();
    expect(readUnitSystemCookie(undefined)).toBeNull();
  });
});

describe('resolveServerUnitSystem', () => {
  it('keeps every signed-out render on metric, whatever the request says', () => {
    expect(
      resolveServerUnitSystem({
        isSignedIn: false,
        cookieHeader: 'gpp_units=us',
        acceptLanguage: 'en-US',
      }),
    ).toBe('metric');
  });

  it('prefers the cookie, then the browser language, when signed in', () => {
    expect(
      resolveServerUnitSystem({
        isSignedIn: true,
        cookieHeader: 'gpp_units=metric',
        acceptLanguage: 'en-US',
      }),
    ).toBe('metric');
    expect(
      resolveServerUnitSystem({
        isSignedIn: true,
        cookieHeader: '',
        acceptLanguage: 'en-GB,en;q=0.9',
      }),
    ).toBe('uk');
    expect(
      resolveServerUnitSystem({
        isSignedIn: true,
        cookieHeader: null,
        acceptLanguage: null,
      }),
    ).toBe('metric');
  });
});
