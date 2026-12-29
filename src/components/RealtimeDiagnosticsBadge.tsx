import { useEffect, useState } from 'react';
import { Activity, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  realtimeDiagnostics,
  type DiagnosticChannelStatus,
  type RealtimeChannelKey,
  type RealtimeDiagnosticsSnapshot,
} from '../lib/realtime/diagnostics';

const CHANNEL_LABELS: Record<RealtimeChannelKey, string> = {
  notifications: 'Notifications',
  offers: 'Offers',
  orders: 'Orders',
  listings: 'Listings',
  messaging: 'Messaging',
};

function statusToneClass(status: DiagnosticChannelStatus): string {
  if (status === 'SUBSCRIBED') return 'text-emerald-400';
  if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
    return 'text-amber-400';
  }
  return 'text-white/60';
}

function isRealtimeDebugEnabledInStorage(): boolean {
  try {
    return window.localStorage.getItem('thrifted_rt_debug') === '1';
  } catch {
    // Storage can be unavailable in restricted or privacy-focused browsing contexts.
    return false;
  }
}

/**
 * Development-only realtime diagnostics panel.
 * Returns null unconditionally in production builds and never renders PII, tokens, or payloads.
 */
export function RealtimeDiagnosticsBadge() {
  const [expanded, setExpanded] = useState(false);
  const [snapshot, setSnapshot] = useState<RealtimeDiagnosticsSnapshot>(() =>
    realtimeDiagnostics.getSnapshot()
  );

  const debugEnabled =
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    (window.location.search.includes('rtdebug=1') ||
      isRealtimeDebugEnabledInStorage());

  useEffect(() => {
    if (!debugEnabled) return;
    return realtimeDiagnostics.subscribe(setSnapshot);
  }, [debugEnabled]);

  if (!debugEnabled) {
    return null;
  }

  const subscribedCount = (Object.values(snapshot.channels) as { status: DiagnosticChannelStatus }[])
    .filter((ch) => ch.status === 'SUBSCRIBED').length;

  return (
    <aside
      aria-label="Realtime performance diagnostics (development only)"
      className="fixed bottom-20 left-3 md:bottom-3 md:left-3 z-40 text-[11px] font-mono"
    >
      {expanded ? (
        <div className="w-72 rounded-xl border border-white/15 bg-[#16151C]/95 text-[#F5F4F9] shadow-xl p-3 space-y-2.5 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-brand-yellow">
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              Realtime Sync (Dev)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => realtimeDiagnostics.reset()}
                aria-label="Reset realtime metrics"
                className="p-1 rounded hover:bg-white/10 text-white/75 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Collapse realtime diagnostics"
                className="p-1 rounded hover:bg-white/10 text-white/75 hover:text-white cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {(Object.keys(CHANNEL_LABELS) as RealtimeChannelKey[]).map((key) => {
              const ch = snapshot.channels[key];
              return (
                <div key={key} className="flex items-center justify-between gap-2">
                  <span className="text-white/80">{CHANNEL_LABELS[key]}</span>
                  <div className="flex items-center gap-2">
                    {ch.avgEventLatencyMs !== null && (
                      <span className="text-white/55">{ch.avgEventLatencyMs}ms</span>
                    )}
                    <span className={`font-semibold ${statusToneClass(ch.status)}`}>
                      {ch.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/10 text-white/75">
            <span>Avg commit: {snapshot.avgCommitLatencyMs ?? '—'}ms</span>
            <span>Targeted fetches: {snapshot.targetedFetches}</span>
            <span>Poll fallbacks: {snapshot.pollingFallbackTicks}</span>
            <span>
              Reconnects:{' '}
              {Object.values(snapshot.channels).reduce((sum, ch) => sum + ch.reconnectAttempts, 0)}
            </span>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="Expand realtime performance diagnostics"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#16151C]/90 text-[#F5F4F9] shadow-md hover:bg-[#232634] cursor-pointer"
        >
          <Activity
            className={`w-3.5 h-3.5 ${subscribedCount > 0 ? 'text-emerald-400' : 'text-white/60'}`}
            aria-hidden="true"
          />
          <span>RT {subscribedCount}/5</span>
          <ChevronUp className="w-3 h-3 text-white/60" aria-hidden="true" />
        </button>
      )}
    </aside>
  );
}
