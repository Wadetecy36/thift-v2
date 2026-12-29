import { useRef } from 'react';
import { Accessibility, Contrast, Eye, RotateCcw, Sparkles, Type, Underline, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AccessibilityPreferences, useAccessibility } from '../context/AccessibilityContext';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface PreferenceOption {
  key: keyof AccessibilityPreferences;
  label: string;
  description: string;
  icon: typeof Eye;
}

const OPTIONS: PreferenceOption[] = [
  {
    key: 'highContrast',
    label: 'High contrast',
    description: 'Darkens secondary text, strengthens borders, and sharpens focus rings.',
    icon: Contrast,
  },
  {
    key: 'largeText',
    label: 'Larger text',
    description: 'Scales reading size up across listings, filters, and checkout forms.',
    icon: Type,
  },
  {
    key: 'reduceMotion',
    label: 'Reduce motion',
    description: 'Minimizes page transitions, hover movement, and carousel animations.',
    icon: Sparkles,
  },
  {
    key: 'underlineLinks',
    label: 'Underline links',
    description: 'Always underlines clickable links in pages and the footer.',
    icon: Underline,
  },
];

export function AccessibilityModal() {
  const {
    preferences,
    isModalOpen,
    closeAccessibilityModal,
    togglePreference,
    resetAccessibility,
  } = useAccessibility();

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useFocusTrap({
    isOpen: isModalOpen,
    containerRef: dialogRef,
    initialFocusRef: closeButtonRef,
    onClose: closeAccessibilityModal,
  });

  const activeCount = Object.values(preferences).filter(Boolean).length;

  return (
    <AnimatePresence>
      {isModalOpen && (
        <motion.div
          key="a11y-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={closeAccessibilityModal}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="a11y-modal-title"
          aria-describedby="a11y-modal-desc"
        >
          <motion.div
            ref={dialogRef}
            key="a11y-modal-card"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full sm:max-w-lg rounded-t-2xl sm:rounded-xl border-[1.5px] border-brand-border-strong shadow-[var(--th-shadow-md)] overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b-[1.5px] border-brand-border bg-brand-surface-alt flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-brand-green-soft border border-brand-green/35 text-brand-primary-soft-ink flex items-center justify-center shrink-0">
                  <Accessibility className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="a11y-modal-title" className="font-display font-bold text-lg text-brand-ink">
                    Accessibility options
                  </h2>
                  <p id="a11y-modal-desc" className="text-xs text-brand-muted">
                    Saved automatically on this device ({activeCount} active)
                  </p>
                </div>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeAccessibilityModal}
                aria-label="Close accessibility options"
                className="min-w-[44px] min-h-[44px] rounded-[0.625rem] text-brand-ink hover:bg-brand-cream flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto">
              {OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const enabled = preferences[opt.key];
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => togglePreference(opt.key)}
                    className={`w-full min-h-[60px] p-3.5 rounded-xl border-[1.5px] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      enabled
                        ? 'border-brand-green bg-brand-green-soft/65'
                        : 'border-brand-border bg-brand-cream hover:border-brand-border-strong'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Icon
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          enabled ? 'text-brand-primary-soft-ink' : 'text-brand-muted'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <span className="block text-sm font-bold text-brand-ink">
                          {opt.label}
                        </span>
                        <span className="block text-xs text-brand-muted mt-0.5 leading-snug">
                          {opt.description}
                        </span>
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-[1.5px] transition-colors ${
                        enabled
                          ? 'bg-brand-green border-brand-border-strong'
                          : 'bg-brand-stone border-brand-border'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 rounded-full shadow-xs transition-transform duration-150 ${
                          enabled
                            ? 'translate-x-5.5 bg-brand-primary-fg'
                            : 'translate-x-0.5 bg-brand-surface border border-brand-border'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="px-5 py-4 border-t-[1.5px] border-brand-border bg-brand-surface-alt flex items-center justify-between gap-3 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={resetAccessibility}
                disabled={activeCount === 0}
                className="ui-btn-secondary !px-3.5 !text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset defaults
              </button>
              <button
                type="button"
                onClick={closeAccessibilityModal}
                className="ui-btn-primary !px-6"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
