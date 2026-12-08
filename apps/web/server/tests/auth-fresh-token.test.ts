import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const clerk = vi.hoisted(() => ({
  verifyToken: vi.fn(),
  getToken: vi.fn(),
}));

vi.mock('@clerk/backend', () => ({
  verifyToken: clerk.verifyToken,
  createClerkClient: () => ({ sessions: { getToken: clerk.getToken } }),
}));

function encode(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function jwtWith(payload: Record<string, unknown>) {
  return `${encode({ alg: 'RS256', kid: 'k' })}.${encode(payload)}.sig`;
}

function requestWith(sessionToken: string | null) {
  return new Request('https://grandprixpicks.com/', {
    headers: sessionToken ? { cookie: `__session=${sessionToken}` } : {},
  });
}

describe('getFreshClerkSessionToken', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-21T10:00:00Z'));
    vi.stubEnv('CLERK_SECRET_KEY', 'sk_test_fresh');
    vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', '');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('returns the cookie token untouched while it is live', async () => {
    const { getFreshClerkSessionToken } = await import('../lib/auth');
    const live = jwtWith({ sid: 'sess_1', exp: Date.now() / 1000 + 50 });

    expect(await getFreshClerkSessionToken(requestWith(live))).toBe(live);
    expect(clerk.verifyToken).not.toHaveBeenCalled();
    expect(clerk.getToken).not.toHaveBeenCalled();
  });

  it('says when it mints, and only then', async () => {
    const { getFreshClerkSessionToken } = await import('../lib/auth');
    const live = jwtWith({ sid: 'sess_1', exp: Date.now() / 1000 + 50 });
    const expired = jwtWith({ sid: 'sess_1', exp: Date.now() / 1000 - 3600 });
    clerk.verifyToken.mockResolvedValue({ sid: 'sess_1' });
    clerk.getToken.mockResolvedValue({ jwt: 'fresh.jwt.value' });
    const onMint = vi.fn();

    await getFreshClerkSessionToken(requestWith(live), undefined, onMint);
    expect(onMint).not.toHaveBeenCalled();

    await getFreshClerkSessionToken(requestWith(expired), undefined, onMint);
    expect(onMint).toHaveBeenCalledTimes(1);
  });

  it('mints a new token for the session an expired cookie belonged to', async () => {
    const { getFreshClerkSessionToken } = await import('../lib/auth');
    const expired = jwtWith({ sid: 'sess_1', exp: Date.now() / 1000 - 3600 });
    clerk.verifyToken.mockResolvedValue({ sid: 'sess_1' });
    clerk.getToken.mockResolvedValue({ jwt: 'fresh.jwt.value' });

    expect(await getFreshClerkSessionToken(requestWith(expired))).toBe(
      'fresh.jwt.value',
    );
    expect(clerk.verifyToken).toHaveBeenCalledWith(
      expired,
      expect.objectContaining({
        secretKey: 'sk_test_fresh',
        clockSkewInMs: 7 * 24 * 60 * 60 * 1000,
      }),
    );
    expect(clerk.getToken).toHaveBeenCalledWith('sess_1');
  });

  it('treats a token about to expire as expired', async () => {
    const { getFreshClerkSessionToken } = await import('../lib/auth');
    const nearlyOut = jwtWith({ sid: 'sess_1', exp: Date.now() / 1000 + 5 });
    clerk.verifyToken.mockResolvedValue({ sid: 'sess_1' });
    clerk.getToken.mockResolvedValue({ jwt: 'fresh.jwt.value' });

    expect(await getFreshClerkSessionToken(requestWith(nearlyOut))).toBe(
      'fresh.jwt.value',
    );
  });

  it('never trusts a session id from a token whose signature fails', async () => {
    const { getFreshClerkSessionToken } = await import('../lib/auth');
    const forged = jwtWith({ sid: 'sess_victim', exp: Date.now() / 1000 - 60 });
    clerk.verifyToken.mockRejectedValue(new Error('signature invalid'));

    expect(await getFreshClerkSessionToken(requestWith(forged))).toBeNull();
    expect(clerk.getToken).not.toHaveBeenCalled();
  });

  it('retries against the JWKS when a local key rejects the token', async () => {
    vi.stubEnv(
      'CLERK_JWT_KEY',
      '-----BEGIN PUBLIC KEY-----\\nMIIB\\n-----END PUBLIC KEY-----',
    );
    const { getFreshClerkSessionToken } = await import('../lib/auth');
    const expired = jwtWith({ sid: 'sess_1', exp: Date.now() / 1000 - 60 });
    clerk.verifyToken
      .mockRejectedValueOnce(new Error('Invalid RSA key'))
      .mockResolvedValueOnce({ sid: 'sess_1' });
    clerk.getToken.mockResolvedValue({ jwt: 'fresh.jwt.value' });

    expect(await getFreshClerkSessionToken(requestWith(expired))).toBe(
      'fresh.jwt.value',
    );
    expect(clerk.verifyToken).toHaveBeenNthCalledWith(
      1,
      expired,
      expect.objectContaining({
        jwtKey: '-----BEGIN PUBLIC KEY-----\nMIIB\n-----END PUBLIC KEY-----',
      }),
    );
    expect(clerk.verifyToken.mock.calls[1]?.[1]).not.toHaveProperty('jwtKey');
  });

  it('falls back to null when the session has ended or Clerk is down', async () => {
    const { getFreshClerkSessionToken } = await import('../lib/auth');
    const expired = jwtWith({ sid: 'sess_1', exp: Date.now() / 1000 - 60 });
    clerk.verifyToken.mockResolvedValue({ sid: 'sess_1' });
    clerk.getToken.mockRejectedValue(new Error('Session not found'));

    expect(await getFreshClerkSessionToken(requestWith(expired))).toBeNull();
  });

  it('returns null without a cookie or with one that is not a JWT', async () => {
    const { getFreshClerkSessionToken } = await import('../lib/auth');

    expect(await getFreshClerkSessionToken(requestWith(null))).toBeNull();
    expect(await getFreshClerkSessionToken(requestWith('garbage'))).toBeNull();
    expect(clerk.verifyToken).not.toHaveBeenCalled();
  });
});

describe('getDashboardViewerCredential', () => {
  const ISSUER = 'https://clerk.grandprixpicks.com';

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    vi.stubEnv('CLERK_SECRET_KEY', 'sk_test_fresh');
    vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', '');
    vi.stubEnv('DASHBOARD_SSR_KEY', 'server-key');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  function expiredFor(secondsAgo: number) {
    const claims = {
      sid: 'sess_1',
      sub: 'user_1',
      iss: ISSUER,
      exp: Date.now() / 1000 - secondsAgo,
    };
    clerk.verifyToken.mockResolvedValue(claims);
    return jwtWith(claims);
  }

  it('hands back a live cookie token without verifying anything', async () => {
    const { getDashboardViewerCredential } = await import('../lib/auth');
    const live = jwtWith({ sid: 'sess_1', exp: Date.now() / 1000 + 50 });

    expect(await getDashboardViewerCredential(requestWith(live))).toEqual({
      kind: 'token',
      token: live,
    });
    expect(clerk.verifyToken).not.toHaveBeenCalled();
  });

  it('vouches for a recently expired token without calling Clerk', async () => {
    const { getDashboardViewerCredential } = await import('../lib/auth');
    const onMint = vi.fn();

    const credential = await getDashboardViewerCredential(
      requestWith(expiredFor(3600)),
      undefined,
      onMint,
    );

    expect(credential).toMatchObject({
      kind: 'verified',
      issuer: ISSUER,
      subject: 'user_1',
    });
    expect(clerk.getToken).not.toHaveBeenCalled();
    expect(onMint).not.toHaveBeenCalled();
  });

  it('can still mint when the server-keyed read fails', async () => {
    const { getDashboardViewerCredential } = await import('../lib/auth');
    clerk.getToken.mockResolvedValue({ jwt: 'fresh.jwt.value' });
    const onMint = vi.fn();

    const credential = await getDashboardViewerCredential(
      requestWith(expiredFor(3600)),
      undefined,
      onMint,
    );
    if (credential?.kind !== 'verified') {
      throw new Error('expected a verified credential');
    }

    expect(await credential.mint()).toBe('fresh.jwt.value');
    expect(clerk.getToken).toHaveBeenCalledWith('sess_1');
    expect(onMint).toHaveBeenCalledTimes(1);
  });

  it('asks Clerk once the token expired more than 7 days ago', async () => {
    const { getDashboardViewerCredential } = await import('../lib/auth');
    clerk.getToken.mockResolvedValue({ jwt: 'fresh.jwt.value' });
    const onStale = vi.fn();

    expect(
      await getDashboardViewerCredential(
        requestWith(expiredFor(7 * 24 * 60 * 60 + 60)),
        undefined,
        undefined,
        onStale,
      ),
    ).toEqual({ kind: 'token', token: 'fresh.jwt.value' });
    expect(clerk.getToken).toHaveBeenCalledWith('sess_1');
    // How stale it was is reported, so a mint can be told from a missing key.
    expect(onStale).toHaveBeenCalledWith((7 * 24 * 60 * 60 + 60) * 1000);
  });

  it('mints as before while no server key is configured', async () => {
    vi.stubEnv('DASHBOARD_SSR_KEY', '');
    const { getDashboardViewerCredential } = await import('../lib/auth');
    clerk.getToken.mockResolvedValue({ jwt: 'fresh.jwt.value' });

    expect(
      await getDashboardViewerCredential(requestWith(expiredFor(3600))),
    ).toEqual({ kind: 'token', token: 'fresh.jwt.value' });
  });

  it('never vouches for a token whose signature fails', async () => {
    const { getDashboardViewerCredential } = await import('../lib/auth');
    const forged = jwtWith({
      sid: 'sess_victim',
      sub: 'user_victim',
      iss: ISSUER,
      exp: Date.now() / 1000 - 60,
    });
    clerk.verifyToken.mockRejectedValue(new Error('signature invalid'));

    expect(await getDashboardViewerCredential(requestWith(forged))).toBeNull();
    expect(clerk.getToken).not.toHaveBeenCalled();
  });

  it('takes the expiry from the verified claims, not the cookie as sent', async () => {
    const { getDashboardViewerCredential } = await import('../lib/auth');
    clerk.getToken.mockResolvedValue({ jwt: 'fresh.jwt.value' });
    const cookie = jwtWith({ sid: 'sess_1', exp: Date.now() / 1000 - 60 });
    clerk.verifyToken.mockResolvedValue({
      sid: 'sess_1',
      sub: 'user_1',
      iss: ISSUER,
      exp: Date.now() / 1000 - 8 * 24 * 60 * 60,
    });

    expect(await getDashboardViewerCredential(requestWith(cookie))).toEqual({
      kind: 'token',
      token: 'fresh.jwt.value',
    });
  });
});
