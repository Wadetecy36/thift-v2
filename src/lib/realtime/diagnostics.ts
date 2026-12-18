export type RealtimeChannelKey =
  | 'notifications'
  | 'offers'
  | 'orders'
  | 'listings'
  | 'messaging';

export type DiagnosticChannelStatus =
  | 'SUBSCRIBED'
  | 'CHANNEL_ERROR'
  | 'TIMED_OUT'
  | 'CLOSED'
  | 'idle'
  | 'local';

export interface LatencyMetricSample {
  /** Action / feature label (never contains user PII or payloads). */
  label: string;
  /** Duration in milliseconds. */
  durationMs: number;
  /** ISO timestamp when recorded. */
  recordedAt: string;
}

export interface ChannelDiagnosticsSnapshot {
  status: DiagnosticChannelStatus;
  lastStatusChangeAt: string | null;
  reconnectAttempts: number;
  eventsReceived: number;
  broadcastHintsReceived: number;
  duplicateEventsDropped: number;
  lastEventLatencyMs: number | null;
  avgEventLatencyMs: number | null;
}

export interface RealtimeDiagnosticsSnapshot {
  enabled: boolean;
  channels: Record<RealtimeChannelKey, ChannelDiagnosticsSnapshot>;
  pollingFallbackTicks: number;
  lastPollingFallbackAt: string | null;
  targetedFetches: number;
  recentCommitLatencies: LatencyMetricSample[];
  avgCommitLatencyMs: number | null;
  recentEventLatencies: LatencyMetricSample[];
}

const MAX_LATENCY_SAMPLES = 25;

const CHANNEL_KEYS: readonly RealtimeChannelKey[] = [
  'notifications',
  'offers',
  'orders',
  'listings',
  'messaging',
];

function isDevDiagnosticsEnabled(): boolean {
  try {
    // Works in Vite runtime and safely returns false in production builds or Node without Vite env.
    return Boolean(
      typeof import.meta !== 'undefined' &&
        (import.meta as { env?: { DEV?: boolean } }).env?.DEV
    );
  } catch {
    return false;
  }
}

function createEmptyChannelSnapshot(): ChannelDiagnosticsSnapshot {
  return {
    status: 'idle',
    lastStatusChangeAt: null,
    reconnectAttempts: 0,
    eventsReceived: 0,
    broadcastHintsReceived: 0,
    duplicateEventsDropped: 0,
    lastEventLatencyMs: null,
    avgEventLatencyMs: null,
  };
}

function computeAverage(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const total = values.reduce((sum, n) => sum + n, 0);
  return Math.round(total / values.length);
}

function sanitizeLabel(label: string): string {
  // Keep only short operational labels; strip potential identifiers or tokens.
  const cleaned = label.trim().slice(0, 48);
  return cleaned || 'event';
}

export interface RealtimeDiagnosticsTracker {
  isEnabled(): boolean;
  recordSubscriptionStatus(channel: RealtimeChannelKey, status: DiagnosticChannelStatus): void;
  recordReconnectAttempt(channel: RealtimeChannelKey): void;
  recordEventReceived(channel: RealtimeChannelKey, commitTimestampIso?: string | null): void;
  recordBroadcastHint(channel: RealtimeChannelKey): void;
  recordDuplicateEventDropped(channel: RealtimeChannelKey): void;
  recordCommitLatency(label: string, durationMs: number): void;
  recordPollingFallbackTick(): void;
  recordTargetedFetch(label: string): void;
  getSnapshot(): RealtimeDiagnosticsSnapshot;
  subscribe(listener: (snapshot: RealtimeDiagnosticsSnapshot) => void): () => void;
  reset(): void;
}

export function createRealtimeDiagnosticsTracker(options?: {
  enabled?: boolean;
  now?: () => number;
}): RealtimeDiagnosticsTracker {
  const enabled = options?.enabled ?? isDevDiagnosticsEnabled();
  const nowFn = options?.now ?? (() => Date.now());

  const channels: Record<RealtimeChannelKey, ChannelDiagnosticsSnapshot> = {
    notifications: createEmptyChannelSnapshot(),
    offers: createEmptyChannelSnapshot(),
    orders: createEmptyChannelSnapshot(),
    listings: createEmptyChannelSnapshot(),
    messaging: createEmptyChannelSnapshot(),
  };
  const channelLatencySamples: Record<RealtimeChannelKey, number[]> = {
    notifications: [],
    offers: [],
    orders: [],
    listings: [],
    messaging: [],
  };

  let pollingFallbackTicks = 0;
  let lastPollingFallbackAt: string | null = null;
  let targetedFetches = 0;
  let recentCommitLatencies: LatencyMetricSample[] = [];
  let recentEventLatencies: LatencyMetricSample[] = [];
  const listeners = new Set<(snapshot: RealtimeDiagnosticsSnapshot) => void>();

  const buildSnapshot = (): RealtimeDiagnosticsSnapshot => {
    const clonedChannels = {} as Record<RealtimeChannelKey, ChannelDiagnosticsSnapshot>;
    for (const key of CHANNEL_KEYS) {
      clonedChannels[key] = { ...channels[key] };
    }
    return {
      enabled,
      channels: clonedChannels,
      pollingFallbackTicks,
      lastPollingFallbackAt,
      targetedFetches,
      recentCommitLatencies: [...recentCommitLatencies],
      avgCommitLatencyMs: computeAverage(recentCommitLatencies.map((s) => s.durationMs)),
      recentEventLatencies: [...recentEventLatencies],
    };
  };

  const notify = () => {
    if (!enabled || listeners.size === 0) return;
    const snap = buildSnapshot();
    listeners.forEach((listener) => listener(snap));
  };

  const pushSample = (list: LatencyMetricSample[], sample: LatencyMetricSample): LatencyMetricSample[] => {
    const next = [sample, ...list];
    return next.length > MAX_LATENCY_SAMPLES ? next.slice(0, MAX_LATENCY_SAMPLES) : next;
  };

  return {
    isEnabled: () => enabled,

    recordSubscriptionStatus(channel, status) {
      if (!enabled) return;
      const entry = channels[channel];
      const previous = entry.status;
      entry.status = status;
      entry.lastStatusChangeAt = new Date(nowFn()).toISOString();

      if (
        (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') &&
        previous !== 'idle'
      ) {
        entry.reconnectAttempts += 1;
      }
      notify();
    },

    recordReconnectAttempt(channel) {
      if (!enabled) return;
      channels[channel].reconnectAttempts += 1;
      notify();
    },

    recordEventReceived(channel, commitTimestampIso) {
      if (!enabled) return;
      const entry = channels[channel];
      entry.eventsReceived += 1;

      if (commitTimestampIso) {
        const commitMs = Date.parse(commitTimestampIso);
        if (Number.isFinite(commitMs)) {
          const latencyMs = Math.max(0, Math.round(nowFn() - commitMs));
          // Ignore implausibly large clock-skewed historical replay timestamps (> 5 min).
          if (latencyMs <= 5 * 60 * 1000) {
            entry.lastEventLatencyMs = latencyMs;
            const list = channelLatencySamples[channel];
            list.unshift(latencyMs);
            if (list.length > MAX_LATENCY_SAMPLES) {
              list.length = MAX_LATENCY_SAMPLES;
            }
            entry.avgEventLatencyMs = computeAverage(list);
            recentEventLatencies = pushSample(recentEventLatencies, {
              label: sanitizeLabel(channel),
              durationMs: latencyMs,
              recordedAt: new Date(nowFn()).toISOString(),
            });
          }
        }
      }
      notify();
    },

    recordBroadcastHint(channel) {
      if (!enabled) return;
      channels[channel].broadcastHintsReceived += 1;
      notify();
    },

    recordDuplicateEventDropped(channel) {
      if (!enabled) return;
      channels[channel].duplicateEventsDropped += 1;
      notify();
    },

    recordCommitLatency(label, durationMs) {
      if (!enabled || !Number.isFinite(durationMs) || durationMs < 0) return;
      recentCommitLatencies = pushSample(recentCommitLatencies, {
        label: sanitizeLabel(label),
        durationMs: Math.round(durationMs),
        recordedAt: new Date(nowFn()).toISOString(),
      });
      notify();
    },

    recordPollingFallbackTick() {
      if (!enabled) return;
      pollingFallbackTicks += 1;
      lastPollingFallbackAt = new Date(nowFn()).toISOString();
      notify();
    },

    recordTargetedFetch(_label) {
      if (!enabled) return;
      targetedFetches += 1;
      notify();
    },

    getSnapshot: buildSnapshot,

    subscribe(listener) {
      if (!enabled) return () => {};
      listeners.add(listener);
      listener(buildSnapshot());
      return () => {
        listeners.delete(listener);
      };
    },

    reset() {
      for (const key of CHANNEL_KEYS) {
        channels[key] = createEmptyChannelSnapshot();
        channelLatencySamples[key] = [];
      }
      pollingFallbackTicks = 0;
      lastPollingFallbackAt = null;
      targetedFetches = 0;
      recentCommitLatencies = [];
      recentEventLatencies = [];
      notify();
    },
  };
}

export const realtimeDiagnostics = createRealtimeDiagnosticsTracker();

export async function measureRealtimeMutation<T>(
  label: string,
  operation: () => Promise<T>,
  tracker: RealtimeDiagnosticsTracker = realtimeDiagnostics
): Promise<T> {
  const startedAt =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  try {
    return await operation();
  } finally {
    const finishedAt =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    tracker.recordCommitLatency(label, finishedAt - startedAt);
  }
}
