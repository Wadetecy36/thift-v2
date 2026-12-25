import { type RateLimitBindingLike, type WorkerEnv, WorkerHttpError } from './types';

export interface RateLimitPolicy {
  limit: number;
  windowSeconds: number;
}

export const DEFAULT_RATE_LIMITS = {
  ipPreAuth: { limit: 120, windowSeconds: 60 },
  userWrite: { limit: 20, windowSeconds: 60 },
  ipRead: { limit: 180, windowSeconds: 60 },
} as const satisfies Record<string, RateLimitPolicy>;

interface WindowBucket {
  count: number;
  resetAtMs: number;
}

export interface RateLimiter {
  enforce(params: {
    key: string;
    policy: RateLimitPolicy;
    binding?: RateLimitBindingLike;
  }): Promise<void>;
  reset(): void;
}

const MAX_TRACKED_BUCKETS = 5000;

export function createRateLimiter(nowMs: () => number = () => Date.now()): RateLimiter {
  const buckets = new Map<string, WindowBucket>();

  function pruneExpired(currentMs: number) {
    if (buckets.size < MAX_TRACKED_BUCKETS) return;
    for (const [k, entry] of buckets.entries()) {
      if (currentMs >= entry.resetAtMs) {
        buckets.delete(k);
      }
      if (buckets.size < MAX_TRACKED_BUCKETS / 2) break;
    }
    if (buckets.size >= MAX_TRACKED_BUCKETS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) {
        buckets.delete(oldestKey);
      }
    }
  }

  return {
    async enforce({ key, policy, binding }) {
      if (binding) {
        try {
          const outcome = await binding.limit({ key });
          if (!outcome.success) {
            throw new WorkerHttpError({
              status: 429,
              code: 'rate_limit_exceeded',
              message: 'Too many media requests. Please wait a moment and try again.',
              headers: { 'Retry-After': String(policy.windowSeconds) },
            });
          }
          return;
        } catch (err) {
          if (err instanceof WorkerHttpError) throw err;
          // Fall through to isolate sliding-window check if binding call fails transiently
        }
      }

      const currentMs = nowMs();
      const windowMs = policy.windowSeconds * 1000;
      const existing = buckets.get(key);

      if (!existing || currentMs >= existing.resetAtMs) {
        pruneExpired(currentMs);
        buckets.set(key, { count: 1, resetAtMs: currentMs + windowMs });
        return;
      }

      if (existing.count >= policy.limit) {
        const retryAfter = Math.max(1, Math.ceil((existing.resetAtMs - currentMs) / 1000));
        throw new WorkerHttpError({
          status: 429,
          code: 'rate_limit_exceeded',
          message: 'Too many media requests. Please wait a moment and try again.',
          headers: { 'Retry-After': String(retryAfter) },
        });
      }

      existing.count += 1;
    },

    reset() {
      buckets.clear();
    },
  };
}

export function getClientIpAddress(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const forwarded = request.headers.get('x-forwarded-for')?.split(',', 1)[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);

  return 'unknown-ip';
}

export async function enforcePreAuthIpLimit(
  limiter: RateLimiter,
  request: Request,
  env: Pick<WorkerEnv, 'MEDIA_RATE_LIMITER'>,
  bucketName: 'read' | 'write'
): Promise<void> {
  const ip = getClientIpAddress(request);
  const policy =
    bucketName === 'read' ? DEFAULT_RATE_LIMITS.ipRead : DEFAULT_RATE_LIMITS.ipPreAuth;
  await limiter.enforce({
    key: `ip:${bucketName}:${ip}`,
    policy,
    binding: env.MEDIA_RATE_LIMITER,
  });
}

export async function enforceUserWriteLimit(
  limiter: RateLimiter,
  uid: string,
  env: Pick<WorkerEnv, 'MEDIA_RATE_LIMITER'>
): Promise<void> {
  await limiter.enforce({
    key: `uid:write:${uid}`,
    policy: DEFAULT_RATE_LIMITS.userWrite,
    binding: env.MEDIA_RATE_LIMITER,
  });
}
