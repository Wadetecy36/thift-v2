import { Cookie, Settings2 } from 'lucide-react';
import { useConsent } from '../context/ConsentContext';
import { Link } from '../lib/router';

export function CookieConsentBanner() {
  const {
    needsBanner,
    preferencesOpen,
    openPreferences,
    acceptAll,
    rejectNonEssential,
  } = useConsent();

  if (!needsBanner || preferencesOpen) return null;

  return (
    <aside
      aria-label="Cookie and browser storage preferences"
      className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-4 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-lg z-40 bg-brand-surface border border-brand-border rounded-2xl shadow-xl p-3.5 sm:p-4 space-y-2.5"
    >
      <div className="flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0 mt-0.5">
          <Cookie className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="space-y-0.5 min-w-0">
          <h2 className="font-display font-bold text-sm text-brand-ink">
            Browser storage &amp; cookie choices
          </h2>
          <p className="text-[11.5px] sm:text-xs text-brand-muted leading-snug">
            Essential storage powers your cart, offers, and settings. Optional features run only if enabled. No ad trackers are loaded.{' '}
            <Link to="/cookies" className="font-semibold text-brand-green hover:underline">
              Cookie Policy
            </Link>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={rejectNonEssential}
          className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-brand-border bg-brand-surface hover:bg-brand-cream text-xs font-semibold text-brand-ink transition-colors cursor-pointer whitespace-nowrap"
        >
          Reject Optional
        </button>
        <button
          type="button"
          onClick={openPreferences}
          className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green text-xs font-semibold text-brand-ink inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Settings2 className="w-3.5 h-3.5 text-brand-green shrink-0" aria-hidden="true" />
          Preferences
        </button>
        <button
          type="button"
          onClick={acceptAll}
          className="col-span-2 sm:col-span-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          Accept All
        </button>
      </div>
    </aside>
  );
}
