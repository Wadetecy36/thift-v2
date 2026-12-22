import { useEffect, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { pwaUpdateManager, type PWAUpdateState } from '../lib/pwa/updateManager';

export function PWAUpdateBanner() {
  const [state, setState] = useState<PWAUpdateState>(() => pwaUpdateManager.getState());

  useEffect(() => {
    setState(pwaUpdateManager.getState());
    return pwaUpdateManager.subscribe(setState);
  }, []);

  const showErrorFallback = Boolean(state.error);
  const showBanner = (!state.dismissed && state.updateAvailable) || showErrorFallback;

  if (!showBanner) {
    return null;
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="App update notification"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-[55] rounded-xl border border-brand-border bg-brand-surface text-brand-ink shadow-xl p-3.5 flex items-start gap-3"
    >
      <div className="w-8 h-8 rounded-lg bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0 mt-0.5">
        <Sparkles className="w-4 h-4" aria-hidden="true" />
      </div>

      <div className="flex-1 min-w-0 space-y-2">
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-brand-ink">
            {showErrorFallback ? 'Refresh to finish updating' : 'Update ready for THRIFTED'}
          </p>
          <p className="text-xs text-brand-muted leading-snug">
            {state.error ?? 'A newer version of the app is ready. Reload to apply the latest fixes.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={state.isUpdating}
            onClick={() => {
              if (showErrorFallback) {
                pwaUpdateManager.manualReloadFallback();
              } else {
                void pwaUpdateManager.applyUpdate();
              }
            }}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-green hover:bg-brand-green-dark disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-wait"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${state.isUpdating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {state.isUpdating
                ? 'Updating...'
                : showErrorFallback
                  ? 'Refresh now'
                  : 'Update & reload'}
            </span>
          </button>

          {!state.isUpdating && !showErrorFallback && (
            <button
              type="button"
              onClick={() => pwaUpdateManager.dismissUpdate()}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-brand-border hover:bg-brand-cream text-xs font-medium text-brand-muted hover:text-brand-ink transition-colors cursor-pointer"
            >
              Later
            </button>
          )}
        </div>
      </div>

      {!state.isUpdating && !showErrorFallback && (
        <button
          type="button"
          onClick={() => pwaUpdateManager.dismissUpdate()}
          aria-label="Dismiss update notification"
          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-brand-muted hover:text-brand-ink hover:bg-brand-cream cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </aside>
  );
}
