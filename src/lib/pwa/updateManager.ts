import { logMessagingDiagnostic } from '../diagnostics/messaging';

export type PWAUpdateStatus = 'idle' | 'offline_ready' | 'update_available' | 'updating';

export interface PWAUpdateState {
  status: PWAUpdateStatus;
  updateAvailable: boolean;
  offlineReady: boolean;
  isUpdating: boolean;
  dismissed: boolean;
  waitingWorkerState: string | null;
  error: string | null;
}

export interface ServiceWorkerLike {
  state?: string;
  scriptURL?: string;
  postMessage(message: unknown): void;
  addEventListener?(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener?(type: string, listener: EventListenerOrEventListenerObject): void;
}

export interface ServiceWorkerRegistrationLike {
  installing: ServiceWorkerLike | null;
  waiting: ServiceWorkerLike | null;
  active?: ServiceWorkerLike | null;
  update(): Promise<void>;
  addEventListener?(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener?(type: string, listener: EventListenerOrEventListenerObject): void;
}

export interface ServiceWorkerContainerLike {
  controller: ServiceWorkerLike | null;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface WindowEventsLike {
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  setInterval(handler: () => void, timeout: number): number;
  clearInterval(id: number): void;
}

export interface DocumentEventsLike {
  visibilityState?: string;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

export interface PWAUpdateManagerDependencies {
  serviceWorker?: ServiceWorkerContainerLike | null;
  storage?: StorageLike | null;
  reload?: () => void;
  now?: () => number;
  isOnline?: () => boolean;
  windowRef?: WindowEventsLike | null;
  documentRef?: DocumentEventsLike | null;
  reloadLoopCooldownMs?: number;
  updateCheckThrottleMs?: number;
  updateCheckIntervalMs?: number;
}

export const PWA_RELOAD_GUARD_KEY = 'thrifted_pwa_last_reload_at';
export const DEFAULT_RELOAD_LOOP_COOLDOWN_MS = 10_000;
export const DEFAULT_UPDATE_CHECK_THROTTLE_MS = 60_000;
export const DEFAULT_UPDATE_CHECK_INTERVAL_MS = 5 * 60_000;

function readStorageTimestamp(storage: StorageLike | null | undefined): number | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PWA_RELOAD_GUARD_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStorageTimestamp(storage: StorageLike | null | undefined, ts: number): void {
  if (!storage) return;
  try {
    storage.setItem(PWA_RELOAD_GUARD_KEY, String(ts));
  } catch {
    // Ignore storage quota or private-mode restrictions; in-memory lock still protects this session.
  }
}

export function createPWAUpdateManager(deps: PWAUpdateManagerDependencies = {}) {
  const swContainer =
    deps.serviceWorker !== undefined
      ? deps.serviceWorker
      : typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? (navigator.serviceWorker as unknown as ServiceWorkerContainerLike)
        : null;
  const storage =
    deps.storage !== undefined
      ? deps.storage
      : typeof window !== 'undefined'
        ? (() => {
            try {
              return window.sessionStorage;
            } catch {
              return null;
            }
          })()
        : null;
  const reloadFn =
    deps.reload ??
    (() => {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    });
  const nowFn = deps.now ?? (() => Date.now());
  const isOnlineFn =
    deps.isOnline ??
    (() =>
      typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : true);
  const winRef =
    deps.windowRef !== undefined
      ? deps.windowRef
      : typeof window !== 'undefined'
        ? (window as unknown as WindowEventsLike)
        : null;
  const docRef =
    deps.documentRef !== undefined
      ? deps.documentRef
      : typeof document !== 'undefined'
        ? (document as unknown as DocumentEventsLike)
        : null;

  const reloadLoopCooldownMs = deps.reloadLoopCooldownMs ?? DEFAULT_RELOAD_LOOP_COOLDOWN_MS;
  const updateCheckThrottleMs = deps.updateCheckThrottleMs ?? DEFAULT_UPDATE_CHECK_THROTTLE_MS;
  const updateCheckIntervalMs = deps.updateCheckIntervalMs ?? DEFAULT_UPDATE_CHECK_INTERVAL_MS;

  let state: PWAUpdateState = {
    status: 'idle',
    updateAvailable: false,
    offlineReady: false,
    isUpdating: false,
    dismissed: false,
    waitingWorkerState: null,
    error: null,
  };

  const listeners = new Set<(next: PWAUpdateState) => void>();
  let registrationRef: ServiceWorkerRegistrationLike | null = null;
  let updateTriggerFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
  let knownController = Boolean(swContainer?.controller);
  let initialControllerRef: ServiceWorkerLike | null = swContainer?.controller ?? null;
  let userTriggeredUpdate = false;
  let hasTriggeredReload = false;
  let lastUpdateCheckAtMs = 0;
  let bindingsActive = false;
  let pollIntervalId: number | null = null;

  const trackedRegistrations = new WeakSet<ServiceWorkerRegistrationLike>();
  const trackedWorkers = new WeakSet<ServiceWorkerLike>();

  const emit = () => {
    const snapshot = { ...state };
    listeners.forEach((listener) => listener(snapshot));
  };

  const updateState = (patch: Partial<PWAUpdateState>) => {
    state = { ...state, ...patch };
    emit();
  };

  const inspectWaitingWorker = (
    reg?: ServiceWorkerRegistrationLike | null,
    options?: { resetDismissed?: boolean }
  ) => {
    const targetReg = reg ?? registrationRef;
    const waiting = targetReg?.waiting ?? null;
    if (!waiting) return false;

    const controllerExists = Boolean(swContainer?.controller) || knownController;
    if (!controllerExists) {
      return false;
    }

    const alreadyDetected =
      state.updateAvailable && state.waitingWorkerState === (waiting.state ?? 'installed');
    if (!alreadyDetected) {
      logMessagingDiagnostic('pwa.sw.waiting_detected', {
        waitingState: waiting.state ?? 'installed',
        hasController: controllerExists,
      });
    }

    updateState({
      status: state.isUpdating ? 'updating' : 'update_available',
      updateAvailable: true,
      dismissed: options?.resetDismissed
        ? false
        : state.updateAvailable
          ? state.dismissed
          : false,
      waitingWorkerState: waiting.state ?? 'installed',
      error: null,
    });
    return true;
  };

  const watchInstallingWorker = (
    worker: ServiceWorkerLike | null | undefined,
    reg: ServiceWorkerRegistrationLike
  ) => {
    if (!worker || trackedWorkers.has(worker) || !worker.addEventListener) return;
    trackedWorkers.add(worker);
    const onStateChange = () => {
      if (worker.state === 'installed' && (Boolean(swContainer?.controller) || knownController)) {
        inspectWaitingWorker(reg);
      }
    };
    worker.addEventListener('statechange', onStateChange);
  };

  const attachRegistrationListeners = (reg: ServiceWorkerRegistrationLike) => {
    registrationRef = reg;
    if (trackedRegistrations.has(reg)) return;
    trackedRegistrations.add(reg);

    if (reg.installing) {
      watchInstallingWorker(reg.installing, reg);
    }

    if (reg.addEventListener) {
      reg.addEventListener('updatefound', () => {
        logMessagingDiagnostic('pwa.sw.update_found');
        watchInstallingWorker(reg.installing, reg);
      });
    }
  };

  const attemptGuardedReload = (reason: string): boolean => {
    if (hasTriggeredReload) {
      logMessagingDiagnostic('pwa.sw.reload_duplicate_skipped', { reason });
      return false;
    }

    const now = nowFn();
    const lastReloadAt = readStorageTimestamp(storage);
    if (lastReloadAt !== null && now - lastReloadAt < reloadLoopCooldownMs) {
      logMessagingDiagnostic('pwa.sw.reload_loop_prevented', {
        reason,
        elapsedMs: now - lastReloadAt,
        cooldownMs: reloadLoopCooldownMs,
      });
      userTriggeredUpdate = false;
      updateState({
        status: state.updateAvailable ? 'update_available' : 'idle',
        isUpdating: false,
        error: 'Update activated. Please refresh the page to finish loading the latest version.',
      });
      return false;
    }

    hasTriggeredReload = true;
    writeStorageTimestamp(storage, now);
    logMessagingDiagnostic('pwa.sw.reloading', { reason });
    reloadFn();
    return true;
  };

  const handleControllerChange = (source = 'controllerchange'): boolean => {
    const controller = swContainer?.controller ?? null;
    logMessagingDiagnostic('pwa.sw.controllerchange', {
      source,
      knownController,
      userTriggeredUpdate,
      hasController: Boolean(controller),
    });

    if (!knownController && !userTriggeredUpdate) {
      // First-ever SW claim on an uncontrolled page: initial assets came straight from the network.
      knownController = Boolean(controller);
      initialControllerRef = controller;
      logMessagingDiagnostic('pwa.sw.initial_claim_no_reload');
      return false;
    }

    knownController = true;
    return attemptGuardedReload(source);
  };

  const checkForUpdates = async (force = false): Promise<void> => {
    if (!registrationRef || state.isUpdating) return;
    if (!isOnlineFn()) return;

    const now = nowFn();
    if (!force && lastUpdateCheckAtMs > 0 && now - lastUpdateCheckAtMs < updateCheckThrottleMs) {
      return;
    }
    lastUpdateCheckAtMs = now;

    try {
      await registrationRef.update();
      inspectWaitingWorker(registrationRef);
    } catch (err) {
      logMessagingDiagnostic('pwa.sw.update_check_error', {
        errorName: err instanceof Error ? err.name : 'unknown',
      });
    }
  };

  const bindControllerChangeListener = () => {
    if (!swContainer || bindingsActive) return;
    bindingsActive = true;

    const onControllerChange = () => {
      handleControllerChange('controllerchange');
    };
    const onVisibilityOrOnline = () => {
      if (docRef?.visibilityState === 'hidden') return;
      void checkForUpdates(false);
    };

    swContainer.addEventListener('controllerchange', onControllerChange);
    winRef?.addEventListener('online', onVisibilityOrOnline);
    docRef?.addEventListener('visibilitychange', onVisibilityOrOnline);
    if (winRef && updateCheckIntervalMs > 0) {
      pollIntervalId = winRef.setInterval(() => {
        if (docRef?.visibilityState === 'hidden') return;
        void checkForUpdates(false);
      }, updateCheckIntervalMs);
    }

    disposeHandlers = () => {
      bindingsActive = false;
      swContainer.removeEventListener('controllerchange', onControllerChange);
      winRef?.removeEventListener('online', onVisibilityOrOnline);
      docRef?.removeEventListener('visibilitychange', onVisibilityOrOnline);
      if (pollIntervalId !== null) {
        winRef?.clearInterval(pollIntervalId);
        pollIntervalId = null;
      }
    };
  };

  let disposeHandlers: (() => void) | null = null;

  return {
    getState(): PWAUpdateState {
      return { ...state };
    },

    subscribe(listener: (next: PWAUpdateState) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    setUpdateTrigger(fn: (reloadPage?: boolean) => Promise<void>) {
      updateTriggerFn = fn;
    },

    bindLifecycleListeners() {
      bindControllerChangeListener();
    },

    handleRegistered(registration: ServiceWorkerRegistrationLike | undefined) {
      bindControllerChangeListener();
      if (!registration) {
        logMessagingDiagnostic('pwa.sw.registered_empty');
        return;
      }

      attachRegistrationListeners(registration);
      logMessagingDiagnostic('pwa.sw.registered', {
        hasInstalling: Boolean(registration.installing),
        hasWaiting: Boolean(registration.waiting),
        hasActive: Boolean(registration.active),
        hasController: Boolean(swContainer?.controller),
      });

      inspectWaitingWorker(registration);
      void checkForUpdates(true);
    },

    handleNeedRefresh() {
      logMessagingDiagnostic('pwa.sw.need_refresh', {
        hasWaiting: Boolean(registrationRef?.waiting),
        hasController: Boolean(swContainer?.controller),
      });
      if (registrationRef && inspectWaitingWorker(registrationRef, { resetDismissed: true })) {
        return;
      }
      updateState({
        status: state.isUpdating ? 'updating' : 'update_available',
        updateAvailable: true,
        dismissed: false,
        waitingWorkerState: registrationRef?.waiting?.state ?? 'installed',
        error: null,
      });
    },

    handleNeedReload() {
      return handleControllerChange('workbox_controlling');
    },

    handleOfflineReady() {
      logMessagingDiagnostic('pwa.sw.offline_ready');
      updateState({
        status: state.updateAvailable ? state.status : 'offline_ready',
        offlineReady: true,
      });
    },

    handleRegisterError(error: unknown) {
      logMessagingDiagnostic('pwa.sw.register_error', {
        errorName: error instanceof Error ? error.name : 'unknown',
      });
    },

    handleControllerChange,

    async applyUpdate(): Promise<boolean> {
      const waiting = registrationRef?.waiting ?? null;

      // If another tab already activated the waiting worker and swapped our controller, reload safely.
      if (
        !waiting &&
        swContainer?.controller &&
        initialControllerRef &&
        swContainer.controller !== initialControllerRef
      ) {
        return handleControllerChange('controller_already_updated');
      }

      userTriggeredUpdate = true;
      updateState({
        status: 'updating',
        isUpdating: true,
        dismissed: false,
        error: null,
      });

      logMessagingDiagnostic('pwa.sw.activate_requested', {
        hasWaiting: Boolean(waiting),
        hasUpdateTrigger: Boolean(updateTriggerFn),
      });

      try {
        if (waiting) {
          waiting.postMessage({ type: 'SKIP_WAITING' });
          return true;
        }
        if (updateTriggerFn) {
          await updateTriggerFn(false);
          return true;
        }
        if (registrationRef) {
          await registrationRef.update();
          const refreshedWaiting = registrationRef.waiting;
          if (refreshedWaiting) {
            refreshedWaiting.postMessage({ type: 'SKIP_WAITING' });
            return true;
          }
        }
      } catch (err) {
        logMessagingDiagnostic('pwa.sw.activate_error', {
          errorName: err instanceof Error ? err.name : 'unknown',
        });
        userTriggeredUpdate = false;
        updateState({
          status: state.updateAvailable ? 'update_available' : 'idle',
          isUpdating: false,
          error: 'Could not apply the update automatically. Please refresh the page.',
        });
        return false;
      }

      userTriggeredUpdate = false;
      updateState({
        status: 'idle',
        updateAvailable: false,
        isUpdating: false,
        waitingWorkerState: null,
      });
      return false;
    },

    dismissUpdate() {
      if (state.isUpdating) return;
      updateState({ dismissed: true });
    },

    manualReloadFallback() {
      hasTriggeredReload = false;
      reloadFn();
    },

    checkForUpdates,

    dispose() {
      disposeHandlers?.();
      disposeHandlers = null;
    },
  };
}

export const pwaUpdateManager = createPWAUpdateManager();
