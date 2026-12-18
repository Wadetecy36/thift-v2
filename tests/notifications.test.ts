import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '../src/lib/marketplaceRules';
import {
  mergeToastQueue,
  NotificationToastTracker,
  shouldDisplayToastOnRoute,
} from '../src/lib/notificationToasts';
import {
  applyMarkAllNotificationsRead,
  applyMarkNotificationRead,
  countUnreadNotifications,
  createNotificationsService,
  createRealtimeNotificationsSubscriber,
  getNotificationTargetRoute,
  mapDbNotificationToApp,
  removeNotificationItem,
  upsertNotificationItem,
  type DbNotificationRow,
  type NotificationsBackend,
  type RealtimeChannelLike,
  type RealtimeClientLike,
} from '../src/lib/supabase/notifications';
import type { AppNotification } from '../src/types/marketplace';

const NOTIFICATION_ID_1 = '91000000-0000-0000-0000-000000000001';
const NOTIFICATION_ID_2 = '91000000-0000-0000-0000-000000000002';
const OFFER_ID = '31000000-0000-0000-0000-000000000001';
const ORDER_ID = '51000000-0000-0000-0000-000000000001';
const LISTING_ID = '21000000-0000-0000-0000-000000000001';

function makeDbNotification(overrides: Partial<DbNotificationRow> = {}): DbNotificationRow {
  return {
    id: NOTIFICATION_ID_1,
    recipient_uid: 'buyer-uid-1',
    recipient_role: 'buyer',
    type: 'offer_countered',
    title: 'Counteroffer received',
    message: 'The seller countered at GH₵ 180.00 for "Vintage Levi Denim Jacket".',
    entity_type: 'offer',
    entity_id: OFFER_ID,
    entity_ref: null,
    offer_id: OFFER_ID,
    order_id: null,
    listing_id: null,
    dedupe_key: 'offer_event:evt-1:buyer:buyer-uid-1',
    is_read: false,
    read_at: null,
    created_at: '2026-12-17T12:00:00.000Z',
    ...overrides,
  };
}

test('mapDbNotificationToApp maps database columns and normalizes optional fields', () => {
  const row = makeDbNotification({
    type: 'order_dispatched',
    entity_type: 'order',
    entity_id: ORDER_ID,
    entity_ref: 'THR-20261217-ABCD1234EFGH5678',
    offer_id: null,
    order_id: ORDER_ID,
  });

  const mapped = mapDbNotificationToApp(row);
  assert.equal(mapped.id, NOTIFICATION_ID_1);
  assert.equal(mapped.recipientUid, 'buyer-uid-1');
  assert.equal(mapped.recipientRole, 'buyer');
  assert.equal(mapped.type, 'order_dispatched');
  assert.equal(mapped.entityType, 'order');
  assert.equal(mapped.entityId, ORDER_ID);
  assert.equal(mapped.entityRef, 'THR-20261217-ABCD1234EFGH5678');
  assert.equal(mapped.isRead, false);
  assert.equal(mapped.readAt, undefined);
});

test('getNotificationTargetRoute routes buyer, seller, and admin notifications cleanly including deleted entity fallbacks', () => {
  assert.equal(
    getNotificationTargetRoute({
      type: 'offer_accepted',
      entityType: 'offer',
      entityId: OFFER_ID,
      recipientRole: 'buyer',
    }),
    '/offers'
  );

  assert.equal(
    getNotificationTargetRoute({
      type: 'offer_received',
      entityType: 'offer',
      entityId: OFFER_ID,
      recipientRole: 'seller',
    }),
    '/seller/dashboard'
  );

  assert.equal(
    getNotificationTargetRoute({
      type: 'order_confirmed',
      entityType: 'order',
      entityId: ORDER_ID,
      entityRef: 'THR-20261217-ORDER1',
      recipientRole: 'buyer',
    }),
    '/order-confirmation/THR-20261217-ORDER1'
  );

  assert.equal(
    getNotificationTargetRoute({
      type: 'order_cancelled',
      entityType: 'order',
      entityId: ORDER_ID,
      recipientRole: 'buyer',
    }),
    '/orders'
  );

  assert.equal(
    getNotificationTargetRoute({
      type: 'order_received',
      entityType: 'order',
      entityId: ORDER_ID,
      entityRef: 'THR-20261217-ORDER1',
      recipientRole: 'seller',
    }),
    '/seller/dashboard'
  );

  assert.equal(
    getNotificationTargetRoute({
      type: 'admin_new_order',
      entityType: 'order',
      entityId: ORDER_ID,
      entityRef: 'THR-20261217-ORDER1',
      recipientRole: 'admin',
    }),
    '/admin?section=orders'
  );

  assert.equal(
    getNotificationTargetRoute({
      type: 'admin_moderation',
      entityType: 'listing',
      entityId: LISTING_ID,
      recipientRole: 'admin',
    }),
    '/admin?section=inventory'
  );

  assert.equal(
    getNotificationTargetRoute({
      type: 'listing_moderated',
      entityType: 'listing',
      entityId: LISTING_ID,
      recipientRole: 'seller',
    }),
    '/seller/dashboard'
  );
});

test('notification state helpers deduplicate by id, maintain chronological order, and update unread count', () => {
  const older = mapDbNotificationToApp(
    makeDbNotification({
      id: NOTIFICATION_ID_1,
      created_at: '2026-12-17T10:00:00.000Z',
      is_read: false,
    })
  );
  const newer = mapDbNotificationToApp(
    makeDbNotification({
      id: NOTIFICATION_ID_2,
      type: 'order_confirmed',
      title: 'Order confirmed',
      entity_type: 'order',
      entity_id: ORDER_ID,
      offer_id: null,
      order_id: ORDER_ID,
      created_at: '2026-12-17T12:00:00.000Z',
      is_read: false,
    })
  );

  let state: AppNotification[] = upsertNotificationItem([], older);
  state = upsertNotificationItem(state, newer);
  // Simulate duplicate delivery of the same notification event
  state = upsertNotificationItem(state, newer);

  assert.equal(state.length, 2);
  assert.deepEqual(
    state.map((n) => n.id),
    [NOTIFICATION_ID_2, NOTIFICATION_ID_1]
  );
  assert.equal(countUnreadNotifications(state), 2);

  // Mark individual notification read
  state = applyMarkNotificationRead(state, NOTIFICATION_ID_2, '2026-12-17T12:05:00.000Z');
  assert.equal(countUnreadNotifications(state), 1);
  assert.equal(state[0]?.isRead, true);
  assert.equal(state[0]?.readAt, '2026-12-17T12:05:00.000Z');

  // Mark all read
  state = applyMarkAllNotificationsRead(state, '2026-12-17T12:10:00.000Z');
  assert.equal(countUnreadNotifications(state), 0);

  // Remove one
  state = removeNotificationItem(state, NOTIFICATION_ID_1);
  assert.equal(state.length, 1);
  assert.equal(state[0]?.id, NOTIFICATION_ID_2);
});

test('createNotificationsService requires signed-in user, validates UUIDs, and delegates read/clear mutations', async () => {
  let signedInUid: string | null = null;
  let storedRows: DbNotificationRow[] = [
    makeDbNotification({ id: NOTIFICATION_ID_1, is_read: false }),
    makeDbNotification({
      id: NOTIFICATION_ID_2,
      type: 'order_confirmed',
      entity_type: 'order',
      entity_id: ORDER_ID,
      offer_id: null,
      order_id: ORDER_ID,
      is_read: true,
      read_at: '2026-12-17T11:30:00.000Z',
    }),
  ];

  const backend: NotificationsBackend = {
    async listNotifications(uid) {
      return storedRows.filter((row) => row.recipient_uid === uid);
    },
    async countUnread(uid) {
      return storedRows.filter((row) => row.recipient_uid === uid && !row.is_read).length;
    },
    async markRead(notificationId) {
      const target = storedRows.find((row) => row.id === notificationId);
      if (!target) throw new Error('Not found');
      target.is_read = true;
      target.read_at = '2026-12-17T12:00:00.000Z';
      return { ...target };
    },
    async markAllRead() {
      let updated = 0;
      storedRows = storedRows.map((row) => {
        if (!row.is_read) {
          updated += 1;
          return { ...row, is_read: true, read_at: '2026-12-17T12:05:00.000Z' };
        }
        return row;
      });
      return updated;
    },
    async clearNotifications(readOnly) {
      const before = storedRows.length;
      storedRows = readOnly ? storedRows.filter((row) => !row.is_read) : [];
      return before - storedRows.length;
    },
    async deleteNotification(uid, notificationId) {
      storedRows = storedRows.filter(
        (row) => !(row.recipient_uid === uid && row.id === notificationId)
      );
    },
  };

  const service = createNotificationsService({
    getCurrentUser: () => (signedInUid ? { uid: signedInUid } : null),
    backend,
  });

  await assert.rejects(() => service.fetchNotifications(), /Sign in with your THRIFTED account/);
  await assert.rejects(() => service.markAllNotificationsAsRead(), /Sign in with your THRIFTED account/);

  signedInUid = 'buyer-uid-1';
  await assert.rejects(() => service.markNotificationAsRead('invalid-id'), /Invalid notification identifier/);
  await assert.rejects(() => service.deleteUserNotification('invalid-id'), /Invalid notification identifier/);

  const items = await service.fetchNotifications();
  assert.equal(items.length, 2);
  assert.equal(await service.fetchUnreadNotificationCount(), 1);

  const marked = await service.markNotificationAsRead(NOTIFICATION_ID_1);
  assert.equal(marked.isRead, true);
  assert.equal(await service.fetchUnreadNotificationCount(), 0);

  const clearedRead = await service.clearUserNotifications(true);
  assert.equal(clearedRead, 2);
  assert.equal((await service.fetchNotifications()).length, 0);
});

test('createRealtimeNotificationsSubscriber sets auth, scopes by recipient_uid, and cleans up on unmount/logout', async () => {
  type PgCallback = (payload: {
    eventType: string;
    new?: Record<string, unknown>;
    old?: Record<string, unknown>;
  }) => void;
  type StatusCallback = (status: string, err?: Error) => void;

  const authTokens: Array<string | null> = [];
  const subscribedFilters: string[] = [];
  const removedChannels: RealtimeChannelLike[] = [];
  const callbacks: {
    pg: PgCallback | null;
    status: StatusCallback | null;
  } = {
    pg: null,
    status: null,
  };

  const mockChannel: RealtimeChannelLike = {
    on(_type, filter, cb) {
      if (filter.filter) subscribedFilters.push(filter.filter);
      callbacks.pg = cb;
      return mockChannel;
    },
    subscribe(cb) {
      callbacks.status = cb ?? null;
      cb?.('SUBSCRIBED');
      return mockChannel;
    },
  };

  const mockClient: RealtimeClientLike = {
    realtime: {
      setAuth(token) {
        authTokens.push(token);
      },
    },
    channel() {
      return mockChannel;
    },
    removeChannel(channel) {
      removedChannels.push(channel);
    },
  };

  const subscribe = createRealtimeNotificationsSubscriber(mockClient);

  const inserted: AppNotification[] = [];
  const updated: AppNotification[] = [];
  const deleted: string[] = [];
  const statuses: string[] = [];

  const cleanup = subscribe({
    uid: 'buyer-uid-1',
    getIdToken: async () => 'firebase-jwt-token-1',
    onInsert: (n) => inserted.push(n),
    onUpdate: (n) => updated.push(n),
    onDelete: (id) => deleted.push(id),
    onStatusChange: (s) => statuses.push(s),
  });

  // Allow microtasks in the async IIFE to complete
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.deepEqual(authTokens, ['firebase-jwt-token-1']);
  assert.deepEqual(subscribedFilters, ['recipient_uid=eq.buyer-uid-1']);
  assert.deepEqual(statuses, ['SUBSCRIBED']);

  // Deliver matching INSERT
  callbacks.pg?.({
    eventType: 'INSERT',
    new: makeDbNotification({ id: NOTIFICATION_ID_1, recipient_uid: 'buyer-uid-1' }),
  });

  // Deliver non-matching INSERT (defense-in-depth user isolation)
  callbacks.pg?.({
    eventType: 'INSERT',
    new: makeDbNotification({ id: NOTIFICATION_ID_2, recipient_uid: 'buyer-uid-2' }),
  });

  assert.equal(inserted.length, 1);
  assert.equal(inserted[0]?.id, NOTIFICATION_ID_1);

  // Deliver matching UPDATE
  callbacks.pg?.({
    eventType: 'UPDATE',
    new: makeDbNotification({
      id: NOTIFICATION_ID_1,
      recipient_uid: 'buyer-uid-1',
      is_read: true,
      read_at: '2026-12-17T12:15:00.000Z',
    }),
  });
  assert.equal(updated.length, 1);
  assert.equal(updated[0]?.isRead, true);

  // Deliver matching DELETE
  callbacks.pg?.({
    eventType: 'DELETE',
    old: { id: NOTIFICATION_ID_1, recipient_uid: 'buyer-uid-1' },
  });
  assert.deepEqual(deleted, [NOTIFICATION_ID_1]);

  // Clean up on sign-out / unmount and ensure subsequent events are ignored
  await cleanup();
  assert.equal(removedChannels.length, 1);

  callbacks.pg?.({
    eventType: 'INSERT',
    new: makeDbNotification({ id: NOTIFICATION_ID_2, recipient_uid: 'buyer-uid-1' }),
  });
  callbacks.status?.('CLOSED');

  assert.equal(inserted.length, 1);
  assert.deepEqual(statuses, ['SUBSCRIBED']);
});

test('createRealtimeNotificationsSubscriber ignores late token resolution after immediate unmount', async () => {
  let channelCreated = false;
  const deferred: { resolveToken: ((token: string | null) => void) | null } = {
    resolveToken: null,
  };

  const mockClient: RealtimeClientLike = {
    realtime: {
      setAuth() {},
    },
    channel() {
      channelCreated = true;
      return {
        on() {
          return this;
        },
        subscribe() {
          return this;
        },
      };
    },
    removeChannel() {},
  };

  const subscribe = createRealtimeNotificationsSubscriber(mockClient);
  const cleanup = subscribe({
    uid: 'buyer-uid-1',
    getIdToken: () =>
      new Promise((resolve) => {
        deferred.resolveToken = resolve;
      }),
    onInsert: () => {},
    onUpdate: () => {},
    onDelete: () => {},
  });

  // Unmount before async getIdToken resolves
  await cleanup();
  deferred.resolveToken?.('late-token');
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(channelCreated, false);
});

test('NotificationToastTracker suppresses historical baseline notifications and deduplicates Realtime + polling deliveries', () => {
  const tracker = new NotificationToastTracker();
  const historicalUnread = mapDbNotificationToApp(
    makeDbNotification({
      id: NOTIFICATION_ID_1,
      recipient_uid: 'buyer-uid-1',
      is_read: false,
      created_at: '2026-12-17T10:00:00.000Z',
    })
  );

  // Before baseline is seeded, polling bulk diffs emit nothing
  assert.deepEqual(
    tracker.collectNewToasts('buyer-uid-1', [historicalUnread], {
      enforceRecipientUid: true,
      prefs: DEFAULT_NOTIFICATION_PREFERENCES,
      pathname: '/offers',
    }),
    []
  );

  // Initial baseline seeding records historical unread IDs without popping toasts
  tracker.seedBaseline('buyer-uid-1', [historicalUnread]);
  assert.equal(tracker.isBaselineSeeded(), true);
  assert.equal(tracker.hasSeen(NOTIFICATION_ID_1), true);

  // New live counteroffer notification triggers exactly one toast
  const liveCounter = mapDbNotificationToApp(
    makeDbNotification({
      id: NOTIFICATION_ID_2,
      recipient_uid: 'buyer-uid-1',
      type: 'offer_countered',
      is_read: false,
      created_at: '2026-12-17T12:05:00.000Z',
    })
  );

  const firstRealtime = tracker.collectRealtimeInsertToast('buyer-uid-1', liveCounter, {
    enforceRecipientUid: true,
    prefs: DEFAULT_NOTIFICATION_PREFERENCES,
    pathname: '/shop',
  });
  assert.equal(firstRealtime?.id, NOTIFICATION_ID_2);
  assert.equal(getNotificationTargetRoute(firstRealtime!), '/offers');

  // Re-delivery via duplicate Realtime event or fallback polling does NOT create duplicate toast
  const duplicateRealtime = tracker.collectRealtimeInsertToast('buyer-uid-1', liveCounter, {
    enforceRecipientUid: true,
    prefs: DEFAULT_NOTIFICATION_PREFERENCES,
    pathname: '/shop',
  });
  assert.equal(duplicateRealtime, null);

  const pollingAfterRealtime = tracker.collectNewToasts(
    'buyer-uid-1',
    [liveCounter, historicalUnread],
    {
      enforceRecipientUid: true,
      prefs: DEFAULT_NOTIFICATION_PREFERENCES,
      pathname: '/shop',
    }
  );
  assert.deepEqual(pollingAfterRealtime, []);
});

test('NotificationToastTracker enforces account-switch isolation, preferences, and checkout-safe suppression', () => {
  const tracker = new NotificationToastTracker();
  tracker.seedBaseline('seller-uid-1', []);

  // Cross-account notification is ignored even if delivered while seller is active
  const wrongUserNotification = mapDbNotificationToApp(
    makeDbNotification({
      id: NOTIFICATION_ID_1,
      recipient_uid: 'buyer-uid-2',
      recipient_role: 'buyer',
      type: 'offer_accepted',
      is_read: false,
    })
  );
  assert.equal(
    tracker.collectRealtimeInsertToast('seller-uid-1', wrongUserNotification, {
      enforceRecipientUid: true,
      prefs: DEFAULT_NOTIFICATION_PREFERENCES,
      pathname: '/seller/dashboard',
    }),
    null
  );

  // Checkout route suppresses popup but still remembers ID so it does not replay post-checkout
  assert.equal(shouldDisplayToastOnRoute('/checkout'), false);
  assert.equal(shouldDisplayToastOnRoute('/offers'), true);

  const sellerNewOffer = mapDbNotificationToApp(
    makeDbNotification({
      id: NOTIFICATION_ID_2,
      recipient_uid: 'seller-uid-1',
      recipient_role: 'seller',
      type: 'offer_received',
      title: 'New offer received',
      is_read: false,
    })
  );
  assert.equal(
    tracker.collectRealtimeInsertToast('seller-uid-1', sellerNewOffer, {
      enforceRecipientUid: true,
      prefs: DEFAULT_NOTIFICATION_PREFERENCES,
      pathname: '/checkout',
    }),
    null
  );
  assert.equal(tracker.hasSeen(NOTIFICATION_ID_2), true);

  // Account switch resets baseline so old user's state never leaks and new user initial load does not toast
  tracker.reset('buyer-uid-2');
  assert.equal(tracker.isBaselineSeeded(), false);
  assert.equal(tracker.hasSeen(NOTIFICATION_ID_2), false);
  tracker.seedBaseline('buyer-uid-2', [wrongUserNotification]);

  // Fallback polling delivers missed notification once when baseline is seeded and Realtime missed it
  const missedOrderUpdate = mapDbNotificationToApp(
    makeDbNotification({
      id: '91000000-0000-0000-0000-000000000003',
      recipient_uid: 'buyer-uid-2',
      recipient_role: 'buyer',
      type: 'order_dispatched',
      entity_type: 'order',
      entity_id: ORDER_ID,
      entity_ref: 'THR-20261217-ABCD1234EFGH5678',
      offer_id: null,
      order_id: ORDER_ID,
      is_read: false,
      created_at: '2026-12-17T12:20:00.000Z',
    })
  );
  const polled = tracker.collectNewToasts('buyer-uid-2', [missedOrderUpdate, wrongUserNotification], {
    enforceRecipientUid: true,
    prefs: DEFAULT_NOTIFICATION_PREFERENCES,
    pathname: '/shop',
  });
  assert.equal(polled.length, 1);
  assert.equal(polled[0]?.id, missedOrderUpdate.id);
  assert.equal(getNotificationTargetRoute(polled[0]!), '/order-confirmation/THR-20261217-ABCD1234EFGH5678');

  // Respects user opt-out for order updates
  const mutedOrderUpdate = mapDbNotificationToApp(
    makeDbNotification({
      id: '91000000-0000-0000-0000-000000000004',
      recipient_uid: 'buyer-uid-2',
      recipient_role: 'buyer',
      type: 'order_delivered',
      entity_type: 'order',
      entity_id: ORDER_ID,
      offer_id: null,
      order_id: ORDER_ID,
      is_read: false,
    })
  );
  assert.equal(
    tracker.collectRealtimeInsertToast('buyer-uid-2', mutedOrderUpdate, {
      enforceRecipientUid: true,
      prefs: { ...DEFAULT_NOTIFICATION_PREFERENCES, orderUpdates: false },
      pathname: '/shop',
    }),
    null
  );

  // Queue cap & deduplication
  const queue = mergeToastQueue([missedOrderUpdate], [missedOrderUpdate, sellerNewOffer], 2);
  assert.equal(queue.length, 2);
  assert.deepEqual(
    queue.map((q) => q.id),
    [missedOrderUpdate.id, sellerNewOffer.id]
  );
});

