import { useEffect, useRef, useState } from 'react';
import { BarChart3, Cookie, Lock, Megaphone, Sliders, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useConsent } from '../context/ConsentContext';
import { Link } from '../lib/router';

export function CookiePreferencesModal() {
  const {
    consent,
    preferencesOpen,
    closePreferences,
    acceptAll,
    rejectNonEssential,
    savePreferences,
  } = useConsent();

  const [functional, setFunctional] = useState(consent.categories.functional);
  const [analytics, setAnalytics] = useState(consent.categories.analytics);
  const [marketing, setMarketing] = useState(consent.categories.marketing);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!preferencesOpen) return;
    setFunctional(consent.categories.functional);
    setAnalytics(consent.categories.analytics);
    setMarketing(consent.categories.marketing);
  }, [preferencesOpen, consent.categories]);

  useEffect(() => {
    if (!preferencesOpen) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePreferences();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocusRef.current?.focus();
    };
  }, [preferencesOpen, closePreferences]);

  const optionalCategories = [
    {
      key: 'functional' as const,
      title: 'Functional Preferences',
      enabled: functional,
      setEnabled: setFunctional,
      icon: Sliders,
      description:
        'Remembers optional convenience history on this device, such as your recently viewed listings and recent search terms. Turning this off clears stored search and viewing history without affecting your cart or offers.',
    },
    {
      key: 'analytics' as const,
      title: 'Analytics & Performance',
      enabled: analytics,
      setEnabled: setAnalytics,
      icon: BarChart3,
      description:
        'Off by default. THRIFTED does not currently run Google Analytics or third-party usage trackers in this prototype. Saving your choice here controls whether any future measurement scripts may initialize.',
    },
    {
      key: 'marketing' as const,
      title: 'Marketing & Personalised Offers',
      enabled: marketing,
      setEnabled: setMarketing,
      icon: Megaphone,
      description:
        'Off by default. THRIFTED does not currently load advertising pixels or external ad networks. Saving your choice controls whether optional promotional scripts may load in future releases.',
    },
  ];

  return (
    <AnimatePresence>
      {preferencesOpen && (
        <motion.div
          key="cookie-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={closePreferences}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-prefs-title"
          aria-describedby="cookie-prefs-desc"
        >
          <motion.div
            ref={dialogRef}
            key="cookie-modal-card"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl border border-brand-border shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-brand-green-soft text-brand-green flex items-center justify-center shrink-0">
                  <Cookie className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="cookie-prefs-title" className="font-display font-bold text-lg text-brand-ink">
                    Cookie &amp; Storage Preferences
                  </h2>
                  <p id="cookie-prefs-desc" className="text-xs text-brand-muted">
                    Choose which browser storage categories THRIFTED may use on this device.
                  </p>
                </div>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closePreferences}
                aria-label="Close cookie preferences"
                className="min-w-[44px] min-h-[44px] rounded-lg text-brand-ink hover:bg-brand-cream flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 overflow-y-auto">
              {/* Strictly Necessary (Locked On) */}
              <div className="rounded-xl border border-brand-green/40 bg-brand-green-soft/35 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-brand-green shrink-0" aria-hidden="true" />
                    <span className="text-sm font-bold text-brand-ink">Strictly Necessary</span>
                  </div>
                  <span className="text-xs font-semibold text-brand-green-dark bg-brand-surface px-2.5 py-0.5 rounded border border-brand-green/30">
                    Always active
                  </span>
                </div>
                <p className="text-xs text-brand-muted leading-relaxed">
                  Required for core marketplace actions in this prototype: shopping cart, active offers, demo checkout orders, accessibility modes, and remembering your consent choice. Cannot be turned off.
                </p>
              </div>

              {/* Optional Toggleable Categories */}
              {optionalCategories.map((cat) => {
                const Icon = cat.icon;
                return (
                  <div
                    key={cat.key}
                    className={`rounded-xl border p-4 transition-colors ${
                      cat.enabled
                        ? 'border-brand-green bg-brand-green-soft/20'
                        : 'border-brand-border bg-brand-cream/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            cat.enabled ? 'text-brand-green' : 'text-brand-muted'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="space-y-1">
                          <span className="block text-sm font-bold text-brand-ink">{cat.title}</span>
                          <p className="text-xs text-brand-muted leading-relaxed">{cat.description}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={cat.enabled}
                        aria-label={`Toggle ${cat.title}`}
                        onClick={() => cat.setEnabled((prev) => !prev)}
                        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                          cat.enabled
                            ? 'bg-brand-green border-brand-green'
                            : 'bg-brand-stone border-brand-border'
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                            cat.enabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}

              <p className="text-xs text-brand-muted pt-1 leading-relaxed">
                External resource disclosure: THRIFTED loads font stylesheets from Google Fonts (<span className="font-mono text-[11px]">fonts.googleapis.com</span>). Review full technical details in our{' '}
                <Link
                  to="/cookies"
                  onClick={closePreferences}
                  className="font-semibold text-brand-green hover:underline"
                >
                  Cookie Policy
                </Link>{' '}
                and{' '}
                <Link
                  to="/privacy"
                  onClick={closePreferences}
                  className="font-semibold text-brand-green hover:underline"
                >
                  Privacy Policy
                </Link>
                .
              </p>
            </div>

            <div className="px-5 py-4 border-t border-brand-border bg-brand-cream/60 flex flex-wrap items-center justify-between gap-2.5 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={rejectNonEssential}
                className="min-h-[44px] px-3.5 rounded-lg border border-brand-border bg-brand-surface hover:bg-brand-cream text-xs font-semibold text-brand-ink cursor-pointer"
              >
                Reject Non-Essential
              </button>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={acceptAll}
                  className="min-h-[44px] px-3.5 rounded-lg border border-brand-border bg-brand-surface hover:border-brand-green text-xs font-semibold text-brand-ink cursor-pointer"
                >
                  Accept All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    savePreferences({
                      functional,
                      analytics,
                      marketing,
                    })
                  }
                  className="min-h-[44px] px-5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  Save Preferences
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
