import { isIP } from 'node:net';
import {
  AuthBridgeError,
  deriveAppwriteUserId,
  hashForLog,
  sanitizeDisplayName,
  verifyFirebaseIdToken,
  type JwksProvider,
} from './crypto.js';
import { checkRateLimit, type RateLimitStore } from './rateLimit.js';

export const MAX_AUTH_REQUEST_BODY_BYTES = 8 * 1024;
export const DEFAULT_TOKEN_LENGTH = 64;
export const DEFAULT_TOKEN_TTL_SECONDS = 300;
export const DEFAULT_IP_RATE_LIMIT_MAX = 20;
export const DEFAULT_IP_RATE_LIMIT_WINDOW_SECONDS = 60;
export const DEFAULT_UID_RATE_LIMIT_MAX = 10;
export const DEFAULT_UID_RATE_LIMIT_WINDOW_SECONDS = 3600;

export interface AppwriteShadowUser {
  $id: string;
  name?: string;
  prefs?: Record<string, unknown>;
}

export interface AppwriteCustomToken {
  $id: string;
  secret: string;
  userId: string;
}

export interface AuthUsersBackend {
  getUser(userId: string): Promise<AppwriteShadowUser | null>;
  createShadowUser(userId: string, name: string): Promise<AppwriteShadowUser>;
  updatePrefs(userId: string, prefs: { firebaseUid: string }): Promise<void>;
  createToken(userId: string, length: number, expireSeconds: number): Promise<AppwriteCustomToken>;
}

export interface FunctionRequest {
  method: string;
  headers: Record<string, string | undefined>;
  bodyRaw?: string;
}

export interface FunctionResponse {
  json: (data: unknown, status?: number, headers?: Record<string, string>) => unknown;
  empty?: () => unknown;
  send?: (body: string, status?: number, headers?: Record<string, string>) => unknown;
}

export interface FunctionContext {
  req: FunctionRequest;
  res: FunctionResponse;
  log: (message: string) => void;
  error: (message: string) => void;
}

export interface AuthBridgeDependencies {
  firebaseProjectId: string;
  allowedOrigins: readonly string[];
  jwksProvider: JwksProvider;
  users: AuthUsersBackend;
  rateLimitStore: RateLimitStore;
  requireEmailVerified?: boolean;
  tokenLength?: number;
  tokenTtlSeconds?: number;
  ipRateLimitMax?: number;
  ipRateLimitWindowSeconds?: number;
  uidRateLimitMax?: number;
  uidRateLimitWindowSeconds?: number;
  now?: () => number;
}

function getHeader(headers: Record<string, string | undefined>, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return value;
  }
  return undefined;
}

/**
 * Reads only Appwrite's documented, platform-injected client IP header.
 * Never trusts caller-supplied headers like `x-forwarded-for` or `x-real-ip`,
 * and returns null rather than collapsing missing values into a shared bucket.
 */
function extractTrustedClientIp(headers: Record<string, string | undefined>): string | null {
  const raw = getHeader(headers, 'x-appwrite-client-ip')?.trim();
  if (!raw || isIP(raw) === 0) return null;
  return raw;
}

function buildCorsHeaders(
  origin: string | undefined,
  allowedOrigins: readonly string[]
): Record<string, string> {
  const base: Record<string, string> = {
    Vary: 'Origin',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  if (origin && allowedOrigins.includes(origin)) {
    base['Access-Control-Allow-Origin'] = origin;
    base['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    base['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    base['Access-Control-Max-Age'] = '600';
  }
  return base;
}

function isAlreadyExistsError(err: unknown): boolean {
  const code = (err as { code?: number })?.code;
  return code === 409;
}

type ErrorCategory =
  | 'unauthorized_or_scope'
  | 'not_found'
  | 'conflict'
  | 'invalid_request_or_schema'
  | 'rate_limited_upstream'
  | 'upstream_unavailable'
  | 'unexpected_error';

const SAFE_IDENTIFIER_PATTERN = /^[A-Za-z0-9_]{1,64}$/;

function sanitizeHttpCode(err: unknown): number | null {
  const code = (err as { code?: unknown })?.code;
  if (typeof code === 'number' && Number.isInteger(code) && code >= 100 && code <= 599) {
    return code;
  }
  return null;
}

function sanitizeErrorType(err: unknown): string | null {
  const type = (err as { type?: unknown })?.type;
  if (typeof type === 'string' && SAFE_IDENTIFIER_PATTERN.test(type)) {
    return type;
  }
  return null;
}

function sanitizeErrorName(err: unknown): string {
  if (err instanceof Error && SAFE_IDENTIFIER_PATTERN.test(err.name)) {
    return err.name;
  }
  return 'unknown';
}

function classifyErrorCategory(err: unknown): ErrorCategory {
  const code = sanitizeHttpCode(err);
  const type = (sanitizeErrorType(err) ?? '').toLowerCase();

  if (code === 401 || code === 403 || type.includes('unauthorized') || type.includes('scope')) {
    return 'unauthorized_or_scope';
  }
  if (code === 404 || type.includes('not_found')) {
    return 'not_found';
  }
  if (code === 409 || type.includes('conflict') || type.includes('already_exists')) {
    return 'conflict';
  }
  if (code === 400 || type.includes('invalid') || type.includes('argument')) {
    return 'invalid_request_or_schema';
  }
  if (code === 429) {
    return 'rate_limited_upstream';
  }
  if ((code !== null && code >= 500) || (err instanceof Error && (err.name === 'TypeError' || err.name === 'AbortError' || err.name === 'FetchError'))) {
    return 'upstream_unavailable';
  }
  return 'unexpected_error';
}

function clampTokenTtl(value: number | undefined): number {
  const fallback = DEFAULT_TOKEN_TTL_SECONDS;
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(Math.max(Math.round(value), 60), 900);
}

export function createAuthBridgeHandler(deps: AuthBridgeDependencies) {
  const tokenLength = Math.min(Math.max(deps.tokenLength ?? DEFAULT_TOKEN_LENGTH, 32), 128);
  const tokenTtlSeconds = clampTokenTtl(deps.tokenTtlSeconds);
  const ipMax = deps.ipRateLimitMax ?? DEFAULT_IP_RATE_LIMIT_MAX;
  const ipWindow = deps.ipRateLimitWindowSeconds ?? DEFAULT_IP_RATE_LIMIT_WINDOW_SECONDS;
  const uidMax = deps.uidRateLimitMax ?? DEFAULT_UID_RATE_LIMIT_MAX;
  const uidWindow = deps.uidRateLimitWindowSeconds ?? DEFAULT_UID_RATE_LIMIT_WINDOW_SECONDS;
  const nowFn = deps.now ?? (() => Date.now());

  return async function handleAuthBridge({ req, res, log, error }: FunctionContext) {
    const method = (req.method || 'GET').toUpperCase();
    const origin = getHeader(req.headers, 'origin');
    const corsHeaders = buildCorsHeaders(origin, deps.allowedOrigins);

    if (origin && !deps.allowedOrigins.includes(origin)) {
      return res.json({ error: 'Origin not allowed.' }, 403, corsHeaders);
    }

    if (method === 'OPTIONS') {
      if (typeof res.send === 'function') {
        return res.send('', 204, corsHeaders);
      }
      return res.json({}, 204, corsHeaders);
    }

    if (method !== 'POST') {
      return res.json(
        { error: 'Method not allowed.' },
        405,
        { ...corsHeaders, Allow: 'POST, OPTIONS' }
      );
    }

    let stage = 'request.parse';

    try {
      const rawBody = typeof req.bodyRaw === 'string' ? req.bodyRaw : '';
      const rawBytes = Buffer.byteLength(rawBody, 'utf8');
      if (rawBytes > MAX_AUTH_REQUEST_BODY_BYTES) {
        return res.json({ error: 'Request payload is too large.' }, 413, corsHeaders);
      }

      if (rawBytes > 0) {
        const contentType = getHeader(req.headers, 'content-type') ?? '';
        if (!contentType.toLowerCase().includes('application/json')) {
          return res.json({ error: 'Content-Type must be application/json.' }, 415, corsHeaders);
        }
      }

      const authHeader = getHeader(req.headers, 'authorization') ?? '';
      const bearerMatch = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
      if (!bearerMatch) {
        return res.json({ error: 'Missing Bearer Firebase ID token.' }, 401, corsHeaders);
      }

      const nowMs = nowFn();
      const trustedClientIp = extractTrustedClientIp(req.headers);

      // Rate-limit by hashed trusted platform IP BEFORE JWKS fetches or Users API lookups.
      // If Appwrite did not provide a valid `x-appwrite-client-ip`, skip IP bucketing rather
      // than trusting spoofable headers or colliding unrelated callers in a shared bucket.
      if (trustedClientIp) {
        stage = 'rate_limit_ip.check';
        const ipLimit = await checkRateLimit({
          store: deps.rateLimitStore,
          kind: 'ip',
          identifier: trustedClientIp,
          scope: 'auth-bridge',
          maxRequests: ipMax,
          windowSeconds: ipWindow,
          nowMs,
          onStoreOp: (op) => {
            stage = `rate_limit_ip.${op}`;
          },
        });
        if (!ipLimit.allowed) {
          log(`auth-bridge ip rate limit hit ip=${hashForLog(trustedClientIp)}`);
          return res.json(
            { error: 'Too many authentication attempts. Please try again shortly.' },
            429,
            { ...corsHeaders, 'Retry-After': String(ipLimit.retryAfterSeconds) }
          );
        }
      } else {
        log('auth-bridge missing trusted client ip header; enforcing uid rate limit only');
      }

      stage = 'firebase_jwt.verify';
      const claims = await verifyFirebaseIdToken(bearerMatch[1], {
        projectId: deps.firebaseProjectId,
        jwksProvider: deps.jwksProvider,
        nowSeconds: Math.floor(nowMs / 1000),
        requireEmailVerified: deps.requireEmailVerified,
      });

      // Rate-limit by hashed Firebase UID to prevent token-minting churn.
      stage = 'rate_limit_uid.check';
      const uidLimit = await checkRateLimit({
        store: deps.rateLimitStore,
        kind: 'uid',
        identifier: claims.sub,
        scope: 'auth-bridge',
        maxRequests: uidMax,
        windowSeconds: uidWindow,
        nowMs,
        onStoreOp: (op) => {
          stage = `rate_limit_uid.${op}`;
        },
      });
      if (!uidLimit.allowed) {
        log(`auth-bridge uid rate limit hit uid=${hashForLog(claims.sub)}`);
        return res.json(
          { error: 'Too many session exchanges for this account. Please wait and retry.' },
          429,
          { ...corsHeaders, 'Retry-After': String(uidLimit.retryAfterSeconds) }
        );
      }

      const appwriteUserId = deriveAppwriteUserId(claims.sub);
      stage = 'users.get';
      let existingUser = await deps.users.getUser(appwriteUserId);

      if (!existingUser) {
        try {
          stage = 'users.create';
          await deps.users.createShadowUser(appwriteUserId, sanitizeDisplayName(claims.name));
          stage = 'users.update_prefs';
          await deps.users.updatePrefs(appwriteUserId, { firebaseUid: claims.sub });
          existingUser = { $id: appwriteUserId, prefs: { firebaseUid: claims.sub } };
        } catch (err) {
          if (!isAlreadyExistsError(err)) throw err;
          stage = 'users.get_after_conflict';
          existingUser = await deps.users.getUser(appwriteUserId);
        }
      }

      // Collision guard: never mint a token if prefs.firebaseUid is missing or differs.
      const boundFirebaseUid =
        existingUser && typeof existingUser.prefs?.firebaseUid === 'string'
          ? existingUser.prefs.firebaseUid
          : '';
      if (!existingUser || boundFirebaseUid !== claims.sub) {
        error(`auth-bridge collision/mismatch uid=${hashForLog(claims.sub)} aw=${hashForLog(appwriteUserId)}`);
        return res.json(
          { error: 'Account mapping conflict detected. Please contact support.' },
          409,
          corsHeaders
        );
      }

      stage = 'users.create_token';
      const token = await deps.users.createToken(appwriteUserId, tokenLength, tokenTtlSeconds);

      log(`auth-bridge token issued uid=${hashForLog(claims.sub)}`);
      return res.json(
        {
          tokenId: token.$id,
          secret: token.secret,
          expiresInSeconds: tokenTtlSeconds,
        },
        200,
        corsHeaders
      );
    } catch (err) {
      if (err instanceof AuthBridgeError) {
        log(`auth-bridge rejected stage=${stage} code=${err.code} status=${err.status}`);
        return res.json({ error: err.message, code: err.code }, err.status, corsHeaders);
      }
      error(
        JSON.stringify({
          event: 'auth_bridge_internal_error',
          operation: stage,
          category: classifyErrorCategory(err),
          upstreamStatus: sanitizeHttpCode(err),
          upstreamType: sanitizeErrorType(err),
          errorName: sanitizeErrorName(err),
        })
      );
      return res.json({ error: 'Authentication bridge failed.' }, 500, corsHeaders);
    }
  };
}
