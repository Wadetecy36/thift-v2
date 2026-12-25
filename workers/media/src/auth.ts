import { isSafeFirebaseUid } from './keys';
import { type VerifiedFirebaseToken, WorkerHttpError } from './types';

export const DEFAULT_FIREBASE_PROJECT_ID = 'thrifted-173b8';
export const GOOGLE_SECURETOKEN_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const MAX_TOKEN_BYTES = 8192;
const DEFAULT_JWKS_TTL_MS = 5 * 60 * 1000;
const MIN_JWKS_TTL_MS = 60 * 1000;
const MAX_JWKS_TTL_MS = 6 * 60 * 60 * 1000;
const UNKNOWN_KID_REFRESH_COOLDOWN_MS = 15 * 1000;
const CLOCK_SKEW_SECONDS = 60;

interface JwkEntry {
  kid?: unknown;
  kty?: unknown;
  alg?: unknown;
  use?: unknown;
  n?: unknown;
  e?: unknown;
}

interface JwksResponse {
  keys?: JwkEntry[];
}

interface JwtHeader {
  alg?: unknown;
  kid?: unknown;
  typ?: unknown;
}

interface JwtPayload {
  iss?: unknown;
  aud?: unknown;
  sub?: unknown;
  exp?: unknown;
  iat?: unknown;
  nbf?: unknown;
  auth_time?: unknown;
  email_verified?: unknown;
  firebase?: {
    sign_in_provider?: unknown;
  };
}

export function base64UrlToUint8Array(input: string): Uint8Array<ArrayBuffer> {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) {
    throw new WorkerHttpError({
      status: 401,
      code: 'invalid_token_encoding',
      message: 'Invalid authentication token.',
    });
  }

  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new WorkerHttpError({
      status: 401,
      code: 'invalid_token_encoding',
      message: 'Invalid authentication token.',
    });
  }

  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeJwtJsonPart<T>(segment: string): T {
  const bytes = base64UrlToUint8Array(segment);
  const text = new TextDecoder().decode(bytes);
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Token segment must be a JSON object.');
    }
    return parsed as T;
  } catch {
    throw new WorkerHttpError({
      status: 401,
      code: 'invalid_token_payload',
      message: 'Invalid authentication token.',
    });
  }
}

export function extractBearerToken(authorizationHeader: string | null): string {
  if (!authorizationHeader) {
    throw new WorkerHttpError({
      status: 401,
      code: 'missing_authorization',
      message: 'Authentication is required.',
    });
  }

  const match = /^\s*Bearer\s+([^\s]+)\s*$/i.exec(authorizationHeader);
  if (!match || !match[1]) {
    throw new WorkerHttpError({
      status: 401,
      code: 'invalid_authorization_header',
      message: 'Invalid authorization header.',
    });
  }

  const token = match[1];
  if (token.length > MAX_TOKEN_BYTES) {
    throw new WorkerHttpError({
      status: 401,
      code: 'token_too_large',
      message: 'Invalid authentication token.',
    });
  }

  return token;
}

function parseCacheControlMaxAgeMs(headerValue: string | null): number {
  if (!headerValue) return DEFAULT_JWKS_TTL_MS;
  const match = /max-age=(\d+)/i.exec(headerValue);
  if (!match || !match[1]) return DEFAULT_JWKS_TTL_MS;
  const seconds = Number.parseInt(match[1], 10);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_JWKS_TTL_MS;
  return Math.min(Math.max(seconds * 1000, MIN_JWKS_TTL_MS), MAX_JWKS_TTL_MS);
}

export interface FirebaseTokenVerifierOptions {
  jwksUrl?: string;
  fetchFn?: typeof fetch;
  nowMs?: () => number;
}

export function createFirebaseTokenVerifier(options: FirebaseTokenVerifierOptions = {}) {
  const jwksUrl = options.jwksUrl ?? GOOGLE_SECURETOKEN_JWKS_URL;
  const fetchImpl = options.fetchFn ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const nowMs = options.nowMs ?? (() => Date.now());

  let cachedKeys = new Map<string, CryptoKey>();
  let cacheExpiresAtMs = 0;
  let lastForceRefreshAtMs = 0;
  let inFlightRefresh: Promise<Map<string, CryptoKey>> | null = null;

  async function loadJwks(forceRefresh: boolean): Promise<Map<string, CryptoKey>> {
    const currentMs = nowMs();
    if (!forceRefresh && cachedKeys.size > 0 && currentMs < cacheExpiresAtMs) {
      return cachedKeys;
    }

    if (forceRefresh && currentMs - lastForceRefreshAtMs < UNKNOWN_KID_REFRESH_COOLDOWN_MS && cachedKeys.size > 0) {
      return cachedKeys;
    }

    if (inFlightRefresh) {
      return inFlightRefresh;
    }

    inFlightRefresh = (async () => {
      if (forceRefresh) {
        lastForceRefreshAtMs = nowMs();
      }

      let response: Response;
      try {
        response = await fetchImpl(jwksUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
      } catch {
        throw new WorkerHttpError({
          status: 503,
          code: 'auth_keys_unavailable',
          message: 'Authentication service is temporarily unavailable.',
        });
      }

      if (!response.ok) {
        throw new WorkerHttpError({
          status: 503,
          code: 'auth_keys_unavailable',
          message: 'Authentication service is temporarily unavailable.',
        });
      }

      let body: JwksResponse;
      try {
        body = (await response.json()) as JwksResponse;
      } catch {
        throw new WorkerHttpError({
          status: 503,
          code: 'auth_keys_invalid',
          message: 'Authentication service returned invalid key metadata.',
        });
      }

      const keysList = Array.isArray(body?.keys) ? body.keys : [];
      const nextMap = new Map<string, CryptoKey>();

      for (const jwk of keysList) {
        if (
          !jwk ||
          typeof jwk.kid !== 'string' ||
          !jwk.kid.trim() ||
          jwk.kty !== 'RSA' ||
          (jwk.alg !== undefined && jwk.alg !== 'RS256') ||
          typeof jwk.n !== 'string' ||
          typeof jwk.e !== 'string'
        ) {
          continue;
        }

        try {
          const imported = await crypto.subtle.importKey(
            'jwk',
            {
              kty: 'RSA',
              n: jwk.n,
              e: jwk.e,
              alg: 'RS256',
              ext: true,
            },
            {
              name: 'RSASSA-PKCS1-v1_5',
              hash: 'SHA-256',
            },
            false,
            ['verify']
          );
          nextMap.set(jwk.kid, imported);
        } catch {
          // Skip malformed key entries while preserving valid signing keys
        }
      }

      if (nextMap.size === 0) {
        throw new WorkerHttpError({
          status: 503,
          code: 'auth_keys_empty',
          message: 'Authentication keys are currently unavailable.',
        });
      }

      const ttlMs = parseCacheControlMaxAgeMs(response.headers.get('cache-control'));
      cachedKeys = nextMap;
      cacheExpiresAtMs = nowMs() + ttlMs;
      return nextMap;
    })();

    try {
      return await inFlightRefresh;
    } finally {
      inFlightRefresh = null;
    }
  }

  async function verifyIdToken(
    token: string,
    projectId = DEFAULT_FIREBASE_PROJECT_ID
  ): Promise<VerifiedFirebaseToken> {
    const cleanProjectId = projectId.trim();
    if (!cleanProjectId) {
      throw new WorkerHttpError({
        status: 500,
        code: 'server_misconfigured',
        message: 'Server authentication configuration is incomplete.',
      });
    }

    if (!token || token.length > MAX_TOKEN_BYTES) {
      throw new WorkerHttpError({
        status: 401,
        code: 'invalid_token',
        message: 'Invalid authentication token.',
      });
    }

    const parts = token.split('.');
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
      throw new WorkerHttpError({
        status: 401,
        code: 'malformed_token',
        message: 'Invalid authentication token.',
      });
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const header = decodeJwtJsonPart<JwtHeader>(encodedHeader);
    const payload = decodeJwtJsonPart<JwtPayload>(encodedPayload);

    if (header.alg !== 'RS256') {
      throw new WorkerHttpError({
        status: 401,
        code: 'unsupported_token_algorithm',
        message: 'Invalid authentication token algorithm.',
      });
    }

    if (header.typ !== undefined && header.typ !== 'JWT') {
      throw new WorkerHttpError({
        status: 401,
        code: 'invalid_token_type',
        message: 'Invalid authentication token type.',
      });
    }

    if (typeof header.kid !== 'string' || !header.kid.trim()) {
      throw new WorkerHttpError({
        status: 401,
        code: 'missing_key_id',
        message: 'Invalid authentication token.',
      });
    }

    const kid = header.kid.trim();
    let keys = await loadJwks(false);
    let verificationKey = keys.get(kid);
    if (!verificationKey) {
      keys = await loadJwks(true);
      verificationKey = keys.get(kid);
    }

    if (!verificationKey) {
      throw new WorkerHttpError({
        status: 401,
        code: 'unknown_signing_key',
        message: 'Authentication token key is not recognized.',
      });
    }

    const signatureBytes = base64UrlToUint8Array(encodedSignature);
    const signingInputBytes = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);

    let signatureValid = false;
    try {
      signatureValid = await crypto.subtle.verify(
        { name: 'RSASSA-PKCS1-v1_5' },
        verificationKey,
        signatureBytes,
        signingInputBytes
      );
    } catch {
      signatureValid = false;
    }

    if (!signatureValid) {
      throw new WorkerHttpError({
        status: 401,
        code: 'invalid_token_signature',
        message: 'Invalid authentication token.',
      });
    }

    const expectedIssuer = `https://securetoken.google.com/${cleanProjectId}`;
    if (payload.iss !== expectedIssuer) {
      throw new WorkerHttpError({
        status: 401,
        code: 'invalid_issuer',
        message: 'Authentication token issuer mismatch.',
      });
    }

    if (payload.aud !== cleanProjectId) {
      throw new WorkerHttpError({
        status: 401,
        code: 'invalid_audience',
        message: 'Authentication token audience mismatch.',
      });
    }

    if (typeof payload.sub !== 'string' || !isSafeFirebaseUid(payload.sub)) {
      throw new WorkerHttpError({
        status: 401,
        code: 'invalid_subject',
        message: 'Authentication token subject is missing or invalid.',
      });
    }

    const nowSeconds = Math.floor(nowMs() / 1000);

    if (
      typeof payload.exp !== 'number' ||
      !Number.isFinite(payload.exp) ||
      nowSeconds >= payload.exp
    ) {
      throw new WorkerHttpError({
        status: 401,
        code: 'token_expired',
        message: 'Your session has expired. Please sign in again.',
      });
    }

    if (
      typeof payload.iat !== 'number' ||
      !Number.isFinite(payload.iat) ||
      payload.iat > nowSeconds + CLOCK_SKEW_SECONDS
    ) {
      throw new WorkerHttpError({
        status: 401,
        code: 'invalid_issued_at',
        message: 'Authentication token timestamp is invalid.',
      });
    }

    if (
      payload.nbf !== undefined &&
      (typeof payload.nbf !== 'number' ||
        !Number.isFinite(payload.nbf) ||
        nowSeconds + CLOCK_SKEW_SECONDS < payload.nbf)
    ) {
      throw new WorkerHttpError({
        status: 401,
        code: 'token_not_active',
        message: 'Authentication token is not yet active.',
      });
    }

    if (
      payload.auth_time !== undefined &&
      (typeof payload.auth_time !== 'number' ||
        !Number.isFinite(payload.auth_time) ||
        payload.auth_time > nowSeconds + CLOCK_SKEW_SECONDS)
    ) {
      throw new WorkerHttpError({
        status: 401,
        code: 'invalid_auth_time',
        message: 'Authentication token timestamp is invalid.',
      });
    }

    return {
      uid: payload.sub,
      issuer: payload.iss,
      audience: payload.aud,
      expiresAt: payload.exp,
      issuedAt: payload.iat,
      rawToken: token,
      emailVerified:
        typeof payload.email_verified === 'boolean' ? payload.email_verified : undefined,
      signInProvider:
        typeof payload.firebase?.sign_in_provider === 'string'
          ? payload.firebase.sign_in_provider
          : undefined,
    };
  }

  return {
    verifyIdToken,
    clearCache() {
      cachedKeys = new Map();
      cacheExpiresAtMs = 0;
      lastForceRefreshAtMs = 0;
    },
  };
}
