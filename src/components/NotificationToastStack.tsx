import { useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatRelativeDate } from '../lib/format';
import { shouldDisplayToastOnRoute } from '../lib/notificationToasts';
import { useRouter } from '../lib/router';
import { getNotificationTargetRoute } from '../lib/supabase/notifications';
import type { AppNotification } from '../types/marketplace';
import { getNotificationVisualMeta } from './NotificationBellDropdown';

const AUTO_DISMISS_MS = 6500;

interface NotificationToastCardProps {
  notification: AppNotification;
  onOpen: (notification: AppNotification) => void;
  onDismiss: (notificationId: string) => void;
}

function NotificationToastCard({
  notification,
  onOpen,
  onDismiss,
}: NotificationToastCardProps) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      onDismiss(notification.id);
    }, AUTO_DISMISS_MS);

    return () => window.clearTimeout(timer);
  }, [notification.id, onDismiss, paused]);

  const visual = getNotificationVisualMeta(notification.type);
  const Icon = visual.Icon;

  return (
    <motion.div
      layout
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, y: -12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.96 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto rounded-2xl border border-brand-border bg-brand-surface text-brand-ink shadow-xl overflow-hidden"
    >
      <div className="flex items-start gap-2.5 p-3.5">
        <button
          type="button"
          onClick={() => onOpen(notification)}
          className="flex items-start gap-3 flex-1 min-w-0 text-left cursor-pointer group"
        >
          <span
            className={`mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${visual.badgeBgClass} ${visual.badgeTextClass}`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
          </span>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${visual.badgeBgClass} ${visual.badgeTextClass}`}
              >
                {visual.categoryLabel}
              </span>
              <span className="text-[11px] font-medium text-brand-muted">
                {formatRelativeDate(notification.createdAt)}
              </span>
            </div>

            <p className="font-display font-bold text-xs sm:text-sm text-brand-ink leading-snug group-hover:text-brand-green transition-colors">
              {notification.title}
            </p>

            <p className="text-xs text-brand-muted line-clamp-2 leading-relaxed">
              {notification.message}
            </p>

            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-green pt-0.5">
              View update
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onDismiss(notification.id)}
          aria-label={`Dismiss ${notification.title}`}
          className="shrink-0 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-brand-muted hover:text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </motion.div>
  );
}

export function NotificationToastStack() {
  const { notificationToasts, dismissNotificationToast, markNotificationRead } = useMarketplace();
  const { pathname, navigate } = useRouter();

  if (!shouldDisplayToastOnRoute(pathname) || notificationToasts.length === 0) {
    return null;
  }

  const handleOpen = (notification: AppNotification) => {
    dismissNotificationToast(notification.id);
    if (!notification.isRead) {
      void markNotificationRead(notification.id);
    }
    navigate(getNotificationTargetRoute(notification));
  };

  return (
    <section
      aria-label="Live activity notifications"
      className="fixed z-50 pointer-events-none top-[calc(4rem+env(safe-area-inset-top))] inset-x-3 sm:inset-x-auto sm:top-20 sm:right-4 sm:w-[23rem] flex flex-col gap-2.5"
    >
      <AnimatePresence initial={false}>
        {notificationToasts.map((notification) => (
          <NotificationToastCard
            key={notification.id}
            notification={notification}
            onOpen={handleOpen}
            onDismiss={dismissNotificationToast}
          />
        ))}
      </AnimatePresence>
    </section>
  );
}
