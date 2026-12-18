import type {
  AppNotification,
  NotificationPreferences,
  NotificationType,
} from '../types/marketplace';

export const TOASTABLE_NOTIFICATION_TYPES: ReadonlySet<NotificationType> = new Set([
  'offer_countered',
  'offer_received',
  'offer_accepted',
  'offer_rejected',
  'offer_withdrawn',
  'offer_expired',
  'order_received',
  'order_confirmed',
  'order_processing',
  'order_dispatched',
  'order_delivered',
  'order_cancelled',
  'listing_moderated',
  'admin_new_order',
  'admin_moderation',
]);

const MAX_SEEN_IDS = 500;
const CRITICAL_FLOW_ROUTE_PREFIXES = ['/checkout'];

export function isToastEligibleNotification(
  notification: AppNotification,
  activeUid: string | null,
  prefs?: NotificationPreferences
): boolean {
  if (!notification.id || !notification.title) return false;
  if (notification.isRead) return false;
  if (!TOASTABLE_NOTIFICATION_TYPES.has(notification.type)) return false;

  if (activeUid !== null && notification.recipientUid !== activeUid) {
    return false;
  }

  if (prefs) {
    if (notification.entityType === 'offer' && !prefs.offerUpdates) {
      return false;
    }
    if (
      notification.entityType === 'order' &&
      notification.type !== 'admin_new_order' &&
      !prefs.orderUpdates
    ) {
      return false;
    }
  }

  return true;
}

export function shouldDisplayToastOnRoute(pathname: string): boolean {
  const normalized = pathname.trim().toLowerCase();
  return !CRITICAL_FLOW_ROUTE_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

export function isNotificationOnActiveTargetPage(
  notification: AppNotification,
  pathname: string
): boolean {
  const normalized = pathname.trim().toLowerCase();
  if (normalized === '/notifications') return true;
  if (
    notification.entityType === 'offer' &&
    notification.recipientRole === 'buyer' &&
    normalized === '/offers'
  ) {
    return false; // Buyers actively watching /offers still appreciate a clear toast banner if desired
  }
  return false;
}

export class NotificationToastTracker {
  private currentUid: string | null = null;
  private baselineSeeded = false;
  private seenIds: Set<string> = new Set();

  getActiveUid(): string | null {
    return this.currentUid;
  }

  isBaselineSeeded(): boolean {
    return this.baselineSeeded;
  }

  hasSeen(id: string): boolean {
    return this.seenIds.has(id);
  }

  reset(nextUid: string | null = null): void {
    this.currentUid = nextUid;
    this.baselineSeeded = false;
    this.seenIds.clear();
  }

  private rememberId(id: string): void {
    if (this.seenIds.has(id)) return;
    if (this.seenIds.size >= MAX_SEEN_IDS) {
      const oldest = this.seenIds.values().next().value;
      if (oldest !== undefined) {
        this.seenIds.delete(oldest);
      }
    }
    this.seenIds.add(id);
  }

  seedBaseline(uid: string | null, notifications: readonly AppNotification[]): void {
    if (this.currentUid !== uid) {
      this.reset(uid);
    }
    for (const item of notifications) {
      if (item.id) {
        this.rememberId(item.id);
      }
    }
    this.baselineSeeded = true;
  }

  collectRealtimeInsertToast(
    uid: string | null,
    incoming: AppNotification,
    options?: {
      enforceRecipientUid?: boolean;
      prefs?: NotificationPreferences;
      pathname?: string;
    }
  ): AppNotification | null {
    if (this.currentUid !== uid) {
      return null;
    }
    if (!incoming.id || this.seenIds.has(incoming.id)) {
      return null;
    }

    this.rememberId(incoming.id);

    const allowPopupOnRoute =
      options?.pathname === undefined || shouldDisplayToastOnRoute(options.pathname);
    if (!allowPopupOnRoute) {
      return null;
    }

    const expectedUid = options?.enforceRecipientUid ? uid : null;
    if (!isToastEligibleNotification(incoming, expectedUid, options?.prefs)) {
      return null;
    }

    return incoming;
  }

  collectNewToasts(
    uid: string | null,
    incoming: readonly AppNotification[],
    options?: {
      enforceRecipientUid?: boolean;
      prefs?: NotificationPreferences;
      pathname?: string;
    }
  ): AppNotification[] {
    if (this.currentUid !== uid || !this.baselineSeeded) {
      return [];
    }

    const expectedUid = options?.enforceRecipientUid ? uid : null;
    const allowPopupOnRoute =
      options?.pathname === undefined || shouldDisplayToastOnRoute(options.pathname);

    const fresh: AppNotification[] = [];
    for (const item of incoming) {
      if (!item.id || this.seenIds.has(item.id)) {
        continue;
      }

      this.rememberId(item.id);

      if (!allowPopupOnRoute) {
        continue;
      }

      if (isToastEligibleNotification(item, expectedUid, options?.prefs)) {
        fresh.push(item);
      }
    }

    return fresh.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
}

export function mergeToastQueue(
  current: readonly AppNotification[],
  incoming: readonly AppNotification[],
  maxVisible = 3
): AppNotification[] {
  if (incoming.length === 0) return [...current];
  const byId = new Map<string, AppNotification>();
  for (const item of incoming) {
    byId.set(item.id, item);
  }
  for (const item of current) {
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).slice(0, maxVisible);
}
