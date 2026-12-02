import React, { useEffect, useRef, useState } from 'react';
import { Flag, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMarketplace } from '../context/MarketplaceContext';
import { Link } from '../lib/router';
import { ReportReason } from '../types/marketplace';

const REPORT_REASONS: ReportReason[] = [
  'Counterfeit or prohibited item',
  'Misleading condition or photos',
  'Off-platform payment or scam attempt',
  'Harassment or inappropriate behaviour',
  'Other safety concern',
];

export interface ReportTarget {
  type: 'listing' | 'seller' | 'message';
  id: string;
  label: string;
}

interface ReportModalProps {
  target: ReportTarget | null;
  onClose: () => void;
}

export function ReportModal({ target, onClose }: ReportModalProps) {
  const { submitSafetyReport } = useMarketplace();
  const [reason, setReason] = useState<ReportReason>('Misleading condition or photos');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!target) return;
    setReason(
      target.type === 'message'
        ? 'Off-platform payment or scam attempt'
        : 'Misleading condition or photos'
    );
    setDetails('');
    setError('');
    setSubmitted(false);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => closeBtnRef.current?.focus(), 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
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
  }, [target, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    if (details.trim().length < 10) {
      setError('Please describe the concern in at least 10 characters.');
      return;
    }
    setError('');
    submitSafetyReport({
      targetType: target.type,
      targetId: target.id,
      targetLabel: target.label,
      reason,
      details,
    });
    setSubmitted(true);
  };

  return (
    <AnimatePresence>
      {target && (
        <motion.div
          key="report-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-modal-title"
        >
          <motion.div
            ref={dialogRef}
            key="report-modal-card"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-brand-surface w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-brand-border shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto"
          >
            <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 text-brand-danger" aria-hidden="true" />
                <h2 id="report-modal-title" className="font-display font-bold text-lg text-brand-ink">
                  Report {target.type}
                </h2>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close report dialog"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-brand-muted hover:text-brand-ink hover:bg-brand-cream cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
              {submitted ? (
                <div className="space-y-4 py-2">
                  <div className="rounded-xl bg-brand-green-soft p-4 flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-brand-green shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-display font-bold text-sm text-brand-ink">
                        Safety report recorded locally
                      </p>
                      <p className="text-xs text-brand-muted leading-relaxed">
                        Your report regarding <strong>{target.label}</strong> has been saved in your browser prototype log. In a live release, moderation reports are routed to THRIFTED trust and safety review.
                      </p>
                    </div>
                  </div>
                  <div className="text-xs text-brand-muted space-y-1">
                    <p className="font-semibold text-brand-ink">Peer-to-peer safety tips:</p>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>Meet in well-lit public places for local pickup and inspect items before paying.</li>
                      <li>Never share Mobile Money PINs or one-time passcodes (OTPs) with any buyer or seller.</li>
                      <li>
                        Review our{' '}
                        <Link
                          to="/prohibited-items"
                          onClick={onClose}
                          className="font-semibold text-brand-green hover:underline"
                        >
                          Prohibited Items Policy
                        </Link>{' '}
                        and{' '}
                        <Link
                          to="/dispute-resolution"
                          onClick={onClose}
                          className="font-semibold text-brand-green hover:underline"
                        >
                          Dispute Resolution Policy
                        </Link>
                        .
                      </li>
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full min-h-[44px] py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  <div className="rounded-lg bg-brand-cream border border-brand-border px-3.5 py-2.5 text-xs">
                    <span className="text-brand-muted">Reporting: </span>
                    <strong className="text-brand-ink">{target.label}</strong>
                  </div>

                  <div>
                    <label htmlFor="report-reason" className="block text-xs font-semibold text-brand-ink mb-1">
                      Reason *
                    </label>
                    <select
                      id="report-reason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value as ReportReason)}
                      className="w-full min-h-[44px] rounded-lg border border-brand-border bg-brand-cream px-3 py-2 text-sm text-brand-ink"
                    >
                      {REPORT_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="report-details" className="block text-xs font-semibold text-brand-ink mb-1">
                      Details *
                    </label>
                    <textarea
                      id="report-details"
                      rows={4}
                      value={details}
                      onChange={(e) => {
                        setDetails(e.target.value);
                        if (error) setError('');
                      }}
                      aria-invalid={Boolean(error)}
                      placeholder="Explain what looks misleading, unsafe, or against community rules..."
                      className="w-full rounded-lg border border-brand-border bg-brand-cream px-3 py-2.5 text-sm text-brand-ink"
                    />
                    {error && (
                      <p role="alert" className="text-xs text-brand-danger mt-1">
                        {error}
                      </p>
                    )}
                  </div>

                  <p className="text-[11px] text-brand-muted leading-relaxed">
                    Prototype notice: Reports created here are stored locally on your device for testing and are not transmitted to external moderation servers.
                  </p>

                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex-1 min-h-[44px] py-2.5 rounded-lg border border-brand-border text-sm font-semibold text-brand-ink hover:bg-brand-cream cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 min-h-[44px] py-2.5 rounded-lg bg-brand-danger hover:opacity-95 text-white text-sm font-semibold cursor-pointer"
                    >
                      Submit Report
                    </button>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
