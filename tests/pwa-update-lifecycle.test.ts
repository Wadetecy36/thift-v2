import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  createPWAUpdateManager,
  PWA_RELOAD_GUARD_KEY,
  type DocumentEventsLike,
  type ServiceWorkerContainerLike,
  type ServiceWorkerLike,
  type ServiceWorkerRegistrationLike,
  type StorageLike,
  type WindowEventsLike,
} from '../src/lib/pwa/updateManager';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key) {
      return map.get(key) ?? null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
  };
}

function createFakeEventTarget<T extends object>(base: T) {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  return {
    ...base,
    addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(listener);
    },
    removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
      listeners.get(type)?.delete(listener);
    },
    emit(type: string, event?: unknown) {
      listeners.get(type)?.forEach((listener) => {
        if (typeof listener === 'function') {
          listener(event as Event);
        } else {
          listener.handleEvent(event as Event);
        }
      });
    },
    listenerCount(type: string) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

function createFakeWorker(initialState = 'installed'): ServiceWorkerLike & {
  postedMessages: unknown[];
  setState: (next: string) => void;
} {
  const target = createFakeEventTarget({
    state: initialState,
    scriptURL: '/sw.js',
    postedMessages: [] as unknown[],
    postMessage(msg: unknown) {
      target.postedMessages.push(msg);
    },
    setState(next: string) {
      target.state = next;
      target.emit('statechange', { target });
    },
  });
  return target;
}

test('detects an already-waiting service worker, activates via SKIP_WAITING, and reloads once on controllerchange', async () => {
  const activeWorker = createFakeWorker('activated');
  const waitingWorker = createFakeWorker('installed');

  const swContainer = createFakeEventTarget({
    controller: activeWorker,
  }) as unknown as ServiceWorkerContainerLike & {
    controller: ServiceWorkerLike | null;
    emit: (type: string) => void;
  };

  let updateChecks = 0;
  const reg = createFakeEventTarget({
    installing: null as ServiceWorkerLike | null,
    waiting: waitingWorker,
    active: activeWorker,
    async update() {
      updateChecks += 1;
    },
  }) as unknown as ServiceWorkerRegistrationLike & { emit: (type: string) => void };

  let reloads = 0;
  const storage = createMemoryStorage();
  const manager = createPWAUpdateManager({
    serviceWorker: swContainer,
    storage,
    reload: () => {
      reloads += 1;
    },
    now: () => 1_700_000_000_000,
    windowRef: null,
    documentRef: null,
  });

  manager.handleRegistered(reg);

  assert.equal(updateChecks, 1);
  assert.equal(manager.getState().updateAvailable, true);
  assert.equal(manager.getState().status, 'update_available');

  const applied = await manager.applyUpdate();
  assert.equal(applied, true);
  assert.equal(manager.getState().isUpdating, true);
  assert.deepEqual(waitingWorker.postedMessages, [{ type: 'SKIP_WAITING' }]);
  assert.equal(reloads, 0);

  // Activate waiting worker -> controllerchange -> reload triggered once
  swContainer.controller = waitingWorker;
  swContainer.emit('controllerchange');
  // Duplicate controllerchange / Workbox onNeedReload in same session does NOT trigger a second reload
  manager.handleNeedReload();
  swContainer.emit('controllerchange');

  assert.equal(reloads, 1);
  assert.equal(storage.getItem(PWA_RELOAD_GUARD_KEY), String(1_700_000_000_000));

  manager.dispose();
});

test('detects late updatefound -> installed waiting worker after initial load and supports fallback trigger', async () => {
  const initialController = createFakeWorker('activated');
  const swContainer = createFakeEventTarget({
    controller: initialController,
  }) as unknown as ServiceWorkerContainerLike & {
    controller: ServiceWorkerLike | null;
    emit: (type: string) => void;
  };

  const reg = createFakeEventTarget({
    installing: null as ServiceWorkerLike | null,
    waiting: null as ServiceWorkerLike | null,
    active: initialController,
    async update() {},
  }) as unknown as ServiceWorkerRegistrationLike & {
    installing: ServiceWorkerLike | null;
    waiting: ServiceWorkerLike | null;
    emit: (type: string) => void;
  };

  let triggerCalls = 0;
  let reloads = 0;
  const manager = createPWAUpdateManager({
    serviceWorker: swContainer,
    storage: createMemoryStorage(),
    reload: () => {
      reloads += 1;
    },
    now: () => 1_700_000_000_000,
    windowRef: null,
    documentRef: null,
  });

  manager.setUpdateTrigger(async () => {
    triggerCalls += 1;
  });

  manager.handleRegistered(reg);
  assert.equal(manager.getState().updateAvailable, false);

  // Later in session, an update starts installing and moves to waiting
  const nextWorker = createFakeWorker('installing');
  reg.installing = nextWorker;
  reg.emit('updatefound');
  assert.equal(manager.getState().updateAvailable, false);

  reg.installing = null;
  reg.waiting = nextWorker;
  nextWorker.setState('installed');

  assert.equal(manager.getState().updateAvailable, true);
  assert.equal(manager.getState().waitingWorkerState, 'installed');

  // Dismiss and verify dismiss works while not updating, then a fresh needRefresh re-surfaces
  manager.dismissUpdate();
  assert.equal(manager.getState().dismissed, true);
  manager.handleNeedRefresh();
  assert.equal(manager.getState().dismissed, false);

  // If waiting worker reference cleared externally, applyUpdate falls back cleanly to updateTrigger
  reg.waiting = null;
  const ok = await manager.applyUpdate();
  assert.equal(ok, true);
  assert.equal(triggerCalls, 1);

  swContainer.controller = nextWorker;
  swContainer.emit('controllerchange');
  assert.equal(reloads, 1);

  manager.dispose();
});

test('first-ever service worker claim does not trigger reload, whereas later controllerchange does', () => {
  const swContainer = createFakeEventTarget({
    controller: null as ServiceWorkerLike | null,
  }) as unknown as ServiceWorkerContainerLike & {
    controller: ServiceWorkerLike | null;
    emit: (type: string) => void;
  };

  let reloads = 0;
  const manager = createPWAUpdateManager({
    serviceWorker: swContainer,
    storage: createMemoryStorage(),
    reload: () => {
      reloads += 1;
    },
    now: () => 1_700_000_000_000,
    windowRef: null,
    documentRef: null,
  });

  manager.bindLifecycleListeners();

  // First install claims uncontrolled page -> MUST NOT reload
  const v1 = createFakeWorker('activated');
  swContainer.controller = v1;
  swContainer.emit('controllerchange');
  assert.equal(reloads, 0);

  // Subsequent controllerchange from v2 update in same tab -> SHOULD reload once
  const v2 = createFakeWorker('activated');
  swContainer.controller = v2;
  swContainer.emit('controllerchange');
  assert.equal(reloads, 1);

  manager.dispose();
});

test('reload-loop guard blocks rapid repeated reloads across page boots and allows reload after cooldown', () => {
  let currentNow = 1_700_000_050_000;
  // Simulate a reload that already happened 2 seconds ago
  const storage = createMemoryStorage({
    [PWA_RELOAD_GUARD_KEY]: String(currentNow - 2_000),
  });

  const swContainer = createFakeEventTarget({
    controller: createFakeWorker('activated'),
  }) as unknown as ServiceWorkerContainerLike & {
    controller: ServiceWorkerLike | null;
    emit: (type: string) => void;
  };

  let reloads = 0;
  const manager1 = createPWAUpdateManager({
    serviceWorker: swContainer,
    storage,
    reload: () => {
      reloads += 1;
    },
    now: () => currentNow,
    reloadLoopCooldownMs: 10_000,
    windowRef: null,
    documentRef: null,
  });

  manager1.bindLifecycleListeners();
  swContainer.controller = createFakeWorker('activated');
  swContainer.emit('controllerchange');

  assert.equal(reloads, 0);
  assert.equal(manager1.getState().isUpdating, false);
  assert.match(manager1.getState().error ?? '', /refresh/i);
  manager1.dispose();

  // After cooldown window passes (> 10s), a legitimate new controllerchange reloads normally
  currentNow += 15_000;
  const manager2 = createPWAUpdateManager({
    serviceWorker: swContainer,
    storage,
    reload: () => {
      reloads += 1;
    },
    now: () => currentNow,
    reloadLoopCooldownMs: 10_000,
    windowRef: null,
    documentRef: null,
  });

  manager2.bindLifecycleListeners();
  swContainer.controller = createFakeWorker('activated');
  swContainer.emit('controllerchange');

  assert.equal(reloads, 1);
  manager2.dispose();
});

test('proactive update checks run when returning visible or coming online, respect throttling, and clean up on dispose', async () => {
  let nowMs = 1_700_000_000_000;
  let online = true;
  let intervalCount = 0;
  let clearedInterval = false;

  const winTarget = createFakeEventTarget({
    setInterval(_fn: () => void, _ms: number) {
      intervalCount += 1;
      return 42;
    },
    clearInterval(id: number) {
      if (id === 42) clearedInterval = true;
    },
  }) as unknown as WindowEventsLike & {
    emit: (type: string) => void;
    listenerCount: (type: string) => number;
  };

  const docTarget = createFakeEventTarget({
    visibilityState: 'visible',
  }) as unknown as DocumentEventsLike & {
    visibilityState: string;
    emit: (type: string) => void;
    listenerCount: (type: string) => number;
  };

  const swContainer = createFakeEventTarget({
    controller: createFakeWorker('activated'),
  }) as unknown as ServiceWorkerContainerLike & { listenerCount: (type: string) => number };

  let updateCalls = 0;
  const reg = createFakeEventTarget({
    installing: null,
    waiting: null,
    active: createFakeWorker('activated'),
    async update() {
      updateCalls += 1;
    },
  }) as unknown as ServiceWorkerRegistrationLike;

  const manager = createPWAUpdateManager({
    serviceWorker: swContainer,
    storage: {
      getItem() {
        throw new Error('Private browsing blocked storage');
      },
      setItem() {
        throw new Error('Private browsing blocked storage');
      },
    },
    now: () => nowMs,
    isOnline: () => online,
    windowRef: winTarget,
    documentRef: docTarget,
    updateCheckThrottleMs: 60_000,
  });

  manager.handleRegistered(reg);
  assert.equal(updateCalls, 1);
  assert.equal(intervalCount, 1);

  // Within throttle window -> skipped
  nowMs += 5_000;
  winTarget.emit('online');
  assert.equal(updateCalls, 1);

  // Past throttle window while hidden -> skipped; once visible -> runs
  nowMs += 65_000;
  docTarget.visibilityState = 'hidden';
  docTarget.emit('visibilitychange');
  assert.equal(updateCalls, 1);

  docTarget.visibilityState = 'visible';
  docTarget.emit('visibilitychange');
  assert.equal(updateCalls, 2);

  // Offline -> skipped
  nowMs += 65_000;
  online = false;
  await manager.checkForUpdates(true);
  assert.equal(updateCalls, 2);

  manager.dispose();
  assert.equal(clearedInterval, true);
  assert.equal(swContainer.listenerCount('controllerchange'), 0);
  assert.equal(winTarget.listenerCount('online'), 0);
  assert.equal(docTarget.listenerCount('visibilitychange'), 0);
});

test('vite.config.ts and src/main.tsx preserve offline PWA support and wire prompt update lifecycle', () => {
  const viteConfig = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.match(viteConfig, /registerType:\s*'prompt'/);
  assert.match(viteConfig, /cleanupOutdatedCaches:\s*true/);
  assert.match(viteConfig, /clientsClaim:\s*true/);
  assert.match(viteConfig, /globPatterns:/);
  assert.match(viteConfig, /runtimeCaching:/);

  const mainSource = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf8');
  assert.match(mainSource, /onNeedRefresh\(/);
  assert.match(mainSource, /onNeedReload\(/);
  assert.match(mainSource, /onOfflineReady\(/);
  assert.match(mainSource, /onRegisteredSW\(/);
  assert.match(mainSource, /pwaUpdateManager/);

  const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSource, /<PWAUpdateBanner\s*\/>/);
});
