import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeBackoffDelayMs,
  createRealtimePollingController,
  type PollingSchedulerLike,
} from '../src/lib/realtime/backoff';
import {
  createRealtimeDiagnosticsTracker,
  measureRealtimeMutation,
} from '../src/lib/realtime/diagnostics';
import {
  applyConversationReadReceipt,
  countUnreadBySeller,
  createConversationRealtimeSubscriber,
  CURRENT_MESSAGING_CAPABILITY,
  mergeConversationHistory,
  pickMonotonicDeliveryState,
  upsertChatMessage,
  type BroadcastChannelLike,
  type BroadcastClientLike,
} from '../src/lib/realtime/messaging';
import {
  createRealtimeListingsSubscriber,
  removePublicProduct,
  upsertPublicProduct,
  upsertPublicSeller,
} from '../src/lib/supabase/inventory';
import type { RealtimeChannelLike, RealtimeClientLike } from '../src/lib/supabase/notifications';
import {
  applyOptimisticOfferTransition,
  buildOptimisticOffer,
  replaceOptimisticOffer,
  rollbackOptimisticOffer,
  upsertOfferItem,
} from '../src/lib/supabase/offers';
import {
  applyOptimisticOrderStatus,
  createRealtimeOrdersSubscriber,
  rollbackOptimisticOrder,
  upsertOrderItem,
  type CustomerOrder,
} from '../src/lib/supabase/orders';
import type { Offer, Product, SellerChatMessage } from '../src/types/marketplace';

interface MockPostgresHandler {
  filter: { event: string; schema: string; table: string; filter?: string };
  callback: (payload: {
    eventType: string;
    new?: Record<string, unknown>;
    old?: Record<string, unknown>;
  }) => void;
}

function createMockRealtimeClient() {
  const handlers: MockPostgresHandler[] = [];
  const channelsCreated: string[] = [];
  const removedChannels: string[] = [];
  let authToken: string | null = null;
  let statusCallback: ((status: string) => void) | null = null;

  const client: RealtimeClientLike = {
    realtime: {
      setAuth(token) {
        authToken = token;
      },
    },
    channel(name) {
      channelsCreated.push(name);
      const ch: RealtimeChannelLike = {
        on(_type, filter, callback) {
          handlers.push({ filter, callback });
          return ch;
        },
        subscribe(cb) {
          statusCallback = cb ?? null;
          cb?.('SUBSCRIBED');
          return ch;
        },
      };
      return ch;
    },
    removeChannel() {
      const name = channelsCreated[channelsCreated.length - 1] ?? 'unknown';
      removedChannels.push(name);
    },
  };

  return {
    client,
    handlers,
    channelsCreated,
    removedChannels,
    getAuthToken: () => authToken,
    emitStatus: (status: string) => statusCallback?.(status),
    emitTableEvent: (
      table: string,
      payload: { eventType: string; new?: Record<string, unknown>; old?: Record<string, unknown> }
    ) => {
      handlers
        .filter((h) => h.filter.table === table)
        .forEach((h) => h.callback(payload));
    },
  };
}

function createMockScheduler() {
  let nextId = 1;
  const tasks = new Map<number, { callback: () => void; delayMs: number }>();

  const scheduler: PollingSchedulerLike = {
    setTimeout(callback, delayMs) {
      const id = nextId++;
      tasks.set(id, { callback, delayMs });
      return id;
    },
    clearTimeout(handle) {
      tasks.delete(handle as number);
    },
  };

  return {
    scheduler,
    pendingCount: () => tasks.size,
    getNextDelay: () => {
      const first = tasks.values().next().value;
      return first?.delayMs ?? null;
    },
    runNext: async () => {
      const first = tasks.entries().next().value as [number, { callback: () => void; delayMs: number }] | undefined;
      if (!first) return null;
      const [id, task] = first;
      tasks.delete(id);
      task.callback();
      await Promise.resolve();
      await Promise.resolve();
      return task.delayMs;
    },
  };
}

function makeOffer(overrides: Partial<Offer> = {}): Offer {
  return {
    id: '10000000-0000-0000-0000-000000000001',
    productId: '20000000-0000-0000-0000-000000000001',
    productTitle: 'Vintage Denim Jacket',
    buyerId: 'buyer-uid-1',
    buyerName: 'Ama',
    sellerId: 'seller-uid-1',
    askingPrice: 220,
    currentProposedPrice: 170,
    status: 'Pending',
    lastActionBy: 'buyer',
    history: [
      {
        id: 'ev-1',
        actor: 'buyer',
        action: 'offered',
        amount: 170,
        timestamp: '2026-12-18T08:00:00.000Z',
      },
    ],
    createdAt: '2026-12-18T08:00:00.000Z',
    updatedAt: '2026-12-18T08:00:00.000Z',
    ...overrides,
  };
}

function makeOrder(overrides: Partial<CustomerOrder> = {}): CustomerOrder {
  return {
    id: '30000000-0000-0000-0000-000000000001',
    order_reference: 'THR-10001',
    idempotency_key: '40000000-0000-0000-0000-000000000001',
    customer_uid: 'buyer-uid-1',
    customer_name: 'Ama Mensah',
    customer_phone: '0240000000',
    delivery_location: 'Accra',
    delivery_address: 'East Legon',
    delivery_instructions: '',
    payment_method: 'cash_on_delivery',
    payment_status: 'unpaid',
    status: 'pending',
    subtotal_pesewas: 20000,
    delivery_fee_pesewas: 2500,
    total_pesewas: 22500,
    paid_at: null,
    request_fingerprint: null,
    created_at: '2026-12-18T08:00:00.000Z',
    updated_at: '2026-12-18T08:00:00.000Z',
    order_items: [
      {
        id: '50000000-0000-0000-0000-000000000001',
        order_id: '30000000-0000-0000-0000-000000000001',
        listing_id: '20000000-0000-0000-0000-000000000001',
        seller_uid: 'seller-uid-1',
        product_name: 'Vintage Denim Jacket',
        product_image_reference: null,
        unit_price_pesewas: 12000,
        quantity: 1,
        line_total_pesewas: 12000,
        fulfillment_status: 'pending',
        created_at: '2026-12-18T08:00:00.000Z',
        offer_id: null,
      },
      {
        id: '50000000-0000-0000-0000-000000000002',
        order_id: '30000000-0000-0000-0000-000000000001',
        listing_id: '20000000-0000-0000-0000-000000000002',
        seller_uid: 'seller-uid-2',
        product_name: 'Leather Crossbody Bag',
        product_image_reference: null,
        unit_price_pesewas: 8000,
        quantity: 1,
        line_total_pesewas: 8000,
        fulfillment_status: 'pending',
        created_at: '2026-12-18T08:00:00.000Z',
        offer_id: null,
      },
    ],
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: '20000000-0000-0000-0000-000000000001',
    title: 'Vintage Denim Jacket',
    description: 'Clean thrift find.',
    category: "Men's Clothing",
    gender: 'Unisex',
    brand: 'Levi',
    price: 200,
    condition: 'Slightly used',
    size: 'L',
    location: 'Accra',
    sellerId: 'seller-uid-1',
    stock: 1,
    negotiable: true,
    popularity: 80,
    createdAt: '2026-12-18T08:00:00.000Z',
    deliveryOption: 'Pickup & Rider Delivery',
    garmentArt: { silhouette: 'jacket', primaryColor: '#3B82F6' },
    active: true,
    ...overrides,
  };
}

test('optimistic offer create -> server replace -> duplicate event idempotency', () => {
  const tempId = 'optimistic-offer-123';
  const optimistic = buildOptimisticOffer({
    tempId,
    productId: '20000000-0000-0000-0000-000000000001',
    productTitle: 'Vintage Denim Jacket',
    buyerId: 'buyer-uid-1',
    buyerName: 'Ama',
    sellerId: 'seller-uid-1',
    askingPrice: 220,
    amount: 160,
    message: 'Can you do 160?',
    now: '2026-12-18T08:01:00.000Z',
  });

  assert.equal(optimistic.optimistic, true);
  assert.equal(optimistic.status, 'Pending');
  assert.equal(optimistic.history.length, 1);

  const serverOffer = makeOffer({
    id: '10000000-0000-0000-0000-000000000099',
    currentProposedPrice: 160,
    updatedAt: '2026-12-18T08:01:01.000Z',
  });

  const afterReplace = replaceOptimisticOffer([optimistic], tempId, serverOffer);
  assert.equal(afterReplace.length, 1);
  assert.equal(afterReplace[0].id, serverOffer.id);
  assert.equal(afterReplace[0].optimistic, false);

  // Duplicate Realtime arrival must remain idempotent.
  const afterDup = upsertOfferItem(afterReplace, serverOffer);
  assert.equal(afterDup.length, 1);
  assert.equal(afterDup[0].id, serverOffer.id);
});

test('optimistic offer counter / accept / rollback restores exact prior snapshot on failure', () => {
  const initial = [makeOffer()];

  const countered = applyOptimisticOfferTransition(
    initial,
    initial[0].id,
    { kind: 'counter', actor: 'seller', amount: 195, message: 'Best I can do' },
    '2026-12-18T08:02:00.000Z'
  );
  assert.equal(countered.nextOffers[0].status, 'Countered');
  assert.equal(countered.nextOffers[0].currentProposedPrice, 195);
  assert.equal(countered.nextOffers[0].lastActionBy, 'seller');
  assert.equal(countered.nextOffers[0].optimistic, true);
  assert.equal(countered.nextOffers[0].history.length, 2);

  const rolledBack = rollbackOptimisticOffer(
    countered.nextOffers,
    initial[0].id,
    countered.previousOffer
  );
  assert.equal(rolledBack[0].status, 'Pending');
  assert.equal(rolledBack[0].currentProposedPrice, 170);
  assert.equal(rolledBack[0].history.length, 1);
  assert.equal(rolledBack[0].optimistic, false);

  const accepted = applyOptimisticOfferTransition(
    initial,
    initial[0].id,
    { kind: 'accept', actor: 'seller' },
    '2026-12-18T08:03:00.000Z'
  );
  assert.equal(accepted.nextOffers[0].status, 'Accepted');
  assert.equal(accepted.nextOffers[0].agreedPrice, 170);
  assert.equal(accepted.nextOffers[0].optimistic, true);
});

test('messaging capability metadata honestly reflects direct Supabase messaging mode', () => {
  assert.equal(CURRENT_MESSAGING_CAPABILITY.mode, 'supabase-direct');
  assert.equal(CURRENT_MESSAGING_CAPABILITY.supportsRemoteDeliveryReceipts, true);
  assert.equal(CURRENT_MESSAGING_CAPABILITY.supportsTypingBroadcast, false);
});

test('simultaneous messages, monotonic delivery states, read receipts, and history merge', () => {
  assert.equal(pickMonotonicDeliveryState('sending', 'sent'), 'sent');
  assert.equal(pickMonotonicDeliveryState('read', 'delivered'), 'read');
  assert.equal(pickMonotonicDeliveryState('sent', 'failed'), 'sent');
  assert.equal(pickMonotonicDeliveryState('sending', 'failed'), 'failed');

  const tempMsg: SellerChatMessage = {
    id: 'temp-1',
    sellerId: 'seller-a',
    sender: 'buyer',
    senderName: 'Ama',
    text: 'Is this still available?',
    timestamp: '2026-12-18T08:00:00.000Z',
    read: true,
    deliveryState: 'sending',
  };
  const committedMsg: SellerChatMessage = {
    ...tempMsg,
    id: 'srv-1',
    deliveryState: 'sent',
  };
  const sellerReply: SellerChatMessage = {
    id: 'srv-2',
    sellerId: 'seller-a',
    sender: 'seller',
    senderName: 'Kofi',
    text: 'Yes, available!',
    timestamp: '2026-12-18T08:00:05.000Z',
    read: false,
  };

  let thread = upsertChatMessage([], tempMsg);
  thread = upsertChatMessage(thread, committedMsg, { replaceTempId: 'temp-1' });
  thread = upsertChatMessage(thread, sellerReply);
  // Duplicate event must not duplicate message.
  thread = upsertChatMessage(thread, sellerReply);
  assert.equal(thread.length, 2);
  assert.equal(thread[0].id, 'srv-1');
  assert.equal(thread[0].deliveryState, 'sent');
  assert.deepEqual(countUnreadBySeller(thread), { 'seller-a': 1 });

  // Reconnect history merge preserves in-flight sending message while deduping committed rows.
  const inFlight: SellerChatMessage = {
    id: 'temp-2',
    sellerId: 'seller-a',
    sender: 'buyer',
    senderName: 'Ama',
    text: 'Can I pick up today?',
    timestamp: '2026-12-18T08:00:10.000Z',
    read: true,
    deliveryState: 'sending',
  };
  const merged = mergeConversationHistory([...thread, inFlight], [committedMsg, sellerReply]);
  assert.equal(merged.length, 3);
  assert.equal(merged[2].id, 'temp-2');

  const receipt = applyConversationReadReceipt(merged, 'seller-a', 'buyer');
  assert.equal(receipt.changed, true);
  assert.deepEqual(countUnreadBySeller(receipt.messages), {});

  const sellerRead = applyConversationReadReceipt(receipt.messages, 'seller-a', 'seller');
  assert.equal(sellerRead.messages[0].deliveryState, 'read');
});

test('conversation Broadcast channel enforces participant isolation and ignores self events', async () => {
  const sentFrames: Record<string, unknown>[] = [];
  let broadcastCb: ((packet: { payload?: Record<string, unknown> }) => void) | null = null;
  let removed = false;

  const client: BroadcastClientLike = {
    realtime: { setAuth: () => {} },
    channel() {
      const ch: BroadcastChannelLike = {
        on(_type, _filter, callback) {
          broadcastCb = callback;
          return ch;
        },
        send(message) {
          sentFrames.push(message.payload);
        },
        subscribe(cb) {
          cb?.('SUBSCRIBED');
          return ch;
        },
      };
      return ch;
    },
    removeChannel() {
      removed = true;
    },
  };

  const typingEvents: Array<{ uid: string; typing: boolean }> = [];
  const syncHints: string[] = [];

  const subscribe = createConversationRealtimeSubscriber(client);
  const handle = subscribe({
    conversationId: 'conv-1',
    currentUid: 'buyer-uid-1',
    participantUids: ['buyer-uid-1', 'seller-uid-1'],
    getIdToken: async () => 'fake-token',
    onTyping: (uid, typing) => typingEvents.push({ uid, typing }),
    onSyncHint: (msgId) => syncHints.push(msgId),
  });

  await Promise.resolve();
  await Promise.resolve();

  // Self event ignored
  broadcastCb!({ payload: { type: 'typing', senderUid: 'buyer-uid-1', isTyping: true } });
  // Non-participant ignored
  broadcastCb!({ payload: { type: 'typing', senderUid: 'intruder-uid', isTyping: true } });
  broadcastCb!({ payload: { type: 'sync_hint', senderUid: 'intruder-uid', messageId: 'm-99' } });
  // Authorized peer accepted
  broadcastCb!({ payload: { type: 'typing', senderUid: 'seller-uid-1', isTyping: true } });
  broadcastCb!({ payload: { type: 'sync_hint', senderUid: 'seller-uid-1', messageId: 'm-42' } });

  assert.deepEqual(typingEvents, [{ uid: 'seller-uid-1', typing: true }]);
  assert.deepEqual(syncHints, ['m-42']);

  await handle.sendTyping(true);
  assert.equal(sentFrames.length, 1);
  assert.equal(sentFrames[0].senderUid, 'buyer-uid-1');

  await handle.unsubscribe();
  assert.equal(removed, true);
});

test('exponential backoff controller does ZERO polling when healthy and escalates when degraded', async () => {
  assert.equal(computeBackoffDelayMs(0, { baseDelayMs: 2000, jitterRatio: 0 }), 2000);
  assert.equal(computeBackoffDelayMs(1, { baseDelayMs: 2000, jitterRatio: 0 }), 4000);
  assert.equal(computeBackoffDelayMs(2, { baseDelayMs: 2000, jitterRatio: 0 }), 8000);
  assert.equal(computeBackoffDelayMs(10, { baseDelayMs: 2000, maxDelayMs: 30000, jitterRatio: 0 }), 30000);

  const mock = createMockScheduler();
  let polls = 0;
  const controller = createRealtimePollingController({
    baseDelayMs: 2000,
    maxDelayMs: 16000,
    factor: 2,
    jitterRatio: 0,
    scheduler: mock.scheduler,
    isPageVisible: () => true,
    isOnline: () => true,
    onPoll: () => {
      polls += 1;
    },
  });

  // Healthy state schedules zero timers and executes zero polls.
  controller.setHealthy(true);
  assert.equal(controller.isPollingActive(), false);
  assert.equal(mock.pendingCount(), 0);
  assert.equal(polls, 0);

  // Degraded state escalates delay exponentially.
  controller.setHealthy(false);
  assert.equal(mock.getNextDelay(), 2000);
  await mock.runNext();
  assert.equal(polls, 1);
  assert.equal(mock.getNextDelay(), 4000);
  await mock.runNext();
  assert.equal(polls, 2);
  assert.equal(mock.getNextDelay(), 8000);

  // Recovery clears scheduled timer and resets backoff to 0.
  controller.setHealthy(true);
  assert.equal(mock.pendingCount(), 0);
  assert.equal(controller.getAttempt(), 0);

  // Re-degrading starts back at baseDelayMs.
  controller.setHealthy(false);
  assert.equal(mock.getNextDelay(), 2000);
  controller.stop();
  assert.equal(mock.pendingCount(), 0);
});

test('order optimistic transitions preserve multi-seller isolation and rollback cleanly', () => {
  const order = makeOrder();
  const list = [order];

  // Seller 1 confirms only their own line item; overall multi-seller order stays pending.
  const partial = applyOptimisticOrderStatus(list, order.id, 'confirmed', {
    sellerUidOnly: 'seller-uid-1',
  });
  assert.equal(partial.nextOrders[0].status, 'pending');
  assert.equal(partial.nextOrders[0].order_items[0].fulfillment_status, 'confirmed');
  assert.equal(partial.nextOrders[0].order_items[1].fulfillment_status, 'pending');

  // Rollback restores original order snapshot cleanly.
  const reverted = rollbackOptimisticOrder(partial.nextOrders, order.id, partial.previousOrder);
  assert.equal(reverted[0].order_items[0].fulfillment_status, 'pending');

  // Admin marking delivered with COD paid updates both status and payment_status.
  const delivered = applyOptimisticOrderStatus(list, order.id, 'delivered', { markCodPaid: true });
  assert.equal(delivered.nextOrders[0].status, 'delivered');
  assert.equal(delivered.nextOrders[0].payment_status, 'paid');

  // Upsert is idempotent.
  assert.equal(upsertOrderItem(delivered.nextOrders, delivered.nextOrders[0]).length, 1);
});

test('orders Realtime subscriber enforces customer/seller scoping and cleans up on account switch', async () => {
  const mock = createMockRealtimeClient();
  const subscribe = createRealtimeOrdersSubscriber(mock.client);
  const receivedOrderIds: string[] = [];

  const unsubCustomer = subscribe({
    uid: 'buyer-uid-1',
    scope: 'customer',
    getIdToken: async () => 'token-1',
    onOrderChange: (orderId) => receivedOrderIds.push(orderId),
  });

  await Promise.resolve();
  await Promise.resolve();

  // Foreign customer row must be ignored.
  mock.emitTableEvent('orders', {
    eventType: 'UPDATE',
    new: { id: '30000000-0000-0000-0000-000000000099', customer_uid: 'other-buyer' },
  });
  // Own order accepted.
  mock.emitTableEvent('orders', {
    eventType: 'UPDATE',
    new: { id: '30000000-0000-0000-0000-000000000001', customer_uid: 'buyer-uid-1' },
  });

  assert.deepEqual(receivedOrderIds, ['30000000-0000-0000-0000-000000000001']);

  await unsubCustomer();
  assert.equal(mock.removedChannels.length, 1);

  // Events after unsubscribe/account switch must be ignored.
  mock.emitTableEvent('orders', {
    eventType: 'UPDATE',
    new: { id: '30000000-0000-0000-0000-000000000002', customer_uid: 'buyer-uid-1' },
  });
  assert.equal(receivedOrderIds.length, 1);
});

test('listing availability Realtime updates target individual products without catalog reloads', async () => {
  const mock = createMockRealtimeClient();
  const subscribe = createRealtimeListingsSubscriber(mock.client);
  const changes: Array<{ id: string; event: string; stock?: number; status?: string }> = [];

  const unsub = subscribe({
    onListingChange: (id, event, meta) => {
      changes.push({ id, event, stock: meta?.stock, status: meta?.status });
    },
  });

  mock.emitTableEvent('listings', {
    eventType: 'UPDATE',
    new: {
      id: '20000000-0000-0000-0000-000000000001',
      status: 'published',
      stock: 0,
    },
  });

  assert.deepEqual(changes, [
    {
      id: '20000000-0000-0000-0000-000000000001',
      event: 'UPDATE',
      stock: 0,
      status: 'published',
    },
  ]);

  const initial = [makeProduct()];
  assert.equal(removePublicProduct(initial, initial[0].id).length, 0);

  const restocked = makeProduct({ stock: 3 });
  assert.equal(upsertPublicProduct([], restocked)[0].stock, 3);
  assert.equal(upsertPublicProduct([makeProduct({ stock: 1 })], restocked).length, 1);

  const sellers = upsertPublicSeller([], {
    id: 'seller-uid-1',
    name: 'Kofi Closet',
    shopName: 'Kofi Closet',
    location: 'Accra',
    joinedYear: 2025,
    bio: 'Curated thrift',
    avatarColor: '#6D28D9',
  });
  assert.equal(sellers.length, 1);

  await unsub();
  assert.equal(mock.removedChannels.length, 1);
});

test('diagnostics tracker is no-op when disabled and records bounded metrics when enabled', async () => {
  const disabled = createRealtimeDiagnosticsTracker({ enabled: false });
  disabled.recordSubscriptionStatus('offers', 'SUBSCRIBED');
  disabled.recordPollingFallbackTick();
  disabled.recordCommitLatency('offer.create', 120);
  assert.equal(disabled.getSnapshot().pollingFallbackTicks, 0);
  assert.equal(disabled.getSnapshot().avgCommitLatencyMs, null);

  let fakeNow = Date.parse('2026-12-18T08:00:00.250Z');
  const enabled = createRealtimeDiagnosticsTracker({ enabled: true, now: () => fakeNow });
  enabled.recordSubscriptionStatus('offers', 'SUBSCRIBED');
  enabled.recordSubscriptionStatus('offers', 'CHANNEL_ERROR');
  enabled.recordEventReceived('offers', '2026-12-18T08:00:00.000Z');
  // Stale clock-skewed historical timestamp (> 5 min) ignored for latency average.
  enabled.recordEventReceived('offers', '2026-12-18T07:00:00.000Z');
  enabled.recordDuplicateEventDropped('offers');
  enabled.recordTargetedFetch('offer.byId');
  enabled.recordPollingFallbackTick();
  await measureRealtimeMutation('offer.counter', async () => 'ok', enabled);

  const snap = enabled.getSnapshot();
  assert.equal(snap.channels.offers.reconnectAttempts, 1);
  assert.equal(snap.channels.offers.eventsReceived, 2);
  assert.equal(snap.channels.offers.duplicateEventsDropped, 1);
  assert.equal(snap.channels.offers.lastEventLatencyMs, 250);
  assert.equal(snap.targetedFetches, 1);
  assert.equal(snap.pollingFallbackTicks, 1);
  assert.equal(snap.recentCommitLatencies.length, 1);

  enabled.reset();
  assert.equal(enabled.getSnapshot().pollingFallbackTicks, 0);
  assert.equal(enabled.getSnapshot().channels.offers.eventsReceived, 0);
});

test('supabase_realtime publication migration is forward-only, idempotent, and excludes private tables', () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261218100000_supabase_realtime_publication.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');

  // Verify transaction wrapper and safe existence guards.
  assert.match(sql, /\bbegin;/i);
  assert.match(sql, /\bcommit;/i);
  assert.match(sql, /from\s+pg_publication\s+where\s+pubname\s*=\s*'supabase_realtime'/i);
  assert.match(sql, /from\s+pg_publication_tables\s+where\s+pubname\s*=\s*'supabase_realtime'/i);
  assert.match(sql, /to_regclass/i);
  assert.match(sql, /alter publication supabase_realtime add table public\.%I/i);

  // Required tables included in array.
  for (const tableName of [
    'offers',
    'offer_events',
    'orders',
    'order_items',
    'listings',
    'notifications',
  ]) {
    assert.match(sql, new RegExp(`'${tableName}'`), `Expected ${tableName} in realtime_tables`);
  }

  // Must not alter RLS, grants, policies, or replica identity.
  assert.doesNotMatch(sql, /\bcreate\s+policy\b/i);
  assert.doesNotMatch(sql, /\bdrop\s+policy\b/i);
  assert.doesNotMatch(sql, /\bdisable\s+row\s+level\s+security\b/i);
  assert.doesNotMatch(sql, /\bgrant\b/i);
  assert.doesNotMatch(sql, /\breplica\s+identity\s+full\b/i);

  // Verify pgTAP plan updated cleanly to include the 13 new publication/isolation assertions.
  const rlsTestPath = path.resolve(process.cwd(), 'supabase/tests/database/rls.test.sql');
  const rlsSql = fs.readFileSync(rlsTestPath, 'utf8');
  assert.match(rlsSql, /select\s+plan\(226\);/i);
  assert.match(rlsSql, /public\.notifications remains published in supabase_realtime/i);
  assert.match(rlsSql, /unauthenticated anon reads zero notifications/i);
});
