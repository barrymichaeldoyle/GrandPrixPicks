import { createClerkClient, verifyToken } from '@clerk/backend';

type AuthSessionClaims = {
  iss?: unknown;
  sub?: unknown;
};

type AuthenticatedClerkIdentity = {
  userId: string;
  subject: string;
  tokenIdentifier: string;
};

/**
 * `CLERK_JWT_KEY` as a PEM Clerk can parse, or undefined so Clerk fetches the
 * instance's JWKS with the secret key instead (one call, cached per isolate).
 *
 * The production value did not parse: every verification failed with
 * "Invalid RSA key in JSON Web Key; missing or invalid Modulus parameter",
 * which silently broke the dashboard's server render as the viewer (October
 * 2026) and anything else verifying a session here. A key pasted into a
 * dashboard often arrives with literal `\n` for its line breaks, and Clerk
 * strips real newlines only, so those are repaired; anything that is still
 * not a PEM public key is ignored rather than trusted.
 */
export function clerkJwtKey(
  raw: string | undefined = process.env.CLERK_JWT_KEY,
): string | undefined {
  const key = raw?.trim().replace(/\\n/g, '\n');
  if (
    !key ||
    !key.startsWith('-----BEGIN PUBLIC KEY-----') ||
    !key.endsWith('-----END PUBLIC KEY-----')
  ) {
    return undefined;
  }
  return key;
}

function getClerkServerClient() {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    throw new Error('Missing CLERK_SECRET_KEY');
  }
  const jwtKey = clerkJwtKey();

  return createClerkClient({
    secretKey,
    ...(jwtKey && { jwtKey }),
    ...(process.env.VITE_CLERK_PUBLISHABLE_KEY && {
      publishableKey: process.env.VITE_CLERK_PUBLISHABLE_KEY,
    }),
  });
}

function parseCookieHeader(header: string | null): Map<string, string> {
  const cookies = new Map<string, string>();
  if (!header) {
    return cookies;
  }
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) {
      continue;
    }
    const name = part.slice(0, eq).trim();
    if (name) {
      cookies.set(name, part.slice(eq + 1).trim());
    }
  }
  return cookies;
}

/**
 * Clerk suffixes its cookies with the first 8 base64url chars of the SHA-1 of
 * the publishable key (`__client_uat_<suffix>`), so one origin can host several
 * instances at once. Mirrors `getCookieSuffix` in `@clerk/shared`, which is not
 * re-exported from `@clerk/backend`.
 *
 * Web Crypto only, so this stays edge-safe on the Cloudflare worker.
 */
async function computeClerkCookieSuffix(publishableKey: string) {
  const digest = await crypto.subtle.digest(
    'SHA-1',
    new TextEncoder().encode(publishableKey),
  );
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .slice(0, 8);
}

let cookieSuffixPromise: Promise<string | null> | null = null;

function getClerkCookieSuffix(): Promise<string | null> {
  cookieSuffixPromise ??= (async () => {
    const publishableKey = process.env.VITE_CLERK_PUBLISHABLE_KEY;
    return publishableKey
      ? await computeClerkCookieSuffix(publishableKey)
      : null;
  })();
  return cookieSuffixPromise;
}

/**
 * Reads Clerk's `__client_uat` cookie — the durable, non-httpOnly "is there a
 * session" signal the client SDK keeps in sync (`0` = signed out, a positive
 * timestamp = signed in). Unlike {@link getAuthenticatedClerkIdentity}, this
 * needs no JWT validation or handshake, so it stays correct even when the
 * short-lived `__session` token is stale (e.g. a mobile tab resumed after the
 * token expired) — which is exactly when validating the token would wrongly
 * report signed-out and flash the signed-in UI.
 *
 * Only *this* instance's cookie counts. A browser that has visited the app
 * under another Clerk instance keeps that instance's `__client_uat_<suffix>`
 * cookie forever, and it never returns to `0` because no SDK on the page owns
 * it any more. Trusting any suffix made those stale cookies pin SSR to
 * "signed in" for a genuinely signed-out visitor, who then got the signed-in
 * dashboard against a Convex client with no identity.
 *
 * The unsuffixed cookie is the pre-suffix Clerk format, so it only counts when
 * this instance has no suffixed cookie on the request.
 */
/**
 * The `__client_uat` cookie name this instance actually writes, resolved
 * server-side so a browser-side reader does not have to hash the publishable
 * key before first paint.
 *
 * Null when the key is unset, in which case only the unsuffixed pre-suffix
 * cookie name applies — the same fallback {@link isClerkSessionPresent} uses.
 */
export async function getClerkSessionCookieName(): Promise<string | null> {
  const suffix = await getClerkCookieSuffix();
  return suffix ? `__client_uat_${suffix}` : null;
}

export async function isClerkSessionPresent(
  request: Request,
): Promise<boolean> {
  const cookies = parseCookieHeader(request.headers.get('cookie'));
  const suffix = await getClerkCookieSuffix();

  const suffixed = suffix ? cookies.get(`__client_uat_${suffix}`) : undefined;
  const value = suffixed ?? cookies.get('__client_uat');

  return Boolean(value) && value !== '0';
}

/**
 * The Clerk session JWT for a request, or null when there is not one.
 *
 * This is the token Convex itself verifies — Clerk is the OIDC provider in
 * `auth.config.ts` — so handing it to a `ConvexHttpClient` lets an SSR render
 * read as the viewer, with no extra call to Clerk and no new dependency.
 *
 * Deliberately *not* validated here. Convex validates it, and it is the only
 * party that has to: a token this function wrongly accepts buys nothing,
 * because Convex rejects it and the caller falls back to client fetching.
 * Validating locally would mean a JWKS fetch on the render path to reach the
 * same answer more slowly.
 *
 * Same suffix rule as {@link isClerkSessionPresent}: only this instance's
 * cookie counts, because a browser that has visited another Clerk instance
 * keeps that instance's cookie indefinitely.
 */
async function getClerkSessionToken(request: Request): Promise<string | null> {
  const cookies = parseCookieHeader(request.headers.get('cookie'));
  const suffix = await getClerkCookieSuffix();

  const suffixed = suffix ? cookies.get(`__session_${suffix}`) : undefined;
  return suffixed ?? cookies.get('__session') ?? null;
}

/**
 * How long after a session token expires its signature still vouches for the
 * session id inside it. Clerk's default inactivity limit is 7 days, and a
 * session ended before then fails the mint below anyway.
 */
const STALE_SESSION_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * How long after it expires a session token is taken at its word for one
 * read, with no call to Clerk at all (`getDashboardViewerCredential`). Far
 * shorter than the grace above because nothing checks that the session still
 * exists: a session revoked at Clerk can have its own dashboard rendered until
 * this runs out. Older than this, the mint below asks Clerk as before.
 */
const TRUSTED_STALE_SESSION_MS = 24 * 60 * 60 * 1000;
/** A token this close to expiry would expire on the way to Convex. */
const EXPIRY_MARGIN_MS = 10_000;

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    const payload: unknown = JSON.parse(json);
    return typeof payload === 'object' && payload !== null
      ? (payload as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function decodeJwtHeaderKid(token: string): string | null {
  const header = token.split('.')[0];
  if (!header) {
    return null;
  }
  try {
    const base64 = header.replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    const parsed: unknown = JSON.parse(json);
    const kid =
      typeof parsed === 'object' && parsed !== null
        ? (parsed as { kid?: unknown }).kid
        : undefined;
    return typeof kid === 'string' && kid ? kid : null;
  } catch {
    return null;
  }
}

/**
 * Verifying against Clerk's JWKS (no local key) looks the signing key up by
 * the token's `kid` before it checks anything else, and a `kid` this isolate
 * has not seen costs a Backend API call. Anyone can send a cookie with a new
 * random `kid` on every request, and a cookie also bypasses the edge cache, so
 * without a limit a signed-out request could be turned into a Clerk API call
 * each time, spending the rate limit real sign-ins and checkout depend on.
 *
 * A `kid` that has verified once is free from then on. Unseen ones share a
 * small per-isolate budget, which is plenty for Clerk rotating its key.
 */
const verifiedKids = new Set<string>();
const UNSEEN_KID_BUDGET = 5;
const UNSEEN_KID_WINDOW_MS = 60_000;
let unseenKidWindowStartedAt = 0;
let unseenKidAttempts = 0;

export function allowRemoteVerify(
  kid: string | null,
  now: number = Date.now(),
): boolean {
  if (!kid) {
    return false;
  }
  if (verifiedKids.has(kid)) {
    return true;
  }
  if (now - unseenKidWindowStartedAt > UNSEEN_KID_WINDOW_MS) {
    unseenKidWindowStartedAt = now;
    unseenKidAttempts = 0;
  }
  unseenKidAttempts += 1;
  return unseenKidAttempts <= UNSEEN_KID_BUDGET;
}

export function rememberVerifiedKid(kid: string | null) {
  if (kid) {
    verifiedKids.add(kid);
  }
}

/** For tests: forget every `kid` and reset the budget. */
export function resetRemoteVerifyBudget() {
  verifiedKids.clear();
  unseenKidWindowStartedAt = 0;
  unseenKidAttempts = 0;
}

function sessionTokenExpiresAt(token: string): number | null {
  const exp = decodeJwtPayload(token)?.exp;
  return typeof exp === 'number' ? exp * 1000 : null;
}

/**
 * A session token Convex will accept right now: the cookie's own when it is
 * still live, otherwise a fresh one minted for the same session.
 *
 * The `__session` cookie is a ~60-second JWT that Clerk's client SDK refreshes
 * only while a tab is open, so on a phone tab resumed later it is nearly
 * always expired. Until October 2026 that meant the signed-in dashboard
 * server-rendered as a skeleton behind the "Loading your dashboard" curtain,
 * and the player waited for the auth runtime, a token and the Convex
 * subscriptions: a median LCP of 4.5 s on mobile against 1.2 s for a visitor
 * with no account.
 *
 * The expired token still proves which session it belonged to: its signature
 * is verified (`verifyToken`, with the expiry tolerated), and only then is
 * the session id trusted for one Backend API call that mints a new token.
 * A session that has since ended or been revoked fails that call. Every
 * failure returns null, which is the skeleton the page rendered before.
 */
export async function getFreshClerkSessionToken(
  request: Request,
  /** Told why no token came back, as `stage` or `stage: error message`. */
  onFailure?: (reason: string) => void,
  /** Told when the cookie's token was stale and a new one is being minted. */
  onMint?: () => void,
): Promise<string | null> {
  const token = await getClerkSessionToken(request);
  if (!token) {
    onFailure?.('no_cookie');
    return null;
  }
  const expiresAt = sessionTokenExpiresAt(token);
  if (expiresAt === null) {
    onFailure?.('unreadable_cookie');
    return null;
  }
  if (expiresAt - Date.now() > EXPIRY_MARGIN_MS) {
    return token;
  }
  onMint?.();
  return mintSessionToken(token, onFailure);
}

type MintFailureLog = (stage: string, error?: unknown) => void;

function mintFailureLog(onFailure?: (reason: string) => void): MintFailureLog {
  return (stage, error) => {
    const reason = describeMintFailure(stage, error);
    console.warn('[auth] session token mint failed', reason);
    onFailure?.(reason);
  };
}

/**
 * The claims of an expired session token whose signature still checks out, or
 * null. Expiry is the only thing tolerated, and only for
 * `STALE_SESSION_GRACE_MS`.
 */
async function verifyStaleSessionToken(
  expiredToken: string,
  logMintFailure: MintFailureLog,
) {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    logMintFailure('no_secret_key');
    return null;
  }
  // The `verifyToken` exported from `@clerk/backend` is the legacy wrapper:
  // it resolves to the payload itself and throws on a bad token. Reading
  // `.data` off it, as this did until October 2026, found no session id on
  // any token, so the mint never ran once in production.
  const jwtKey = clerkJwtKey();
  function verify(key: string | undefined) {
    return verifyToken(expiredToken, {
      secretKey,
      ...(key && { jwtKey: key }),
      clockSkewInMs: STALE_SESSION_GRACE_MS,
    });
  }
  const kid = decodeJwtHeaderKid(expiredToken);
  try {
    if (!jwtKey && !allowRemoteVerify(kid)) {
      logMintFailure('remote_verify_budget');
      return null;
    }
    const payload = await verify(jwtKey);
    if (!jwtKey) {
      rememberVerifiedKid(kid);
    }
    return payload;
  } catch (error) {
    if (!jwtKey) {
      logMintFailure('verify', error);
      return null;
    }
    // A PEM that parses can still be another instance's key, so a rejection
    // with the local key gets one try against Clerk's own JWKS.
    if (!allowRemoteVerify(kid)) {
      logMintFailure('remote_verify_budget');
      return null;
    }
    try {
      const payload = await verify(undefined);
      rememberVerifiedKid(kid);
      return payload;
    } catch (retryError) {
      logMintFailure('verify', retryError);
      return null;
    }
  }
}

async function mintForSession(
  sid: unknown,
  logMintFailure: MintFailureLog,
): Promise<string | null> {
  if (typeof sid !== 'string' || !sid) {
    logMintFailure('no_sid');
    return null;
  }
  try {
    const minted = await getClerkServerClient().sessions.getToken(sid);
    if (!minted.jwt) {
      logMintFailure('empty_jwt');
    }
    return minted.jwt || null;
  } catch (error) {
    // Expected for a session that has ended since the cookie was written.
    logMintFailure('get_token', error);
    return null;
  }
}

async function mintSessionToken(
  expiredToken: string,
  onFailure?: (reason: string) => void,
): Promise<string | null> {
  const logMintFailure = mintFailureLog(onFailure);
  const payload = await verifyStaleSessionToken(expiredToken, logMintFailure);
  if (!payload) {
    return null;
  }
  return mintForSession(payload.sid, logMintFailure);
}

/**
 * How the dashboard's server render may ask Convex for this viewer's data.
 *
 * - `token`: a session token Convex accepts as it is.
 * - `verified`: the cookie's token has expired, but recently, and its
 *   signature holds. The caller reads with the server key instead
 *   (`home.getDashboardPageDataForServer`), and can call `mint` for a real
 *   token if that read fails.
 */
export type DashboardViewerCredential =
  | { kind: 'token'; token: string }
  | {
      kind: 'verified';
      issuer: string;
      subject: string;
      mint: () => Promise<string | null>;
    };

/**
 * `getFreshClerkSessionToken` without the call to Clerk, where that is safe.
 *
 * The mint was the slowest stage of a signed-in render: on every one of 26
 * loads read on 2026-12-01 the cookie had expired, and minting took 0.9 s at
 * the median, half the server's time. The expired token already says who the
 * player is and its signature proves Clerk wrote it, so within
 * `TRUSTED_STALE_SESSION_MS` of its expiry that is enough to read the
 * player's own dashboard.
 *
 * Only when the server key is configured. Without `DASHBOARD_SSR_KEY` this is
 * exactly `getFreshClerkSessionToken`.
 */
export async function getDashboardViewerCredential(
  request: Request,
  onFailure?: (reason: string) => void,
  onMint?: () => void,
  /** Told how long ago a stale cookie token expired, in milliseconds. */
  onStale?: (expiredForMs: number) => void,
): Promise<DashboardViewerCredential | null> {
  const token = await getClerkSessionToken(request);
  if (!token) {
    onFailure?.('no_cookie');
    return null;
  }
  const expiresAt = sessionTokenExpiresAt(token);
  if (expiresAt === null) {
    onFailure?.('unreadable_cookie');
    return null;
  }
  if (expiresAt - Date.now() > EXPIRY_MARGIN_MS) {
    return { kind: 'token', token };
  }

  const logMintFailure = mintFailureLog(onFailure);
  const payload = await verifyStaleSessionToken(token, logMintFailure);
  if (!payload) {
    return null;
  }
  async function mint() {
    onMint?.();
    return mintForSession(payload?.sid, logMintFailure);
  }

  // `exp` is read again from the verified claims, not from the unverified
  // decode above, before it decides anything.
  const verifiedExpiresAt =
    typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  if (verifiedExpiresAt !== null) {
    onStale?.(Date.now() - verifiedExpiresAt);
  }
  const recentlyExpired =
    verifiedExpiresAt !== null &&
    Date.now() - verifiedExpiresAt <= TRUSTED_STALE_SESSION_MS;
  const { iss, sub } = payload;
  if (
    process.env.DASHBOARD_SSR_KEY &&
    recentlyExpired &&
    typeof iss === 'string' &&
    iss &&
    typeof sub === 'string' &&
    sub
  ) {
    return { kind: 'verified', issuer: iss, subject: sub, mint };
  }

  const minted = await mint();
  return minted ? { kind: 'token', token: minted } : null;
}

/**
 * Every failure above returns null and the page falls back to the client, so
 * nothing else would say why the dashboard still rendered as a skeleton.
 * Server-side Sentry does not run on Pages (`instrument.server.mjs` is loaded
 * only by the Node start script). The stage and the error, never the token.
 */
function describeMintFailure(stage: string, error?: unknown): string {
  if (error === undefined) {
    return stage;
  }
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : String((error as { message?: unknown }).message ?? error);
  return `${stage}: ${message}`.slice(0, 200);
}

export function buildConvexTokenIdentifier(params: {
  issuer?: string | null;
  subject?: string | null;
}): string | null {
  if (!params.issuer || !params.subject) {
    return null;
  }

  return `${params.issuer}|${params.subject}`;
}

/**
 * Resolves the authenticated Clerk userId for a request in Nitro route handlers.
 */
export async function getAuthenticatedClerkIdentity(
  request: Request,
): Promise<AuthenticatedClerkIdentity | null> {
  const requestState = await getClerkServerClient().authenticateRequest(
    request,
    {
      acceptsToken: 'session_token',
    },
  );

  const auth = requestState.toAuth();
  if (!auth?.userId) {
    return null;
  }

  const sessionClaims = auth.sessionClaims as AuthSessionClaims | null;
  const subject =
    typeof sessionClaims?.sub === 'string' ? sessionClaims.sub : auth.userId;
  const tokenIdentifier =
    buildConvexTokenIdentifier({
      issuer: typeof sessionClaims?.iss === 'string' ? sessionClaims.iss : null,
      subject,
    }) ?? subject;

  return {
    userId: auth.userId,
    subject,
    tokenIdentifier,
  };
}
