import { createHash, createPublicKey, createVerify, type JsonWebKey } from 'node:crypto';

export const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export const MAX_FIREBASE_JWT_LENGTH = 4096;
const MIN_JWKS_CACHE_MS = 5 * 60 * 1000;
const DEFAULT_JWKS_CACHE_MS = 60 * 60 * 1000;
const MAX_JWKS_CACHE_MS = 24 * 60 * 60 * 1000;
const UNKNOWN_KID_REFETCH_COOLDOWN_MS = 30 * 1000;

export interface VerifiedFirebaseClaims {
  sub: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  auth_time: number;
  email_verified?: boolean;
  name?: string;
}

export class AuthBridgeError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AuthBridgeError';
    this.status = status;
    this.code = code;
  }
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/**
 * Deterministic, collision-resistant Appwrite user ID derived from Firebase UID.
 * Always 34 chars, starts with alphanumeric 'u', strictly [a-z0-9_].
 */
export function deriveAppwriteUserId(firebaseUid: string): string {
  const clean = firebaseUid.trim();
  if (!clean) {
    throw new AuthBridgeError(400, 'invalid_uid', 'Firebase UID must be a non-empty string.');
  }
  return `u_${sha256Hex(`thrifted-fb-uid-v1:${clean}`).slice(0, 32)}`;
}

export function hashRateLimitKey(kind: 'ip' | 'uid', value: string): string {
  return sha256Hex(`thrifted-rl-v1:${kind}:${value.trim()}`);
}

export function rateLimitRowIdFromKeyHash(keyHash: string): string {
  return `rl_${keyHash.slice(0, 32)}`;
}

export function hashForLog(value: string): string {
  return sha256Hex(`thrifted-log-v1:${value.trim()}`).slice(0, 12);
}

export function sanitizeDisplayName(name: unknown): string {
  if (typeof name !== 'string') return 'THRIFTED User';
  const cleaned = name
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 1) return 'THRIFTED User';
  return cleaned.slice(0, 128);
}

function decodeBase64UrlToBuffer(segment: string): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) {
    throw new AuthBridgeError(400, 'malformed_token', 'Token contains invalid base64url characters.');
  }
  return Buffer.from(segment, 'base64url');
}

function parseJsonSegment(segment: string, label: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(decodeBase64UrlToBuffer(segment).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Not an object');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new AuthBridgeError(400, 'malformed_token', `Token ${label} is not valid JSON.`);
  }
}

export interface JwkKeyEntry extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

export interface JwksProvider {
  getKey(kid: string): Promise<JwkKeyEntry | null>;
}

function parseCacheMaxAgeMs(cacheControlHeader: string | null): number {
  if (!cacheControlHeader) return DEFAULT_JWKS_CACHE_MS;
  const match = /max-age=(\d+)/i.exec(cacheControlHeader);
  if (!match) return DEFAULT_JWKS_CACHE_MS;
  const seconds = Number.parseInt(match[1], 10);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_JWKS_CACHE_MS;
  return Math.min(Math.max(seconds * 1000, MIN_JWKS_CACHE_MS), MAX_JWKS_CACHE_MS);
}

export function createGoogleJwksProvider(options?: {
  jwksUrl?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
}): JwksProvider {
  const jwksUrl = options?.jwksUrl ?? FIREBASE_JWKS_URL;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const nowFn = options?.now ?? (() => Date.now());

  let cachedKeys = new Map<string, JwkKeyEntry>();
  let cacheExpiresAt = 0;
  let lastFetchAt = 0;
  let inFlight: Promise<Map<string, JwkKeyEntry>> | null = null;

  const refreshKeys = async (): Promise<Map<string, JwkKeyEntry>> => {
    if (inFlight) return inFlight;

    inFlight = (async () => {
      let response: Response;
      try {
        response = await fetchImpl(jwksUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
      } catch {
        throw new AuthBridgeError(503, 'jwks_unavailable', 'Unable to verify token signing keys.');
      }
      if (!response.ok) {
        throw new AuthBridgeError(503, 'jwks_unavailable', 'Unable to verify token signing keys.');
      }
      let body: { keys?: unknown };
      try {
        body = (await response.json()) as { keys?: unknown };
      } catch {
        throw new AuthBridgeError(503, 'jwks_invalid', 'Signing key document is invalid.');
      }
      if (!body || !Array.isArray(body.keys)) {
        throw new AuthBridgeError(503, 'jwks_invalid', 'Signing key document is invalid.');
      }

      const nextMap = new Map<string, JwkKeyEntry>();
      for (const entry of body.keys) {
        if (
          entry &&
          typeof entry === 'object' &&
          typeof (entry as JwkKeyEntry).kid === 'string' &&
          (entry as JwkKeyEntry).kty === 'RSA'
        ) {
          nextMap.set((entry as JwkKeyEntry).kid!, entry as JwkKeyEntry);
        }
      }

      const now = nowFn();
      cachedKeys = nextMap;
      lastFetchAt = now;
      cacheExpiresAt = now + parseCacheMaxAgeMs(response.headers.get('cache-control'));
      return nextMap;
    })().finally(() => {
      inFlight = null;
    });

    return inFlight;
  };

  return {
    async getKey(kid: string): Promise<JwkKeyEntry | null> {
      const now = nowFn();
      if (cachedKeys.size > 0 && now < cacheExpiresAt) {
        const hit = cachedKeys.get(kid);
        if (hit) return hit;
        if (now - lastFetchAt < UNKNOWN_KID_REFETCH_COOLDOWN_MS) {
          return null;
        }
      }

      const refreshed = await refreshKeys();
      return refreshed.get(kid) ?? null;
    },
  };
}

export interface VerifyFirebaseTokenOptions {
  projectId: string;
  jwksProvider: JwksProvider;
  nowSeconds?: number;
  clockSkewSeconds?: number;
  requireEmailVerified?: boolean;
}

export async function verifyFirebaseIdToken(
  rawToken: string,
  options: VerifyFirebaseTokenOptions
): Promise<VerifiedFirebaseClaims> {
  if (typeof rawToken !== 'string') {
    throw new AuthBridgeError(401, 'missing_token', 'Authorization token is required.');
  }
  const token = rawToken.trim();
  if (!token || token.length > MAX_FIREBASE_JWT_LENGTH) {
    throw new AuthBridgeError(400, 'invalid_token_length', 'Authorization token format is invalid.');
  }

  const segments = token.split('.');
  if (segments.length !== 3 || segments.some((s) => s.length === 0)) {
    throw new AuthBridgeError(400, 'malformed_token', 'Authorization token must be a compact JWT.');
  }

  const [headerB64, payloadB64, signatureB64] = segments;
  const header = parseJsonSegment(headerB64, 'header');
  const payload = parseJsonSegment(payloadB64, 'payload');

  // Strictly pin RS256 to prevent 'none' or HMAC algorithm confusion attacks.
  if (header.alg !== 'RS256') {
    throw new AuthBridgeError(401, 'invalid_algorithm', 'Unsupported token signing algorithm.');
  }
  if (typeof header.kid !== 'string' || header.kid.trim().length === 0 || header.kid.length > 128) {
    throw new AuthBridgeError(401, 'missing_kid', 'Token key identifier is missing.');
  }

  const jwk = await options.jwksProvider.getKey(header.kid);
  if (!jwk) {
    throw new AuthBridgeError(401, 'unknown_kid', 'Token signing key is not recognized.');
  }

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = decodeBase64UrlToBuffer(signatureB64);

  let signatureValid = false;
  try {
    const publicKey = createPublicKey({ key: jwk, format: 'jwk' });
    const verifier = createVerify('RSA-SHA256');
    verifier.update(signingInput);
    verifier.end();
    signatureValid = verifier.verify(publicKey, signature);
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    throw new AuthBridgeError(401, 'invalid_signature', 'Token signature verification failed.');
  }

  const expectedIssuer = `https://securetoken.google.com/${options.projectId}`;
  if (payload.iss !== expectedIssuer) {
    throw new AuthBridgeError(401, 'invalid_issuer', 'Token issuer is invalid.');
  }
  if (payload.aud !== options.projectId) {
    throw new AuthBridgeError(401, 'invalid_audience', 'Token audience is invalid.');
  }

  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  if (!sub || sub.length > 128 || /[\u0000-\u001F\u007F]/.test(sub)) {
    throw new AuthBridgeError(401, 'invalid_subject', 'Token subject is invalid.');
  }

  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const skew = options.clockSkewSeconds ?? 30;

  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec - skew) {
    throw new AuthBridgeError(401, 'token_expired', 'Token has expired.');
  }
  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat > nowSec + skew) {
    throw new AuthBridgeError(401, 'invalid_iat', 'Token issued-at time is invalid.');
  }
  if (
    typeof payload.auth_time !== 'number' ||
    !Number.isFinite(payload.auth_time) ||
    payload.auth_time < 0 ||
    payload.auth_time > nowSec + skew
  ) {
    throw new AuthBridgeError(401, 'invalid_auth_time', 'Token authentication time is invalid.');
  }

  if (options.requireEmailVerified && payload.email_verified !== true) {
    throw new AuthBridgeError(403, 'email_not_verified', 'Please verify your email address before using messaging.');
  }

  return {
    sub,
    iss: payload.iss as string,
    aud: payload.aud as string,
    iat: payload.iat,
    exp: payload.exp,
    auth_time: payload.auth_time,
    email_verified: typeof payload.email_verified === 'boolean' ? payload.email_verified : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
  };
}
