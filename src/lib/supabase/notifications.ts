import type { User } from 'firebase/auth';
import type { Tables } from '../../types/database.types';
import type {
  AppNotification,
  NotificationEntityType,
  NotificationRecipientRole,
  NotificationType,
} from '../../types/marketplace';
import { getFirebaseAuth } from '../firebase/client';
import { measureRealtimeMutation, realtimeDiagnostics } from '../realtime/diagnostics';
import { getSupabaseClient } from './client';

export type DbNotificationRow = Tables<'notifications'>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_NOTIFICATION_TYPES: ReadonlySet<NotificationType> = new Set([
  'offer_received',
  'offer_accepted',
  'offer_rejected',
  'offer_countered',
  'offer_withdrawn',
  'offer_expired',
  'order_received',
  'order_confirmed',
  'order_processing',
  'order_dispatched',
  'order_delivered',
  'order_cancelled',
  'admin_new_order',
  'admin_moderation',
  'listing_moderated',
]);

const VALID_ENTITY_TYPES: ReadonlySet<NotificationEntityType> = new Set([
  'offer',
  'order',
  'listing',
]);

const VALID_ROLES: ReadonlySet<NotificationRecipientRole> = new Set([
  'buyer',
  'seller',
  'admin',
]);

function normalizeNotificationType(value: string): NotificationType {
  return VALID_NOTIFICATION_TYPES.has(value as NotificationType)
    ? (value as NotificationType)
    : 'order_confirmed';
}

function normalizeEntityType(value: string): NotificationEntityType {
  return VALID_ENTITY_TYPES.has(value as NotificationEntityType)
    ? (value as NotificationEntityType)
    : 'order';
}

function normalizeRecipientRole(value: string): NotificationRecipientRole {
  return VALID_ROLES.has(value as NotificationRecipientRole)
    ? (value as NotificationRecipientRole)
    : 'buyer';
}

export function mapDbNotificationToApp(row: DbNotificationRow): AppNotification {
  return {
    id: row.id,
    recipientUid: row.recipient_uid,
    recipientRole: normalizeRecipientRole(row.recipient_role),
    type: normalizeNotificationType(row.type),
    title: row.title,
    message: row.message,
    entityType: normalizeEntityType(row.entity_type),
    entityId: row.entity_id,
    entityRef: row.entity_ref ?? undefined,
    isRead: Boolean(row.is_read),
    readAt: row.read_at ?? undefined,
    createdAt: row.created_at,
  };
}

export function getNotificationTargetRoute(
  notification: Pick<
    AppNotification,
    'type' | 'entityType' | 'entityId' | 'entityRef' | 'recipientRole'
  >
): string {
  if (notification.recipientRole === 'admin') {
    if (notification.entityType === 'order') return '/admin?section=orders';
    if (notification.entityType === 'listing') return '/admin?section=inventory';
    return '/admin';
  }

  if (notification.entityType === 'order') {
    if (notification.recipientRole === 'seller') {
      return '/seller/dashboard';
    }
    if (notification.entityRef) {
      return `/order-confirmation/${encodeURIComponent(notification.entityRef)}`;
    }
    return '/orders';
  }

  if (notification.entityType === 'offer') {
    if (notification.recipientRole === 'seller') {
      return '/seller/dashboard';
    }
    return '/offers';
  }

  if (notification.entityType === 'listing') {
    if (notification.recipientRole === 'seller') {
      return '/seller/dashboard';
    }
    return `/product/${encodeURIComponent(notification.entityId)}`;
  }

  return '/notifications';
}

export function upsertNotificationItem(
  list: readonly AppNotification[],
  incoming: AppNotification
): AppNotification[] {
  const withoutDuplicate = list.filter((item) => item.id !== incoming.id);
  return [incoming, ...withoutDuplicate].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function removeNotificationItem(
  list: readonly AppNotification[],
  notificationId: string
): AppNotification[] {
  return list.filter((item) => item.id !== notificationId);
}

export function countUnreadNotifications(list: readonly AppNotification[]): number {
  return list.reduce((count, item) => (item.isRead ? count : count + 1), 0);
}

export function applyMarkNotificationRead(
  list: readonly AppNotification[],
  notificationId: string,
  readAt: string = new Date().toISOString()
): AppNotification[] {
  return list.map((item) =>
    item.id === notificationId
      ? { ...item, isRead: true, readAt: item.readAt ?? readAt }
      : item
  );
}

export function applyMarkAllNotificationsRead(
  list: readonly AppNotification[],
  readAt: string = new Date().toISOString()
): AppNotification[] {
  return list.map((item) =>
    item.isRead ? item : { ...item, isRead: true, readAt: item.readAt ?? readAt }
  );
}

type FirebaseIdentity = Pick<User, 'uid'>;

export interface NotificationsBackend {
  listNotifications(uid: string, limit: number): Promise<DbNotificationRow[]>;
  countUnread(uid: string): Promise<number>;
  markRead(notificationId: string): Promise<DbNotificationRow>;
  markAllRead(): Promise<number>;
  clearNotifications(readOnly: boolean): Promise<number>;
  deleteNotification(uid: string, notificationId: string): Promise<void>;
}

export interface NotificationsServiceDependencies {
  getCurrentUser(): FirebaseIdentity | null;
  backend: NotificationsBackend;
}

export function createNotificationsService(dependencies: NotificationsServiceDependencies) {
  function requireSignedInUser(): FirebaseIdentity {
    const user = dependencies.getCurrentUser();
    if (!user?.uid) {
      throw new Error('Sign in with your THRIFTED account to view notifications.');
    }
    return user;
  }

  return {
    async fetchNotifications(limit = 50): Promise<AppNotification[]> {
      const user = requireSignedInUser();
      const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 200);
      const rows = await dependencies.backend.listNotifications(user.uid, safeLimit);
      return rows.map(mapDbNotificationToApp);
    },

    async fetchUnreadNotificationCount(): Promise<number> {
      const user = requireSignedInUser();
      return dependencies.backend.countUnread(user.uid);
    },

    async markNotificationAsRead(notificationId: string): Promise<AppNotification> {
      requireSignedInUser();
      if (!UUID_PATTERN.test(notificationId)) {
        throw new Error('Invalid notification identifier.');
      }
      const row = await dependencies.backend.markRead(notificationId);
      return mapDbNotificationToApp(row);
    },

    async markAllNotificationsAsRead(): Promise<number> {
      requireSignedInUser();
      return dependencies.backend.markAllRead();
    },

    async clearUserNotifications(readOnly = false): Promise<number> {
      requireSignedInUser();
      return dependencies.backend.clearNotifications(Boolean(readOnly));
    },

    async deleteUserNotification(notificationId: string): Promise<void> {
      const user = requireSignedInUser();
      if (!UUID_PATTERN.test(notificationId)) {
        throw new Error('Invalid notification identifier.');
      }
      await dependencies.backend.deleteNotification(user.uid, notificationId);
    },
  };
}

export type RealtimeSubscriptionStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';

export interface RealtimeNotificationEventHandlers {
  uid: string;
  getIdToken: () => Promise<string | null>;
  onInsert: (notification: AppNotification) => void;
  onUpdate: (notification: AppNotification) => void;
  onDelete: (notificationId: string) => void;
  onStatusChange?: (status: RealtimeSubscriptionStatus) => void;
}

export interface RealtimeChannelLike {
  on(
    type: 'postgres_changes',
    filter: {
      event: '*' | 'INSERT' | 'UPDATE' | 'DELETE';
      schema: string;
      table: string;
      filter?: string;
    },
    callback: (payload: {
      eventType: string;
      new?: Record<string, unknown>;
      old?: Record<string, unknown>;
    }) => void
  ): RealtimeChannelLike;
  subscribe(callback?: (status: string, err?: Error) => void): RealtimeChannelLike;
}

export interface RealtimeClientLike {
  realtime: {
    setAuth(token: string | null): Promise<void> | void;
  };
  channel(name: string): RealtimeChannelLike;
  removeChannel(channel: RealtimeChannelLike): Promise<unknown> | unknown;
}

export function createRealtimeNotificationsSubscriber(client: RealtimeClientLike) {
  return function subscribeToUserNotifications(
    handlers: RealtimeNotificationEventHandlers
  ): () => Promise<void> {
    const cleanUid = handlers.uid.trim();
    if (!cleanUid) {
      return async () => {};
    }

    let disposed = false;
    let activeChannel: RealtimeChannelLike | null = null;

    const handlePayload = (payload: {
      eventType: string;
      new?: Record<string, unknown>;
      old?: Record<string, unknown>;
    }) => {
      if (disposed) return;

      if (payload.eventType === 'INSERT' && payload.new) {
        const row = payload.new as unknown as DbNotificationRow;
        if (row.recipient_uid !== cleanUid) return;
        realtimeDiagnostics.recordEventReceived('notifications', row.created_at);
        handlers.onInsert(mapDbNotificationToApp(row));
        return;
      }

      if (payload.eventType === 'UPDATE' && payload.new) {
        const row = payload.new as unknown as DbNotificationRow;
        if (row.recipient_uid !== cleanUid) return;
        realtimeDiagnostics.recordEventReceived('notifications', row.read_at ?? row.created_at);
        handlers.onUpdate(mapDbNotificationToApp(row));
        return;
      }

      if (payload.eventType === 'DELETE' && payload.old) {
        const deletedId = payload.old.id;
        const recipientUid = payload.old.recipient_uid;
        if (typeof recipientUid === 'string' && recipientUid !== cleanUid) return;
        if (typeof deletedId === 'string') {
          realtimeDiagnostics.recordEventReceived('notifications');
          handlers.onDelete(deletedId);
        }
      }
    };

    void (async () => {
      try {
        const token = await handlers.getIdToken();
        if (disposed) return;
        await client.realtime.setAuth(token);
        if (disposed) return;

        const channel = client
          .channel(`notifications:${cleanUid}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'notifications',
              filter: `recipient_uid=eq.${cleanUid}`,
            },
            handlePayload
          )
          .subscribe((status) => {
            if (disposed) return;
            if (
              status === 'SUBSCRIBED' ||
              status === 'CHANNEL_ERROR' ||
              status === 'TIMED_OUT' ||
              status === 'CLOSED'
            ) {
              realtimeDiagnostics.recordSubscriptionStatus('notifications', status);
              handlers.onStatusChange?.(status);
            }
          });

        if (disposed) {
          await client.removeChannel(channel);
          return;
        }
        activeChannel = channel;
      } catch {
        if (!disposed) {
          realtimeDiagnostics.recordSubscriptionStatus('notifications', 'CHANNEL_ERROR');
          handlers.onStatusChange?.('CHANNEL_ERROR');
        }
      }
    })();

    return async () => {
      disposed = true;
      const channelToRemove = activeChannel;
      activeChannel = null;
      if (channelToRemove) {
        await client.removeChannel(channelToRemove);
      }
    };
  };
}

const defaultNotificationsService = createNotificationsService({
  getCurrentUser: () => getFirebaseAuth().currentUser,
  backend: {
    async listNotifications(uid, limit) {
      const { data, error } = await getSupabaseClient()
        .from('notifications')
        .select('*')
        .eq('recipient_uid', uid)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw new Error(error.message);
      return (data ?? []) as DbNotificationRow[];
    },

    async countUnread(uid) {
      const { count, error } = await getSupabaseClient()
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_uid', uid)
        .eq('is_read', false);

      if (error) throw new Error(error.message);
      return count ?? 0;
    },

    async markRead(notificationId) {
      return measureRealtimeMutation('notification.markRead', async () => {
        const { data, error } = await getSupabaseClient().rpc('mark_notification_read', {
          p_notification_id: notificationId,
        });

        if (error) throw new Error(error.message);
        return data as DbNotificationRow;
      });
    },

    async markAllRead() {
      return measureRealtimeMutation('notification.markAllRead', async () => {
        const { data, error } = await getSupabaseClient().rpc('mark_all_notifications_read');
        if (error) throw new Error(error.message);
        return typeof data === 'number' ? data : 0;
      });
    },

    async clearNotifications(readOnly) {
      return measureRealtimeMutation('notification.clear', async () => {
        const { data, error } = await getSupabaseClient().rpc('clear_notifications', {
          p_read_only: readOnly,
        });
        if (error) throw new Error(error.message);
        return typeof data === 'number' ? data : 0;
      });
    },

    async deleteNotification(uid, notificationId) {
      return measureRealtimeMutation('notification.delete', async () => {
        const { error } = await getSupabaseClient()
          .from('notifications')
          .delete()
          .eq('id', notificationId)
          .eq('recipient_uid', uid);

        if (error) throw new Error(error.message);
      });
    },
  },
});

export const fetchUserNotifications = (limit = 50) =>
  defaultNotificationsService.fetchNotifications(limit);
export const fetchUnreadNotificationCount = () =>
  defaultNotificationsService.fetchUnreadNotificationCount();
export const markNotificationAsRead = (notificationId: string) =>
  defaultNotificationsService.markNotificationAsRead(notificationId);
export const markAllNotificationsAsRead = () =>
  defaultNotificationsService.markAllNotificationsAsRead();
export const clearUserNotifications = (readOnly = false) =>
  defaultNotificationsService.clearUserNotifications(readOnly);
export const deleteUserNotification = (notificationId: string) =>
  defaultNotificationsService.deleteUserNotification(notificationId);

export function subscribeToUserNotifications(
  handlers: RealtimeNotificationEventHandlers
): () => Promise<void> {
  const client = getSupabaseClient();
  const subscribe = createRealtimeNotificationsSubscriber(
    client as unknown as RealtimeClientLike
  );
  return subscribe(handlers);
}

export async function refreshRealtimeAuth(token: string | null): Promise<void> {
  try {
    await getSupabaseClient().realtime.setAuth(token);
  } catch {
    // Ignore when Supabase is not configured or uninitialized
  }
}

export async function clearRealtimeAuth(): Promise<void> {
  await refreshRealtimeAuth(null);
}
