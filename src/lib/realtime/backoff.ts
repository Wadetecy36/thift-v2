export interface BackoffOptions {
  /** Initial retry delay in milliseconds (default: 2000ms). */
  baseDelayMs?: number;
  /** Maximum retry delay cap in milliseconds (default: 60000ms). */
  maxDelayMs?: number;
  /** Exponential multiplier per attempt (default: 2). */
  factor?: number;
  /** Fractional jitter applied to prevent thundering herds (default: 0.2). */
  jitterRatio?: number;
  /** Optional deterministic random source in [0, 1) for tests. */
  random?: () => number;
}

export function computeBackoffDelayMs(
  attempt: number,
  options: BackoffOptions = {}
): number {
  const baseDelayMs = Math.max(100, options.baseDelayMs ?? 2000);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 60_000);
  const factor = Math.max(1, options.factor ?? 2);
  const jitterRatio = Math.min(Math.max(options.jitterRatio ?? 0.2, 0), 0.5);
  const randomFn = options.random ?? Math.random;

  const safeAttempt = Math.max(0, Math.trunc(attempt));
  const rawDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(factor, safeAttempt));
  if (jitterRatio === 0) {
    return Math.round(rawDelay);
  }
  const offset = (randomFn() * 2 - 1) * jitterRatio * rawDelay;
  return Math.max(baseDelayMs, Math.min(maxDelayMs, Math.round(rawDelay + offset)));
}

export interface PollingSchedulerLike {
  setTimeout(callback: () => void, delayMs: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface RealtimePollingControllerOptions extends BackoffOptions {
  onPoll: () => Promise<void> | void;
  onTickScheduled?: (attempt: number, delayMs: number) => void;
  isPageVisible?: () => boolean;
  isOnline?: () => boolean;
  scheduler?: PollingSchedulerLike;
}

export interface RealtimePollingController {
  /** Updates whether fallback polling is needed. Stops immediately when healthy. */
  setHealthy(healthy: boolean): void;
  /** Resets backoff attempt counter and restarts if currently degraded. */
  resetBackoff(): void;
  /** Returns true when fallback polling is currently active (i.e., unhealthy). */
  isPollingActive(): boolean;
  /** Current retry attempt count (0 when healthy/reset). */
  getAttempt(): number;
  /** Stops all timers and prevents further executions. */
  stop(): void;
}

const defaultScheduler: PollingSchedulerLike = {
  setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * Exponential-backoff fallback polling controller.
 * - Guarantees ZERO polling timers while `healthy === true`.
 * - Backs off exponentially with jitter when Realtime is degraded or disconnected.
 * - Skips redundant background requests when the tab is hidden or browser is offline.
 */
export function createRealtimePollingController(
  options: RealtimePollingControllerOptions
): RealtimePollingController {
  const scheduler = options.scheduler ?? defaultScheduler;
  const isPageVisible =
    options.isPageVisible ??
    (() => typeof document === 'undefined' || document.visibilityState === 'visible');
  const isOnline =
    options.isOnline ??
    (() => typeof navigator === 'undefined' || navigator.onLine !== false);

  let healthy = true;
  let stopped = false;
  let attempt = 0;
  let timerHandle: unknown = null;

  const clearScheduled = () => {
    if (timerHandle !== null) {
      scheduler.clearTimeout(timerHandle);
      timerHandle = null;
    }
  };

  const scheduleNext = () => {
    if (stopped || healthy) return;
    clearScheduled();

    const delayMs = computeBackoffDelayMs(attempt, options);
    options.onTickScheduled?.(attempt, delayMs);

    timerHandle = scheduler.setTimeout(() => {
      timerHandle = null;
      if (stopped || healthy) return;

      if (isPageVisible() && isOnline()) {
        attempt += 1;
        void Promise.resolve(options.onPoll()).finally(() => {
          if (!stopped && !healthy) {
            scheduleNext();
          }
        });
        return;
      }

      // When hidden or offline, keep waiting without escalating aggressively or issuing requests.
      scheduleNext();
    }, delayMs);
  };

  return {
    setHealthy(nextHealthy: boolean) {
      if (stopped) return;
      if (nextHealthy) {
        healthy = true;
        attempt = 0;
        clearScheduled();
        return;
      }
      if (!healthy && timerHandle !== null) {
        return;
      }
      healthy = false;
      scheduleNext();
    },

    resetBackoff() {
      attempt = 0;
      if (!stopped && !healthy) {
        scheduleNext();
      }
    },

    isPollingActive: () => !stopped && !healthy,
    getAttempt: () => attempt,

    stop() {
      stopped = true;
      healthy = true;
      attempt = 0;
      clearScheduled();
    },
  };
}
