import { hashRateLimitKey, rateLimitRowIdFromKeyHash } from './crypto.js';

export interface RateLimitRow {
  $id: string;
  keyHash: string;
  windowStart: string;
  requestCount: number;
  expiresAt: string;
}

export interface RateLimitStore {
  getRow(rowId: string): Promise<RateLimitRow | null>;
  createRow(rowId: string, data: Omit<RateLimitRow, '$id'>): Promise<RateLimitRow>;
  incrementRequestCount(rowId: string): Promise<RateLimitRow>;
  resetWindow(
    rowId: string,
    data: Pick<RateLimitRow, 'windowStart' | 'requestCount' | 'expiresAt'>
  ): Promise<RateLimitRow>;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function isNotFound(err: unknown): boolean {
  const candidate = err as { code?: number; type?: string };
  if (candidate?.code !== 404) return false;
  const type = typeof candidate.type === 'string' ? candidate.type.toLowerCase() : '';
  if (!type) return true;
  return type === 'row_not_found' || type === 'document_not_found';
}

function isConflict(err: unknown): boolean {
  const code = (err as { code?: number })?.code;
  return code === 409;
}

export type RateLimitStoreOp = 'get_row' | 'create_row' | 'reset_window' | 'increment_count';

/**
 * Fixed-window atomic rate limiter backed by Appwrite `rate_limits` table.
 * Only SHA-256 `keyHash` values are persisted; raw IP addresses and Firebase UIDs are never stored.
 */
export async function checkRateLimit(params: {
  store: RateLimitStore;
  kind: 'ip' | 'uid';
  identifier: string;
  scope: string;
  maxRequests: number;
  windowSeconds: number;
  nowMs?: number;
  onStoreOp?: (op: RateLimitStoreOp) => void;
}): Promise<RateLimitResult> {
  const nowMs = params.nowMs ?? Date.now();
  const windowMs = params.windowSeconds * 1000;
  const keyHash = hashRateLimitKey(params.kind, `${params.scope}:${params.identifier}`);
  const rowId = rateLimitRowIdFromKeyHash(keyHash);

  const windowStartIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + windowMs).toISOString();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    let existing: RateLimitRow | null = null;
    try {
      params.onStoreOp?.('get_row');
      existing = await params.store.getRow(rowId);
    } catch (err) {
      if (!isNotFound(err)) throw err;
    }

    if (!existing) {
      try {
        params.onStoreOp?.('create_row');
        await params.store.createRow(rowId, {
          keyHash,
          windowStart: windowStartIso,
          requestCount: 1,
          expiresAt: expiresAtIso,
        });
        return {
          allowed: true,
          remaining: Math.max(0, params.maxRequests - 1),
          retryAfterSeconds: 0,
        };
      } catch (err) {
        if (isConflict(err)) continue;
        throw err;
      }
    }

    const expiresMs = Date.parse(existing.expiresAt);
    if (!Number.isFinite(expiresMs) || nowMs >= expiresMs) {
      params.onStoreOp?.('reset_window');
      const updated = await params.store.resetWindow(rowId, {
        windowStart: windowStartIso,
        requestCount: 1,
        expiresAt: expiresAtIso,
      });
      return {
        allowed: updated.requestCount <= params.maxRequests,
        remaining: Math.max(0, params.maxRequests - updated.requestCount),
        retryAfterSeconds: updated.requestCount <= params.maxRequests ? 0 : params.windowSeconds,
      };
    }

    if (existing.requestCount >= params.maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((expiresMs - nowMs) / 1000)),
      };
    }

    params.onStoreOp?.('increment_count');
    const incremented = await params.store.incrementRequestCount(rowId);
    if (incremented.requestCount > params.maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((expiresMs - nowMs) / 1000)),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, params.maxRequests - incremented.requestCount),
      retryAfterSeconds: 0,
    };
  }

  return { allowed: false, remaining: 0, retryAfterSeconds: 5 };
}
