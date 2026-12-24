import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { isSupabaseConfigured } from '../src/lib/supabase/client';
import {
  computeGlobalUnreadCount,
  createSupabaseMessagingService,
  createSupabaseMessagingSubscriber,
  deriveServerDeliveryState,
  fetchPublicListingsByIds,
  getUnreadCountForViewer,
  isMessagingAuthError,
  mapDbConversationToApp,
  mapDbMessageToApp,
  mergeMarketplaceMessages,
  MessagingClientError,
  pickMonotonicMessageDeliveryState,
  prunePendingUnreadForConversation,
  reconcileConversationsSnapshot,
  reconcilePendingUnreadMessages,
  recordPendingUnreadMessage,
  resolveConversationListingContext,
  selectConversationsNeedingDeliveryAck,
  upsertMarketplaceMessage,
  type ClientMarketplaceMessage,
  type DbMarketplaceConversationRow,
  type DbMarketplaceMessageRow,
  type MarketplaceConversation,
  type PendingUnreadMessage,
  type SupabaseMessagingBackend,
} from '../src/lib/supabase/messaging';
import type { RealtimeChannelLike, RealtimeClientLike } from '../src/lib/supabase/notifications';
import type { Product } from '../src/types/marketplace';

const CONV_ID_1 = '10000000-0000-4000-8000-000000000001';
const CONV_ID_2 = '10000000-0000-4000-8000-000000000002';
const LISTING_ID_1 = '20000000-0000-4000-8000-000000000001';
const LISTING_ID_2 = '20000000-0000-4000-8000-000000000002';
const MSG_ID_1 = '30000000-0000-4000-8000-000000000001';
const MSG_ID_2 = '30000000-0000-4000-8000-000000000002';
const MSG_ID_3 = '30000000-0000-4000-8000-000000000003';

function makeDbConvRow(
  overrides: Partial<DbMarketplaceConversationRow> = {}
): DbMarketplaceConversationRow {
  return {
    id: CONV_ID_1,
    buyer_uid: 'firebase_buyer_1',
    seller_uid: 'firebase_seller_1',
    listing_id: LISTING_ID_1,
    last_message_at: '2026-12-23T12:00:00.000Z',
    last_message_preview: 'Is this still available?',
    last_message_sender_uid: 'firebase_buyer_1',
    buyer_unread_count: 0,
    seller_unread_count: 1,
    buyer_last_read_at: null,
    seller_last_read_at: null,
    created_at: '2026-12-23T11:55:00.000Z',
    updated_at: '2026-12-23T12:00:00.000Z',
    ...overrides,
  };
}

function makeDbMsgRow(
  overrides: Partial<DbMarketplaceMessageRow> = {}
): DbMarketplaceMessageRow {
  return {
    id: MSG_ID_1,
    conversation_id: CONV_ID_1,
    sender_uid: 'firebase_buyer_1',
    recipient_uid: 'firebase_seller_1',
    body: 'Hello, is this jacket available?',
    client_message_id: 'web_client_1',
    attachment_key: null,
    attachment_url: null,
    attachment_mime: null,
    attachment_size_bytes: null,
    created_at: '2026-12-23T12:00:00.000Z',
    delivered_at: null,
    read_at: null,
    ...overrides,
  };
}

function createMockMessagingRealtimeClient() {
  const filters: Array<{
    event: string;
    schema: string;
    table: string;
    filter?: string;
    callback: (payload: {
      eventType: string;
      new?: Record<string, unknown>;
      old?: Record<string, unknown>;
    }) => void;
  }> = [];
  const channelNames: string[] = [];
  const removedChannels: string[] = [];
  const authHistory: Array<string | null> = [];
  let statusCb: ((status: string, err?: Error) => void) | null = null;

  const client: RealtimeClientLike = {
    realtime: {
      setAuth(token) {
        authHistory.push(token);
      },
    },
    channel(name) {
      channelNames.push(name);
      const ch: RealtimeChannelLike = {
        on(_type, filter, callback) {
          filters.push({ ...filter, callback });
          return ch;
        },
        subscribe(cb) {
          statusCb = cb ?? null;
          cb?.('SUBSCRIBED');
          return ch;
        },
      };
      return ch;
    },
    removeChannel() {
      const name = channelNames[channelNames.length - 1] ?? 'unknown';
      removedChannels.push(name);
    },
  };

  return {
    client,
    filters,
    channelNames,
    removedChannels,
    authHistory,
    emitStatus: (status: string, err?: Error) => statusCb?.(status, err),
    emitTableEvent: (
      table: string,
      payload: { eventType: string; new?: Record<string, unknown> }
    ) => {
      filters
        .filter((f) => {
          if (f.table !== table) return false;
          if (!f.filter) return true;
          const eqIdx = f.filter.indexOf('=eq.');
          if (eqIdx === -1) return true;
          const col = f.filter.slice(0, eqIdx);
          const expected = f.filter.slice(eqIdx + 4);
          return payload.new?.[col] === expected;
        })
        .forEach((f) => f.callback(payload));
    },
  };
}

test('isSupabaseConfigured validates env cleanly and Appwrite runtime dependencies are removed', () => {
  assert.equal(isSupabaseConfigured({}), false);
  assert.equal(
    isSupabaseConfigured({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo_key',
    }),
    true
  );
  assert.equal(
    isSupabaseConfigured({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_forbidden',
    }),
    false
  );

  const pkg = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')
  ) as { dependencies?: Record<string, string> };
  assert.equal(pkg.dependencies?.appwrite, undefined);

  const envExample = fs.readFileSync(
    path.resolve(process.cwd(), '.env.example'),
    'utf8'
  );
  assert.doesNotMatch(envExample, /VITE_APPWRITE_/);
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'src/lib/appwrite')),
    false
  );
});

test('createSupabaseMessagingService enforces Firebase auth, keyset pagination, idempotent retries, and RPCs', async () => {
  let currentUser: { uid: string } | null = null;
  const insertedPayloads: Array<{
    conversationId: string;
    senderUid: string;
    body: string;
    clientMessageId: string;
  }> = [];
  let duplicateNextInsert = false;

  const backend: SupabaseMessagingBackend = {
    async listConversations(viewerUid) {
      assert.equal(viewerUid, 'firebase_buyer_1');
      return [
        makeDbConvRow({ id: CONV_ID_2, last_message_at: '2026-12-23T11:00:00.000Z' }),
        makeDbConvRow({ id: CONV_ID_1, last_message_at: '2026-12-23T12:00:00.000Z' }),
      ];
    },
    async listMessagesPage(_conversationId, { limit, before }) {
      assert.equal(limit, 3); // requested page size 2 + 1 lookahead
      if (!before) {
        return [
          makeDbMsgRow({ id: MSG_ID_3, created_at: '2026-12-23T12:02:00.000Z', body: 'Latest' }),
          makeDbMsgRow({ id: MSG_ID_2, created_at: '2026-12-23T12:01:00.000Z', body: 'Middle' }),
          makeDbMsgRow({ id: MSG_ID_1, created_at: '2026-12-23T12:00:00.000Z', body: 'Oldest' }),
        ];
      }
      assert.equal(before.id, MSG_ID_2);
      return [
        makeDbMsgRow({ id: MSG_ID_1, created_at: '2026-12-23T12:00:00.000Z', body: 'Oldest' }),
      ];
    },
    async getOrCreateConversation(listingId) {
      assert.equal(listingId, LISTING_ID_1);
      return makeDbConvRow();
    },
    async insertMessage(input) {
      insertedPayloads.push(input);
      if (duplicateNextInsert) {
        duplicateNextInsert = false;
        throw { code: '23505', message: 'duplicate key value violates unique constraint' };
      }
      return makeDbMsgRow({
        conversation_id: input.conversationId,
        sender_uid: input.senderUid,
        body: input.body,
        client_message_id: input.clientMessageId,
      });
    },
    async findMessageByClientId(conversationId, senderUid, clientMessageId) {
      return makeDbMsgRow({
        conversation_id: conversationId,
        sender_uid: senderUid,
        client_message_id: clientMessageId,
        body: 'Committed before timeout',
      });
    },
    async ackDelivered() {
      return 2;
    },
    async markConversationRead() {
      return 2;
    },
    async getUnreadCount() {
      return 3;
    },
  };

  const service = createSupabaseMessagingService({
    getCurrentUser: () => currentUser,
    backend,
  });

  // Unauthenticated calls fail cleanly with 401
  await assert.rejects(
    () => service.fetchConversations(),
    (err: unknown) => isMessagingAuthError(err) && (err as MessagingClientError).status === 401
  );

  currentUser = { uid: 'firebase_buyer_1' };

  const inbox = await service.fetchConversations();
  assert.equal(inbox.length, 2);
  assert.equal(inbox[0].id, CONV_ID_1);
  assert.equal(inbox[1].id, CONV_ID_2);

  // Page 1 returns 2 chronological items and marks hasMore = true
  const page1 = await service.fetchMessagesPage(CONV_ID_1, { limit: 2 });
  assert.equal(page1.hasMore, true);
  assert.deepEqual(
    page1.messages.map((m) => m.id),
    [MSG_ID_2, MSG_ID_3]
  );
  assert.deepEqual(page1.oldestCursor, {
    createdAt: '2026-12-23T12:01:00.000Z',
    id: MSG_ID_2,
  });

  // Page 2 fetches older messages using cursor
  const page2 = await service.fetchMessagesPage(CONV_ID_1, {
    limit: 2,
    before: page1.oldestCursor,
  });
  assert.equal(page2.hasMore, false);
  assert.deepEqual(
    page2.messages.map((m) => m.id),
    [MSG_ID_1]
  );

  // Send enforces empty check & derives senderUid from Firebase user
  await assert.rejects(() =>
    service.sendMessage({ conversationId: CONV_ID_1, body: '   ' })
  );
  const sent = await service.sendMessage({
    conversationId: CONV_ID_1,
    body: '  Can we meet at Osu?  ',
    clientMessageId: 'web_retry_1',
  });
  assert.equal(sent.deduplicated, false);
  assert.equal(sent.message.senderUid, 'firebase_buyer_1');
  assert.equal(sent.message.body, 'Can we meet at Osu?');

  // Duplicate retry on network recovery resolves committed row cleanly
  duplicateNextInsert = true;
  const retried = await service.sendMessage({
    conversationId: CONV_ID_1,
    body: 'Can we meet at Osu?',
    clientMessageId: 'web_retry_1',
  });
  assert.equal(retried.deduplicated, true);
  assert.equal(retried.message.clientMessageId, 'web_retry_1');

  const conv = await service.openOrGetConversation({
    listingId: LISTING_ID_1,
    listingTitleHint: 'Vintage Carhartt Work Jacket',
  });
  assert.equal(conv.listingTitleSnapshot, 'Vintage Carhartt Work Jacket');

  assert.deepEqual(await service.ackDelivered(CONV_ID_1), { updatedCount: 2 });
  assert.deepEqual(await service.markConversationRead(CONV_ID_1), { markedCount: 2 });
  assert.equal(await service.fetchUnreadCount(), 3);
  assert.equal(insertedPayloads[0].senderUid, 'firebase_buyer_1');
});

test('delivery state derives monotonically and paginated older merge preserves live messages', () => {
  assert.equal(deriveServerDeliveryState(makeDbMsgRow()), 'sent');
  assert.equal(
    deriveServerDeliveryState(makeDbMsgRow({ delivered_at: '2026-12-23T12:00:10.000Z' })),
    'delivered'
  );
  assert.equal(
    deriveServerDeliveryState(
      makeDbMsgRow({
        delivered_at: '2026-12-23T12:00:10.000Z',
        read_at: '2026-12-23T12:00:20.000Z',
      })
    ),
    'read'
  );

  assert.equal(pickMonotonicMessageDeliveryState('read', 'delivered'), 'read');
  assert.equal(pickMonotonicMessageDeliveryState('sending', 'failed'), 'failed');
  assert.equal(pickMonotonicMessageDeliveryState('sent', 'failed'), 'sent');

  const optimistic: ClientMarketplaceMessage = {
    ...mapDbMessageToApp(makeDbMsgRow({ id: 'web_opt_1', client_message_id: 'web_opt_1' })),
    deliveryState: 'sending',
    optimistic: true,
  };
  const committed = mapDbMessageToApp(
    makeDbMsgRow({
      id: MSG_ID_2,
      client_message_id: 'web_opt_1',
      created_at: '2026-12-23T12:01:00.000Z',
      delivered_at: '2026-12-23T12:01:02.000Z',
    })
  );

  const afterAck = upsertMarketplaceMessage([optimistic], committed);
  assert.equal(afterAck.length, 1);
  assert.equal(afterAck[0].id, MSG_ID_2);
  assert.equal(afterAck[0].deliveryState, 'delivered');
  assert.equal(afterAck[0].optimistic, false);

  // Loading an older page keeps already-loaded newer messages
  const older = mapDbMessageToApp(
    makeDbMsgRow({
      id: MSG_ID_1,
      created_at: '2026-12-23T12:00:00.000Z',
      body: 'Earlier question',
    })
  );
  const combined = mergeMarketplaceMessages(afterAck, [older], {
    preserveCommittedOutsidePage: true,
  });
  assert.deepEqual(
    combined.map((m) => m.id),
    [MSG_ID_1, MSG_ID_2]
  );
});

test('unread reconciliation prevents race-condition drift across fetch and Realtime overlap', () => {
  const viewerUid = 'firebase_buyer_1';
  const baseConv: MarketplaceConversation = mapDbConversationToApp(
    makeDbConvRow({
      buyer_unread_count: 1,
      last_message_at: '2026-12-23T12:00:00.000Z',
      last_message_sender_uid: 'firebase_seller_1',
    })
  );

  let pending: PendingUnreadMessage[] = [];
  pending = recordPendingUnreadMessage(pending, {
    message: mapDbMessageToApp(
      makeDbMsgRow({
        id: MSG_ID_2,
        sender_uid: 'firebase_seller_1',
        recipient_uid: viewerUid,
        created_at: '2026-12-23T12:05:00.000Z',
      })
    ),
    viewerUid,
    conversations: [baseConv],
    visibleConversationId: null,
  });

  // Duplicate Realtime message event does not double-count
  pending = recordPendingUnreadMessage(pending, {
    message: mapDbMessageToApp(
      makeDbMsgRow({
        id: MSG_ID_2,
        sender_uid: 'firebase_seller_1',
        recipient_uid: viewerUid,
        created_at: '2026-12-23T12:05:00.000Z',
      })
    ),
    viewerUid,
    conversations: [baseConv],
    visibleConversationId: null,
  });

  assert.equal(computeGlobalUnreadCount([baseConv], viewerUid, pending), 2);

  // Server catches up with incremented buyer_unread_count -> pending drops automatically
  const caughtUpConv: MarketplaceConversation = {
    ...baseConv,
    buyerUnreadCount: 2,
    lastMessageAt: '2026-12-23T12:05:00.000Z',
  };
  assert.equal(
    reconcilePendingUnreadMessages(pending, [caughtUpConv], viewerUid).length,
    0
  );
  assert.equal(computeGlobalUnreadCount([caughtUpConv], viewerUid, pending), 2);

  // Stale inbox fetch response must not overwrite newer Realtime update
  const reconciled = reconcileConversationsSnapshot([caughtUpConv], [baseConv]);
  assert.equal(reconciled[0].lastMessageAt, '2026-12-23T12:05:00.000Z');
  assert.equal(getUnreadCountForViewer(caughtUpConv, viewerUid), 2);

  // Delivery ack selection skips visible conversation and own sent messages
  const needingAck = selectConversationsNeedingDeliveryAck(
    [caughtUpConv],
    viewerUid,
    new Set(),
    { visibleConversationId: null }
  );
  assert.equal(needingAck.length, 1);

  assert.equal(prunePendingUnreadForConversation(pending, CONV_ID_1).length, 0);
});

test('single-channel Supabase Realtime subscriber enforces participant isolation and cleans up on sign-out', async () => {
  const mock = createMockMessagingRealtimeClient();
  const subscribe = createSupabaseMessagingSubscriber(mock.client);
  const convEvents: string[] = [];
  const msgEvents: string[] = [];
  const statuses: string[] = [];

  const handle = subscribe({
    uid: 'firebase_buyer_1',
    getIdToken: async () => 'firebase-jwt-token-1',
    onConversationChange: (_type, conv) => convEvents.push(conv.id),
    onMessageChange: (_type, msg) => msgEvents.push(msg.id),
    onStatusChange: (status) => statuses.push(status),
  });

  await Promise.resolve();
  await Promise.resolve();

  // Exactly one shared channel with four scoped postgres_changes listeners
  assert.deepEqual(mock.channelNames, ['messaging:firebase_buyer_1']);
  assert.equal(mock.filters.length, 4);
  assert.deepEqual(mock.authHistory, ['firebase-jwt-token-1']);
  assert.deepEqual(statuses, ['SUBSCRIBED']);

  // Foreign events are rejected even if injected directly
  mock.emitTableEvent('marketplace_conversations', {
    eventType: 'INSERT',
    new: {
      ...makeDbConvRow({
        id: CONV_ID_2,
        buyer_uid: 'other_buyer',
        seller_uid: 'other_seller',
      }),
    },
  });
  mock.emitTableEvent('marketplace_messages', {
    eventType: 'INSERT',
    new: {
      ...makeDbMsgRow({
        id: MSG_ID_2,
        sender_uid: 'other_buyer',
        recipient_uid: 'other_seller',
      }),
    },
  });
  assert.equal(convEvents.length, 0);
  assert.equal(msgEvents.length, 0);

  // Own participant events are accepted
  mock.emitTableEvent('marketplace_conversations', {
    eventType: 'UPDATE',
    new: { ...makeDbConvRow() },
  });
  mock.emitTableEvent('marketplace_messages', {
    eventType: 'INSERT',
    new: { ...makeDbMsgRow() },
  });
  assert.deepEqual(convEvents, [CONV_ID_1]);
  assert.deepEqual(msgEvents, [MSG_ID_1]);

  // Token refresh updates Realtime auth cleanly
  await handle.updateAuthToken('firebase-jwt-token-2');
  assert.deepEqual(mock.authHistory, ['firebase-jwt-token-1', 'firebase-jwt-token-2']);

  // Logout / account switch unsubscribes and ignores subsequent events
  await handle.unsubscribe();
  assert.deepEqual(mock.removedChannels, ['messaging:firebase_buyer_1']);
  mock.emitTableEvent('marketplace_messages', {
    eventType: 'INSERT',
    new: { ...makeDbMsgRow({ id: MSG_ID_3 }) },
  });
  assert.equal(msgEvents.length, 1);
});

test('conversation listing context and public listing lookup preserve title snapshot fallback', async () => {
  const conv = mapDbConversationToApp(makeDbConvRow(), 'Saved Vintage Tee');
  const unavailable = resolveConversationListingContext({ conversation: conv });
  assert.equal(unavailable.title, 'Saved Vintage Tee');
  assert.equal(unavailable.isAvailable, false);
  assert.equal(unavailable.isUnavailableInCatalog, true);

  const liveMap = await fetchPublicListingsByIds([LISTING_ID_1], {
    fetchRows: async () => [
      {
        id: LISTING_ID_1,
        seller_id: 'firebase_seller_1',
        category_id: 'cat-1',
        title: 'Vintage Linen Shirt',
        description: 'Breathable shirt',
        defects: null,
        brand: 'Zara',
        condition: 'Slightly used',
        size: 'M',
        gender: 'Men',
        location: 'Osu',
        delivery_option: 'Pickup & Rider Delivery',
        price_pesewas: 14000,
        previous_price_pesewas: null,
        currency: 'GHS',
        stock: 1,
        negotiable: true,
        status: 'published',
        garment_art: { silhouette: 'shirt', primaryColor: '#10B981' },
        created_at: '2026-12-20T09:00:00.000Z',
        updated_at: '2026-12-20T09:00:00.000Z',
        categories: { name: "Men's Clothing" },
        listing_images: [{ storage_path: 'firebase_seller_1/listing/img.webp', position: 0 }],
      },
    ],
    signUrls: async () =>
      new Map([['firebase_seller_1/listing/img.webp', 'https://cdn.example.com/img.webp']]),
  });

  const fetchedProduct: Product | undefined = liveMap.get(LISTING_ID_1);
  assert.ok(fetchedProduct);
  const resolved = resolveConversationListingContext({
    conversation: conv,
    fetchedProduct,
  });
  assert.equal(resolved.title, 'Vintage Linen Shirt');
  assert.equal(resolved.price, 140);
  assert.equal(resolved.imageUrl, 'https://cdn.example.com/img.webp');
  assert.equal(resolved.isAvailable, true);
});

test('all UI surfaces share Supabase MessagingContext and avoid Appwrite or unsafe read acks', () => {
  for (const relPath of [
    'src/components/Header.tsx',
    'src/components/MobileBottomNav.tsx',
    'src/components/MarketplaceBrowser.tsx',
    'src/pages/MessagesPage.tsx',
    'src/pages/SellerProfilePage.tsx',
    'src/context/MessagingContext.tsx',
  ]) {
    const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.doesNotMatch(content, /appwrite/i, `${relPath} must not reference Appwrite`);
  }

  for (const relPath of [
    'src/components/Header.tsx',
    'src/components/MobileBottomNav.tsx',
    'src/components/MarketplaceBrowser.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.match(src, /useMessaging\(\)/, `${relPath} should read unread count from useMessaging()`);
    assert.match(src, /unreadMessagesCount/, `${relPath} should display unreadMessagesCount`);
  }

  const contextSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/MessagingContext.tsx'),
    'utf8'
  );
  const ackFnMatch = contextSrc.match(
    /const ackUnreadConversationsDelivery = useCallback\([\s\S]*?\[ackConversationDelivery\]\s*\);/
  );
  assert.ok(ackFnMatch, 'Expected ackUnreadConversationsDelivery callback in MessagingContext.tsx');
  assert.doesNotMatch(
    ackFnMatch[0],
    /markConversationRead/,
    'Background unread ack must only use ackDelivered, never markConversationRead'
  );

  const messagesPageSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/MessagesPage.tsx'),
    'utf8'
  );
  assert.match(messagesPageSrc, /loadOlderConversationMessages/);
  assert.match(messagesPageSrc, /hasMoreMessagesByConversationId/);
});
