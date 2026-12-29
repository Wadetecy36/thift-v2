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
import { EmptyStateCard, StatusTag } from '../components/ui/Primitives';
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
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <EmptyStateCard
          icon={Bell}
          title="Notifications"
          description="Sign in to receive real-time updates when buyers make offers, sellers counter, or COD orders move through delivery."
          primaryAction={{ label: 'Sign in to view notifications', to: '/login?next=%2Fnotifications' }}
          secondaryAction={{ label: 'Browse listings', to: '/shop' }}
        />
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-brand-border">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="type-h1">Notifications</h1>
            {unreadNotificationsCount > 0 && (
              <StatusTag tone="danger" className="font-mono tabular-nums">
                {unreadNotificationsCount} new
              </StatusTag>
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
              <div className="inline-flex items-center gap-1.5 rounded-xl border-2 border-brand-terracotta/50 bg-[var(--th-accent-terracotta-soft)] px-2.5 py-1">
                <span className="text-xs font-semibold text-[var(--th-accent-terracotta-soft-ink)]">
                  Clear all?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClearAll(false);
                    void runAction('clearAll', () => clearNotifications(false));
                  }}
                  className="min-h-[30px] px-2.5 rounded-lg bg-brand-terracotta text-brand-terracotta-fg text-xs font-bold hover:opacity-90 cursor-pointer"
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
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border-2 border-brand-border bg-brand-surface text-xs font-semibold text-brand-terracotta hover:bg-[var(--th-accent-terracotta-soft)] transition-colors cursor-pointer disabled:opacity-50"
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
        <div className="rounded-xl border-2 border-[var(--th-status-warning-border)] bg-[var(--th-status-warning-bg)] px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-[var(--th-status-warning-ink)]">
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
          className="rounded-xl border-2 border-brand-terracotta/50 bg-[var(--th-accent-terracotta-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-medium text-[var(--th-accent-terracotta-soft-ink)]"
        >
          <span>{notificationsError}</span>
          <button
            type="button"
            onClick={() => void refreshNotifications()}
            className="px-3 py-1.5 rounded-lg bg-brand-surface border-2 border-brand-border text-brand-ink font-semibold hover:bg-brand-cream cursor-pointer"
          >
            Try again
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter notifications"
        className="flex flex-wrap items-center gap-2 border-b-2 border-brand-border pb-3"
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
                  ? 'bg-brand-green text-brand-primary-fg border-2 border-brand-border-strong'
                  : 'bg-brand-surface border-2 border-brand-border text-brand-muted hover:text-brand-ink hover:bg-brand-cream'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Notification List */}
      {notificationsLoading && notifications.length === 0 ? (
        <div className="ui-card p-10 text-center">
          <p className="text-sm font-medium text-brand-muted">Loading notifications…</p>
        </div>
      ) : filteredNotifications.length === 0 ? (
        <EmptyStateCard
          icon={Bell}
          title={filter === 'all' ? 'No notifications yet' : 'No matching notifications'}
          description={
            filter === 'all'
              ? 'When you place a COD order or negotiate an offer on THRIFTED, real-time updates will show up here.'
              : 'Try switching filters or clearing your unread view to see earlier activity.'
          }
          primaryAction={{ label: 'Browse listings', to: '/shop' }}
          tone="neutral"
        />
      ) : (
        <ul className="space-y-3">
          {filteredNotifications.map((item) => {
            const visual = getNotificationVisualMeta(item.type);
            const Icon = visual.Icon;
            return (
              <li
                key={item.id}
                className={`rounded-xl border transition-colors ${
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
                          <StatusTag tone="brand">New</StatusTag>
                        )}
                        <h2 className="font-display font-bold text-sm sm:text-base text-brand-ink group-hover:text-brand-green transition-colors break-anywhere">
                          {item.title}
                        </h2>
                        <StatusTag tone="neutral">{roleBadgeLabel(item.recipientRole)}</StatusTag>
                      </div>

                      <p className="text-sm text-brand-muted leading-relaxed break-anywhere">{item.message}</p>

                      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-brand-muted/85">
                        <span>{formatRelativeDate(item.createdAt)}</span>
                        {item.entityRef && (
                          <span className="font-mono text-[11px] text-brand-ink/80 break-anywhere">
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
                      className="min-h-[36px] w-9 rounded-lg border-2 border-brand-border bg-brand-surface hover:border-brand-terracotta hover:text-brand-terracotta inline-flex items-center justify-center text-brand-muted transition-colors cursor-pointer"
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
