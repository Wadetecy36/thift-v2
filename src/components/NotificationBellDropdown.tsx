import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  Handshake,
  Package,
  ShieldAlert,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatRelativeDate } from '../lib/format';
import { Link, useRouter } from '../lib/router';
import { getNotificationTargetRoute } from '../lib/supabase/notifications';
import type { AppNotification, NotificationType } from '../types/marketplace';

export interface NotificationVisualMeta {
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  badgeBgClass: string;
  badgeTextClass: string;
  categoryLabel: string;
}

export function getNotificationVisualMeta(type: NotificationType): NotificationVisualMeta {
  if (
    type === 'offer_received' ||
    type === 'offer_countered' ||
    type === 'offer_accepted'
  ) {
    return {
      Icon: Handshake,
      badgeBgClass: 'bg-[#FEF3C7] dark:bg-[#3A2D0B]',
      badgeTextClass: 'text-[#B45309] dark:text-[#FACC15]',
      categoryLabel: 'Offer',
    };
  }

  if (type === 'offer_rejected' || type === 'offer_withdrawn' || type === 'offer_expired') {
    return {
      Icon: XCircle,
      badgeBgClass: 'bg-[#FFE4E6] dark:bg-[#3F1624]',
      badgeTextClass: 'text-[#BE123C] dark:text-[#FB7185]',
      categoryLabel: 'Offer',
    };
  }

  if (type === 'order_cancelled') {
    return {
      Icon: XCircle,
      badgeBgClass: 'bg-[#FFE4E6] dark:bg-[#3F1624]',
      badgeTextClass: 'text-[#BE123C] dark:text-[#FB7185]',
      categoryLabel: 'Order',
    };
  }

  if (type === 'admin_new_order' || type === 'admin_moderation' || type === 'listing_moderated') {
    return {
      Icon: ShieldAlert,
      badgeBgClass: 'bg-[#E0F2FE] dark:bg-[#0E2F47]',
      badgeTextClass: 'text-[#0369A1] dark:text-[#38BDF8]',
      categoryLabel: type === 'listing_moderated' ? 'Listing' : 'Admin',
    };
  }

  return {
    Icon: Package,
    badgeBgClass: 'bg-brand-green-soft',
    badgeTextClass: 'text-brand-green',
    categoryLabel: 'Order',
  };
}

interface NotificationBellDropdownProps {
  buttonClassName?: string;
}

export function NotificationBellDropdown({ buttonClassName }: NotificationBellDropdownProps) {
  const { user: firebaseUser } = useFirebaseAuth();
  const {
    catalogSource,
    notifications,
    notificationsLoading,
    unreadNotificationsCount,
    notificationsRealtimeStatus,
    markNotificationRead,
    markAllNotificationsRead,
  } = useMarketplace();
  const { pathname, navigate } = useRouter();
  const [open, setOpen] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const recentNotifications = notifications.slice(0, 8);
  const needsSignIn = catalogSource === 'supabase' && !firebaseUser;
  const showFallbackNote =
    catalogSource === 'supabase' &&
    Boolean(firebaseUser) &&
    (notificationsRealtimeStatus === 'CHANNEL_ERROR' || notificationsRealtimeStatus === 'TIMED_OUT');

  const handleOpenNotification = (notification: AppNotification) => {
    setOpen(false);
    if (!notification.isRead) {
      void markNotificationRead(notification.id);
    }
    navigate(getNotificationTargetRoute(notification));
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadNotificationsCount === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
    } finally {
      setMarkingAll(false);
    }
  };

  const badgeLabel = unreadNotificationsCount > 99 ? '99+' : String(unreadNotificationsCount);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        aria-label={`Notifications (${unreadNotificationsCount} unread)`}
        title="Notifications"
        className={
          buttonClassName ||
          `relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer ${
            open || pathname === '/notifications'
              ? 'text-brand-green bg-brand-green-soft'
              : 'text-brand-ink sm:text-brand-muted hover:text-brand-ink hover:bg-brand-cream'
          }`
        }
      >
        <Bell className="w-[19px] h-[19px] sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
        {unreadNotificationsCount > 0 && (
          <span className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white text-[9.5px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
            {badgeLabel}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          className="fixed inset-x-3 top-[calc(3.6rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 z-50 rounded-2xl border border-brand-border bg-brand-surface text-brand-ink shadow-2xl overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-brand-border flex items-center justify-between gap-2 bg-brand-cream/60">
            <div className="flex items-center gap-2 min-w-0">
              <h2 id={titleId} className="font-display font-bold text-sm text-brand-ink truncate">
                Notifications
              </h2>
              {unreadNotificationsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#EF4444]/15 text-[#DC2626] dark:text-[#FCA5A5] text-[11px] font-mono font-bold tabular-nums">
                  {unreadNotificationsCount} unread
                </span>
              )}
            </div>

            {unreadNotificationsCount > 0 && !needsSignIn && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                disabled={markingAll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-brand-green hover:bg-brand-green-soft transition-colors cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>

          {showFallbackNote && (
            <div className="px-4 py-2 bg-[#FEF3C7]/70 dark:bg-[#3A2D0B]/70 border-b border-brand-border flex items-center gap-2 text-[11px] text-[#92400E] dark:text-[#FDE68A]">
              <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Reconnecting live updates — syncing automatically.</span>
            </div>
          )}

          {needsSignIn ? (
            <div className="p-6 text-center space-y-3">
              <div className="w-10 h-10 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center mx-auto">
                <Bell className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-brand-ink">Stay updated on offers & orders</p>
                <p className="text-xs text-brand-muted">
                  Sign in to see live notifications for your purchases, offers, and listings.
                </p>
              </div>
              <Link
                to="/login?next=%2Fnotifications"
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-center min-h-[38px] px-4 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold transition-colors"
              >
                Sign in
              </Link>
            </div>
          ) : notificationsLoading && recentNotifications.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-xs font-medium text-brand-muted">Loading notifications…</p>
            </div>
          ) : recentNotifications.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <div className="w-10 h-10 rounded-xl bg-brand-cream text-brand-muted flex items-center justify-center mx-auto">
                <Bell className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-brand-ink">All caught up</p>
              <p className="text-xs text-brand-muted">
                Offer replies, COD order updates, and seller alerts will appear here.
              </p>
            </div>
          ) : (
            <ul className="max-h-[60vh] sm:max-h-96 overflow-y-auto divide-y divide-brand-border">
              {recentNotifications.map((item) => {
                const visual = getNotificationVisualMeta(item.type);
                const Icon = visual.Icon;
                return (
                  <li
                    key={item.id}
                    className={`group relative transition-colors ${
                      item.isRead
                        ? 'bg-brand-surface hover:bg-brand-cream/50'
                        : 'bg-brand-green-soft/35 hover:bg-brand-green-soft/55'
                    }`}
                  >
                    <div className="flex items-start gap-3 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleOpenNotification(item)}
                        className="flex items-start gap-3 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <span
                          className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${visual.badgeBgClass} ${visual.badgeTextClass}`}
                        >
                          <Icon className="w-4 h-4" aria-hidden={true} />
                        </span>
                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            {!item.isRead && (
                              <span
                                aria-label="Unread"
                                className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0"
                              />
                            )}
                            <p className="text-xs font-bold text-brand-ink truncate">{item.title}</p>
                          </div>
                          <p className="text-xs text-brand-muted line-clamp-2 leading-relaxed">
                            {item.message}
                          </p>
                          <p className="text-[11px] font-medium text-brand-muted/85">
                            {formatRelativeDate(item.createdAt)}
                          </p>
                        </div>
                      </button>

                      {!item.isRead && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void markNotificationRead(item.id);
                          }}
                          aria-label={`Mark "${item.title}" as read`}
                          title="Mark as read"
                          className="shrink-0 w-7 h-7 rounded-lg inline-flex items-center justify-center text-brand-muted hover:text-brand-green hover:bg-brand-surface transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="px-4 py-2.5 border-t border-brand-border bg-brand-cream/40 flex items-center justify-between gap-2">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-bold text-brand-green hover:bg-brand-green-soft transition-colors"
            >
              <span>View all notifications</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
