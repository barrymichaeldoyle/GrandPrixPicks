import { describe, expect, it } from 'vitest';

import {
  authLifecycleReducer,
  INITIAL_AUTH_LIFECYCLE,
  type AuthLifecycleAction,
  type AuthLifecycleState,
} from './authLifecycle';

const ALL_TRUE: AuthLifecycleState = {
  returningFromClerk: true,
  sessionMissedByServer: true,
  signedInViaModal: true,
  runtimeWarm: true,
  signInOpen: true,
  emailSaveOpen: true,
  signInPending: true,
};

function run(
  actions: AuthLifecycleAction[],
  from: AuthLifecycleState = INITIAL_AUTH_LIFECYCLE,
) {
  return actions.reduce(authLifecycleReducer, from);
}

describe('authLifecycleReducer', () => {
  it('starts with every flag down', () => {
    expect(Object.values(INITIAL_AUTH_LIFECYCLE).every((v) => !v)).toBe(true);
  });

  it.each([
    ['RETURNING_FROM_CLERK', 'returningFromClerk'],
    ['SESSION_MISSED_BY_SERVER', 'sessionMissedByServer'],
    ['SIGNED_IN_VIA_MODAL', 'signedInViaModal'],
    ['RUNTIME_WARMED', 'runtimeWarm'],
    ['SIGN_IN_PENDING', 'signInPending'],
    ['SIGN_IN_OPEN', 'signInOpen'],
    ['EMAIL_SAVE_OPEN', 'emailSaveOpen'],
  ] as const)('%s raises only %s', (type, key) => {
    expect(run([{ type }])).toEqual({ ...INITIAL_AUTH_LIFECYCLE, [key]: true });
  });

  it('SIGN_IN_OPENED clears only the pending flag', () => {
    expect(run([{ type: 'SIGN_IN_OPENED' }], ALL_TRUE)).toEqual({
      ...ALL_TRUE,
      signInPending: false,
    });
  });

  it('EMAIL_SAVE_CLOSE clears only the email save', () => {
    expect(run([{ type: 'EMAIL_SAVE_CLOSE' }], ALL_TRUE)).toEqual({
      ...ALL_TRUE,
      emailSaveOpen: false,
    });
  });

  it('SIGN_OUT_RESET drops everything except emailSaveOpen', () => {
    expect(run([{ type: 'SIGN_OUT_RESET' }], ALL_TRUE)).toEqual({
      ...INITIAL_AUTH_LIFECYCLE,
      emailSaveOpen: true,
    });
    expect(
      run([{ type: 'SIGN_OUT_RESET' }], { ...ALL_TRUE, emailSaveOpen: false }),
    ).toEqual(INITIAL_AUTH_LIFECYCLE);
  });

  it('returns the same object when nothing changes', () => {
    const warm = run([{ type: 'RUNTIME_WARMED' }]);
    expect(authLifecycleReducer(warm, { type: 'RUNTIME_WARMED' })).toBe(warm);
    expect(
      authLifecycleReducer(INITIAL_AUTH_LIFECYCLE, { type: 'SIGN_OUT_RESET' }),
    ).toBe(INITIAL_AUTH_LIFECYCLE);
    expect(
      authLifecycleReducer(INITIAL_AUTH_LIFECYCLE, { type: 'SIGN_IN_OPENED' }),
    ).toBe(INITIAL_AUTH_LIFECYCLE);
  });

  it('a request-sign-in sequence then sign-out leaves email save alone', () => {
    const opened = run([
      { type: 'EMAIL_SAVE_OPEN' },
      { type: 'RUNTIME_WARMED' },
      { type: 'SIGN_IN_PENDING' },
      { type: 'SIGN_IN_OPEN' },
      { type: 'SIGN_IN_OPENED' },
      { type: 'SIGNED_IN_VIA_MODAL' },
    ]);
    expect(opened).toEqual({
      ...INITIAL_AUTH_LIFECYCLE,
      emailSaveOpen: true,
      runtimeWarm: true,
      signInOpen: true,
      signedInViaModal: true,
    });
    expect(run([{ type: 'SIGN_OUT_RESET' }], opened)).toEqual({
      ...INITIAL_AUTH_LIFECYCLE,
      emailSaveOpen: true,
    });
  });
});
