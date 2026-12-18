import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { getNotificationVisualMeta } from '../components/NotificationBellDropdown';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatRelativeDate } from '../lib/format';
import { Link, useRouter } from '../lib/router';
import { getNotificationTargetRoute } from '../lib/supabase/notifications';
import type { AppNotification } from '../types/marketplace';

type NotificationFilter = 'all' | 'unread' | 'orders' | 'offers' | 'moderation';

export function NotificationsPage() {
  const { user: firebaseUser, loading: authLoading } = useFirebaseAuth();
  const {
    catalogSource,
    notifications,
    notificationsLoading,
    notificationsError,
    unreadNotificationsCount,
    notificationsRealtimeStatus,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    deleteNotification,
  } = useMarketplace();
  const { navigate } = useRouter();

  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const hasModerationAlerts = useMemo(
    () =>
      notifications.some(
        (n) =>
          n.recipientRole === 'admin' ||
          n.type === 'admin_new_order' ||
          n.type === 'admin_moderation' ||
          n.type === 'listing_moderated'
      ),
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      if (filter === 'unread') return !item.isRead;
      if (filter === 'orders') return item.entityType === 'order' && item.type !== 'admin_new_order';
      if (filter === 'offers') return item.entityType === 'offer';
      if (filter === 'moderation') {
        return (
          item.recipientRole === 'admin' ||
          item.type === 'admin_new_order' ||
          item.type === 'admin_moderation' ||
          item.type === 'listing_moderated'
        );
      }
      return true;
    });
  }, [notifications, filter]);

  if (catalogSource === 'supabase' && authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <p className="text-sm font-medium text-brand-muted">Loading your notifications…</p>
      </div>
    );
  }

  if (catalogSource === 'supabase' && !firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-brand-green-soft text-brand-green flex items-center justify-center mx-auto">
          <Bell className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="font-display font-bold text-2xl text-brand-ink">Notifications</h1>
        <p className="text-sm text-brand-muted">
          Sign in to receive real-time updates when buyers make offers, sellers counter, or COD
          orders move through delivery.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            to="/login?next=%2Fnotifications"
            className="inline-flex items-center px-5 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors"
          >
            Sign in to view notifications
          </Link>
          <Link
            to="/shop"
            className="inline-flex items-center px-4 py-2.5 rounded-lg border border-brand-border bg-brand-surface text-sm font-semibold text-brand-ink hover:bg-brand-cream transition-colors"
          >
            Browse listings
          </Link>
        </div>
      </div>
    );
  }

  const readCount = notifications.length - unreadNotificationsCount;
  const showFallbackNotice =
    catalogSource === 'supabase' &&
    Boolean(firebaseUser) &&
    (notificationsRealtimeStatus === 'CHANNEL_ERROR' || notificationsRealtimeStatus === 'TIMED_OUT');

  const handleOpenNotification = (notification: AppNotification) => {
    if (!notification.isRead) {
      void markNotificationRead(notification.id);
    }
    navigate(getNotificationTargetRoute(notification));
  };

  const runAction = async (key: string, fn: () => Promise<void>) => {
    if (busyAction) return;
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction((prev) => (prev === key ? null : prev));
    }
  };

  const roleBadgeLabel = (role: AppNotification['recipientRole']) => {
    if (role === 'seller') return 'Seller';
    if (role === 'admin') return 'Admin';
    return 'Buyer';
  };

  const filterTabs: Array<{ id: NotificationFilter; label: string }> = [
    { id: 'all', label: `All (${notifications.length})` },
    { id: 'unread', label: `Unread (${unreadNotificationsCount})` },
    { id: 'orders', label: 'Orders' },
    { id: 'offers', label: 'Offers' },
    ...(hasModerationAlerts ? [{ id: 'moderation' as const, label: 'Admin & Moderation' }] : []),
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-brand-ink">
              Notifications
            </h1>
            {unreadNotificationsCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#EF4444] text-white text-xs font-mono font-bold tabular-nums">
                {unreadNotificationsCount} new
              </span>
            )}
          </div>
          <p className="text-sm text-brand-muted">
            Live updates for your offers, counteroffers, and Cash on Delivery orders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void runAction('refresh', refreshNotifications)}
            disabled={notificationsLoading || busyAction !== null}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${notificationsLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </button>

          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={() => void runAction('markAll', markAllNotificationsRead)}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Mark all read
            </button>
          )}

          {readCount > 0 && (
            <button
              type="button"
              onClick={() => void runAction('clearRead', () => clearNotifications(true))}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-brand-border bg-brand-surface text-xs font-semibold text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5 text-brand-muted" aria-hidden="true" />
              Clear read
            </button>
          )}

          {notifications.length > 0 && (
            confirmClearAll ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#3B1219] px-2.5 py-1">
                <span className="text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                  Clear all?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClearAll(false);
                    void runAction('clearAll', () => clearNotifications(false));
                  }}
                  className="min-h-[30px] px-2.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold hover:bg-[#B91C1C] cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="min-h-[30px] px-2 rounded-lg text-xs font-semibold text-brand-ink hover:bg-brand-surface cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-brand-border bg-brand-surface text-xs font-semibold text-[#BE123C] dark:text-[#FB7185] hover:bg-[#FFE4E6]/40 dark:hover:bg-[#3F1624]/40 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear all
              </button>
            )
          )}
        </div>
      </div>

      {/* Fallback / Error Banners */}
      {showFallbackNotice && (
        <div className="rounded-xl border border-[#FCD34D]/60 bg-[#FEF3C7]/70 dark:bg-[#3A2D0B]/70 px-4 py-3 flex items-center gap-2.5 text-xs text-[#92400E] dark:text-[#FDE68A]">
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Live push updates are temporarily unavailable. THRIFTED is checking automatically in the
            background.
          </span>
        </div>
      )}

      {notificationsError && (
        <div
          role="alert"
          className="rounded-xl border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#3B1219] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#B91C1C] dark:text-[#FCA5A5]"
        >
          <span>{notificationsError}</span>
          <button
            type="button"
            onClick={() => void refreshNotifications()}
            className="px-3 py-1.5 rounded-lg bg-brand-surface border border-brand-border text-brand-ink font-semibold hover:bg-brand-cream cursor-pointer"
          >
            Try again
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter notifications"
        className="flex flex-wrap items-center gap-2 border-b border-brand-border pb-3"
      >
        {filterTabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-brand-green text-white dark:text-[#071D15]'
                  : 'bg-brand-surface border border-brand-border text-brand-muted hover:text-brand-ink hover:bg-brand-cream'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Notification List */}
      {notificationsLoading && notifications.length === 0 ? (
        <div className="rounded-2xl border border-brand-border bg-brand-surface p-10 text-center">
          <p className="text-sm font-medium text-brand-muted">Loading notifications…</p>
        </div>
      ) : filteredNotifications.length === 0 ? (
        <div className="rounded-2xl border border-brand-border bg-brand-surface p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-brand-cream text-brand-muted flex items-center justify-center mx-auto">
            <Bell className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display font-bold text-lg text-brand-ink">
              {filter === 'all' ? 'No notifications yet' : 'No matching notifications'}
            </h2>
            <p className="text-sm text-brand-muted max-w-md mx-auto">
              {filter === 'all'
                ? 'When you place a COD order or negotiate an offer on THRIFTED, real-time updates will show up here.'
                : 'Try switching filters or clearing your unread view to see earlier activity.'}
            </p>
          </div>
          <div className="pt-1">
            <Link
              to="/shop"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold transition-colors"
            >
              Browse listings
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : (
        <ul className="space-y-3">
          {filteredNotifications.map((item) => {
            const visual = getNotificationVisualMeta(item.type);
            const Icon = visual.Icon;
            return (
              <li
                key={item.id}
                className={`rounded-2xl border transition-colors ${
                  item.isRead
                    ? 'border-brand-border bg-brand-surface'
                    : 'border-brand-green/45 bg-brand-green-soft/35 dark:bg-brand-green-soft/20'
                }`}
              >
                <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => handleOpenNotification(item)}
                    className="flex items-start gap-3.5 text-left flex-1 min-w-0 cursor-pointer group"
                  >
                    <span
                      className={`mt-0.5 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${visual.badgeBgClass} ${visual.badgeTextClass}`}
                    >
                      <Icon className="w-5 h-5" aria-hidden={true} />
                    </span>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.isRead && (
                          <span
                            aria-label="Unread notification"
                            className="w-2.5 h-2.5 rounded-full bg-[#EF4444] shrink-0"
                          />
                        )}
                        <h2 className="font-display font-bold text-sm sm:text-base text-brand-ink group-hover:text-brand-green transition-colors">
                          {item.title}
                        </h2>
                        <span className="px-2 py-0.5 rounded-md bg-brand-cream border border-brand-border text-[11px] font-semibold text-brand-muted">
                          {roleBadgeLabel(item.recipientRole)}
                        </span>
                      </div>

                      <p className="text-sm text-brand-muted leading-relaxed">{item.message}</p>

                      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-brand-muted/85">
                        <span>{formatRelativeDate(item.createdAt)}</span>
                        {item.entityRef && (
                          <span className="font-mono text-[11px] text-brand-ink/80">
                            Ref: {item.entityRef}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 sm:shrink-0 pl-13 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => handleOpenNotification(item)}
                      className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg border border-brand-border bg-brand-cream/70 hover:border-brand-green text-xs font-semibold text-brand-ink transition-colors cursor-pointer"
                    >
                      <span>Open</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={() => void markNotificationRead(item.id)}
                        aria-label={`Mark "${item.title}" as read`}
                        title="Mark as read"
                        className="min-h-[36px] px-3 rounded-lg border border-brand-border bg-brand-surface hover:border-brand-green hover:text-brand-green inline-flex items-center gap-1 text-xs font-semibold text-brand-ink transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Read</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void deleteNotification(item.id)}
                      aria-label={`Delete notification "${item.title}"`}
                      title="Delete notification"
                      className="min-h-[36px] w-9 rounded-lg border border-brand-border bg-brand-surface hover:border-[#FB7185] hover:text-[#BE123C] dark:hover:text-[#FB7185] inline-flex items-center justify-center text-brand-muted transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
