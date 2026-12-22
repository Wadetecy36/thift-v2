import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ExecutionMethod } from 'appwrite';
import {
  createAppwriteAuthSessionManager,
  type AppwriteAccountLike,
} from '../src/lib/appwrite/auth';
import {
  deriveAppwriteUserId,
  isAppwriteConfigured,
  readAppwriteConfig,
} from '../src/lib/appwrite/client';
import {
  buildDeliveryAckSignature,
  classifyAppwriteRealtimeEvent,
  computeGlobalUnreadCount,
  createAppwriteMessagingService,
  createAppwriteRealtimeSubscription,
  extractAppwriteRealtimeEventType,
  fetchPublicListingsByIds,
  getLatestReadWatermark,
  getUnreadCountForViewer,
  hydrateConversationListingSnapshot,
  mergeAppwriteMessages,
  mergeConversationEventRecord,
  MessagingClientError,
  pickMonotonicAppwriteDeliveryState,
  prunePendingUnreadForConversation,
  reconcileConversationsSnapshot,
  reconcilePendingUnreadMessages,
  recordPendingUnreadMessage,
  resolveConversationListingContext,
  selectConversationsNeedingDeliveryAck,
  upsertAppwriteMessage,
  type AppwriteRealtimeClientLike,
  type AppwriteRealtimeEventLike,
  type ClientMessageItem,
  type ConversationRecord,
  type FunctionsExecutionLike,
  type MessageRecord,
  type SupabaseJoinedListingContextRow,
  type TablesDBReadLike,
} from '../src/lib/appwrite/messaging';
import type { Product } from '../src/types/marketplace';

function makeConversation(overrides: Partial<ConversationRecord> = {}): ConversationRecord {
  return {
    $id: 'c_1234567890abcdef1234567890abcdef',
    $createdAt: '2026-12-20T10:00:00.000Z',
    conversationKey: 'key_1',
    buyerUid: 'fb-buyer-1',
    sellerUid: 'fb-seller-1',
    buyerAppwriteId: 'u_buyer_appwrite_1',
    sellerAppwriteId: 'u_seller_appwrite_1',
    listingId: '11111111-1111-4111-8111-111111111111',
    listingTitleSnapshot: 'Vintage Denim Jacket',
    lastMessageText: 'Is this still available?',
    lastMessageSenderUid: 'fb-buyer-1',
    lastMessageAt: '2026-12-20T10:05:00.000Z',
    buyerUnreadCount: 0,
    sellerUnreadCount: 1,
    buyerLastReadAt: '2026-12-20T10:05:00.000Z',
    sellerLastReadAt: null,
    status: 'open',
    ...overrides,
  };
}

function makeMessage(overrides: Partial<MessageRecord> = {}): MessageRecord {
  return {
    $id: 'm_1234567890abcdef1234567890abcdef',
    $createdAt: '2026-12-20T10:05:00.000Z',
    conversationId: 'c_1234567890abcdef1234567890abcdef',
    senderUid: 'fb-buyer-1',
    senderAppwriteId: 'u_buyer_appwrite_1',
    recipientUid: 'fb-seller-1',
    recipientAppwriteId: 'u_seller_appwrite_1',
    body: 'Is this still available?',
    attachmentFileId: null,
    attachmentMime: null,
    attachmentOwnerAppwriteId: null,
    clientTempId: 'web_temp_12345',
    deliveryState: 'sent',
    deliveredAt: null,
    readAt: null,
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Vintage Denim Jacket',
    description: 'Washed blue heavyweight denim.',
    category: 'Vintage',
    gender: 'Unisex',
    brand: "Levi's",
    price: 220,
    condition: 'Slightly used',
    size: 'M',
    location: 'Accra',
    sellerId: 'fb-seller-1',
    stock: 1,
    negotiable: true,
    popularity: 80,
    createdAt: '2026-12-19T12:00:00.000Z',
    deliveryOption: 'Pickup & Rider Delivery',
    images: ['https://cdn.example.com/jacket-1.webp'],
    garmentArt: {
      silhouette: 'jacket',
      primaryColor: '#244A7A',
    },
    active: true,
    ...overrides,
  };
}

test('readAppwriteConfig validates required env vars, HTTPS, and rejects API keys', () => {
  assert.throws(
    () => readAppwriteConfig({}),
    /Set VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID, VITE_APPWRITE_AUTH_BRIDGE_URL/
  );
  assert.equal(isAppwriteConfigured({}), false);

  assert.throws(
    () =>
      readAppwriteConfig({
        VITE_APPWRITE_ENDPOINT: 'http://cloud.appwrite.io/v1',
        VITE_APPWRITE_PROJECT_ID: 'proj_123',
        VITE_APPWRITE_AUTH_BRIDGE_URL: 'https://bridge.example.com',
      }),
    /must use HTTPS/
  );

  assert.throws(
    () =>
      readAppwriteConfig({
        VITE_APPWRITE_ENDPOINT: 'https://fra.cloud.appwrite.io/v1',
        VITE_APPWRITE_PROJECT_ID: 'proj_123',
        VITE_APPWRITE_AUTH_BRIDGE_URL: 'https://bridge.example.com',
        VITE_APPWRITE_API_KEY: 'standard_secret_should_never_be_in_frontend',
      }),
    /VITE_APPWRITE_API_KEY must never be defined/
  );

  const valid = readAppwriteConfig({
    VITE_APPWRITE_ENDPOINT: 'https://fra.cloud.appwrite.io/v1/',
    VITE_APPWRITE_PROJECT_ID: '6b25e6760036dddf5c93',
    VITE_APPWRITE_AUTH_BRIDGE_URL: 'https://auth-bridge.fra.appwrite.run/',
  });

  assert.equal(valid.endpoint, 'https://fra.cloud.appwrite.io/v1');
  assert.equal(valid.authBridgeUrl, 'https://auth-bridge.fra.appwrite.run');
  assert.equal(valid.databaseId, 'thrifted_messaging');
  assert.equal(valid.conversationsTableId, 'conversations');
  assert.equal(valid.messagesTableId, 'messages');
  assert.equal(valid.messagingFunctionId, 'messaging-api');
  assert.equal(isAppwriteConfigured({
    VITE_APPWRITE_ENDPOINT: 'https://fra.cloud.appwrite.io/v1',
    VITE_APPWRITE_PROJECT_ID: '6b25e6760036dddf5c93',
    VITE_APPWRITE_AUTH_BRIDGE_URL: 'https://auth-bridge.fra.appwrite.run',
  }), true);
});

test('deriveAppwriteUserId produces deterministic u_<32hex> matching auth-bridge', async () => {
  const id1 = await deriveAppwriteUserId('firebase-uid-abc');
  const id2 = await deriveAppwriteUserId('firebase-uid-abc');
  const other = await deriveAppwriteUserId('firebase-uid-xyz');
  assert.match(id1, /^u_[a-f0-9]{32}$/);
  assert.equal(id1, id2);
  assert.notEqual(id1, other);
});

test('Auth Bridge session manager exchanges token, reuses matching session, handles user switch, and clears on sign-out', async () => {
  let activeAccount: { $id: string; prefs?: Record<string, unknown> } | null = null;
  let bridgeCalls = 0;
  let deleteSessionCalls = 0;
  const authHeadersSeen: string[] = [];

  const account: AppwriteAccountLike = {
    async get() {
      if (!activeAccount) {
        const err = new Error('Unauthorized') as Error & { code: number };
        err.code = 401;
        throw err;
      }
      return activeAccount;
    },
    async createSession({ tokenId, secret }) {
      assert.equal(tokenId, 'tok_1');
      assert.equal(secret, 'sec_1');
      const lastUid = authHeadersSeen.length === 1 ? 'fb-buyer-1' : 'fb-seller-2';
      activeAccount = {
        $id: await deriveAppwriteUserId(lastUid),
        prefs: { firebaseUid: lastUid },
      };
      return { $id: 'sess_1' };
    },
    async deleteSession({ sessionId }) {
      assert.equal(sessionId, 'current');
      deleteSessionCalls += 1;
      activeAccount = null;
      return {};
    },
  };

  const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    bridgeCalls += 1;
    const headers = init?.headers as Record<string, string>;
    authHeadersSeen.push(headers.Authorization);
    return new Response(
      JSON.stringify({ tokenId: 'tok_1', secret: 'sec_1', expiresInSeconds: 300 }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const manager = createAppwriteAuthSessionManager({
    authBridgeUrl: 'https://bridge.example.com',
    account,
    fetchImpl,
  });

  const buyerUser = {
    uid: 'fb-buyer-1',
    getIdToken: async () => 'fb-jwt-buyer',
  };

  // Concurrent calls deduplicate to 1 bridge exchange
  const [res1, res2] = await Promise.all([
    manager.ensureSession(buyerUser),
    manager.ensureSession(buyerUser),
  ]);
  assert.equal(bridgeCalls, 1);
  assert.equal(res1.appwriteUserId, await deriveAppwriteUserId('fb-buyer-1'));
  assert.equal(res2.appwriteUserId, res1.appwriteUserId);
  assert.equal(authHeadersSeen[0], 'Bearer fb-jwt-buyer');

  // Subsequent call with matching active session reuses without calling bridge
  await manager.ensureSession(buyerUser);
  assert.equal(bridgeCalls, 1);

  // Switching Firebase users clears the previous Appwrite session and re-exchanges
  const sellerUser = {
    uid: 'fb-seller-2',
    getIdToken: async () => 'fb-jwt-seller',
  };
  const sellerRes = await manager.ensureSession(sellerUser);
  assert.equal(deleteSessionCalls, 1);
  assert.equal(bridgeCalls, 2);
  assert.equal(sellerRes.appwriteUserId, await deriveAppwriteUserId('fb-seller-2'));

  // Sign-out clears current session
  await manager.clearSession();
  assert.equal(deleteSessionCalls, 2);
  assert.equal(manager.getCachedIdentity(), null);
});

test('Auth Bridge session manager retries once with forced token refresh on 401', async () => {
  let activeAccount: { $id: string; prefs?: Record<string, unknown> } | null = null;
  let tokenFetchCalls: boolean[] = [];
  let attempt = 0;

  const manager = createAppwriteAuthSessionManager({
    authBridgeUrl: 'https://bridge.example.com',
    account: {
      async get() {
        if (!activeAccount) {
          const err = new Error('Unauthorized') as Error & { code: number };
          err.code = 401;
          throw err;
        }
        return activeAccount;
      },
      async createSession() {
        activeAccount = {
          $id: await deriveAppwriteUserId('fb-user-99'),
          prefs: { firebaseUid: 'fb-user-99' },
        };
        return {};
      },
      async deleteSession() {
        activeAccount = null;
        return {};
      },
    },
    fetchImpl: (async () => {
      attempt += 1;
      if (attempt === 1) {
        return new Response(JSON.stringify({ error: 'Token expired', code: 'invalid_token' }), {
          status: 401,
        });
      }
      return new Response(JSON.stringify({ tokenId: 't2', secret: 's2' }), { status: 200 });
    }) as typeof fetch,
  });

  const identity = await manager.ensureSession({
    uid: 'fb-user-99',
    getIdToken: async (forceRefresh) => {
      tokenFetchCalls.push(Boolean(forceRefresh));
      return forceRefresh ? 'fresh-jwt' : 'stale-jwt';
    },
  });

  assert.deepEqual(tokenFetchCalls, [false, true]);
  assert.equal(identity.firebaseUid, 'fb-user-99');
});

test('messaging service executes messaging-api without x-appwrite-* headers and reads buyer+seller inbox via TablesDB', async () => {
  const executionCalls: Array<{
    functionId: string;
    body?: string;
    method?: ExecutionMethod;
    headers?: Record<string, string>;
  }> = [];

  const convAsBuyer = makeConversation({
    $id: 'c_buyer_1',
    buyerAppwriteId: 'u_me',
    sellerAppwriteId: 'u_other_seller',
    lastMessageAt: '2026-12-20T09:00:00.000Z',
    buyerUnreadCount: 2,
    sellerUnreadCount: 0,
  });
  const convAsSeller = makeConversation({
    $id: 'c_seller_1',
    buyerUid: 'fb-other-buyer',
    sellerUid: 'fb-me',
    buyerAppwriteId: 'u_other_buyer',
    sellerAppwriteId: 'u_me',
    lastMessageAt: '2026-12-20T11:00:00.000Z',
    buyerUnreadCount: 0,
    sellerUnreadCount: 3,
  });

  const sentMsg = makeMessage({
    $id: 'm_saved_1',
    conversationId: 'c_buyer_1',
    body: 'Hello!',
    deliveryState: 'sent',
  });

  let readCallCount = 0;

  const functions: FunctionsExecutionLike = {
    async createExecution(params) {
      executionCalls.push(params);
      // Assert zero x-appwrite-* custom headers
      for (const key of Object.keys(params.headers ?? {})) {
        assert.equal(key.toLowerCase().startsWith('x-appwrite'), false);
      }

      const payload = JSON.parse(params.body || '{}') as Record<string, unknown>;
      if (payload.action === 'openOrGetConversation') {
        return {
          status: 'completed',
          responseStatusCode: 201,
          responseBody: JSON.stringify({ conversation: convAsBuyer, created: true }),
        };
      }
      if (payload.action === 'sendMessage') {
        return {
          status: 'completed',
          responseStatusCode: 201,
          responseBody: JSON.stringify({
            message: sentMsg,
            conversation: convAsBuyer,
            deduplicated: false,
          }),
        };
      }
      if (payload.action === 'markConversationRead') {
        readCallCount += 1;
        return {
          status: 'completed',
          responseStatusCode: 200,
          responseBody: JSON.stringify({
            markedCount: readCallCount === 1 ? 50 : 1,
            hasMore: readCallCount === 1,
            unreadCount: readCallCount === 1 ? 1 : 0,
          }),
        };
      }
      if (payload.action === 'ackDelivered') {
        const ids = payload.messageIds as string[];
        return {
          status: 'completed',
          responseStatusCode: 200,
          responseBody: JSON.stringify({ updatedCount: ids.length }),
        };
      }
      return {
        status: 'completed',
        responseStatusCode: 400,
        responseBody: JSON.stringify({ error: 'Unknown', code: 'unknown_action' }),
      };
    },
  };

  const tablesDB: TablesDBReadLike = {
    async listRows<Row = Record<string, unknown>>({
      tableId,
      queries,
    }: {
      databaseId: string;
      tableId: string;
      queries?: string[];
    }): Promise<{ total: number; rows: Row[] }> {
      if (tableId === 'conversations') {
        const q = (queries ?? []).join('|');
        if (q.includes('buyerAppwriteId')) {
          return { total: 1, rows: [convAsBuyer] as unknown as Row[] };
        }
        if (q.includes('sellerAppwriteId')) {
          return { total: 1, rows: [convAsSeller] as unknown as Row[] };
        }
      }
      if (tableId === 'messages') {
        return {
          total: 2,
          rows: [
            makeMessage({ $id: 'm_2', $createdAt: '2026-12-20T10:06:00.000Z' }),
            makeMessage({ $id: 'm_1', $createdAt: '2026-12-20T10:05:00.000Z' }),
          ] as unknown as Row[],
        };
      }
      return { total: 0, rows: [] };
    },
    async getRow() {
      throw new Error('Not expected');
    },
  };

  const service = createAppwriteMessagingService({
    config: {
      databaseId: 'thrifted_messaging',
      conversationsTableId: 'conversations',
      messagesTableId: 'messages',
      messagingFunctionId: 'messaging-api',
    },
    functions,
    tablesDB,
  });

  // Open conversation
  const opened = await service.openOrGetConversation({
    sellerUid: 'fb-seller-1',
    listingId: '11111111-1111-4111-8111-111111111111',
  });
  assert.equal(opened.created, true);

  // Send message
  const sent = await service.sendMessage({
    conversationId: 'c_buyer_1',
    body: 'Hello!',
    clientTempId: 'web_temp_12345',
  });
  assert.equal(sent.message.$id, 'm_saved_1');

  // Paginated markConversationRead drains all batches
  const readRes = await service.markConversationRead({
    conversationId: 'c_seller_1',
    readUpToCreatedAt: '2026-12-20T11:00:00.000Z',
  });
  assert.equal(readRes.markedCount, 51);
  assert.equal(readRes.hasMore, false);
  assert.equal(readRes.unreadCount, 0);

  // ackDelivered chunks batches > 50 cleanly
  const ids = Array.from({ length: 55 }, (_, i) => `m_${i}`);
  const ackRes = await service.ackDelivered({ conversationId: 'c_buyer_1', messageIds: ids });
  assert.equal(ackRes.updatedCount, 55);

  assert.equal(executionCalls.length, 6);

  // Fetch merged buyer + seller inbox sorted descending by lastMessageAt
  const inbox = await service.fetchConversations('u_me');
  assert.equal(inbox.length, 2);
  assert.equal(inbox[0].$id, 'c_seller_1');
  assert.equal(inbox[1].$id, 'c_buyer_1');
  assert.equal(getUnreadCountForViewer(inbox[0], 'u_me'), 3);
  assert.equal(getUnreadCountForViewer(inbox[1], 'u_me'), 2);

  // Fetch messages sorted ascending by $createdAt
  const thread = await service.fetchConversationMessages('c_buyer_1');
  assert.deepEqual(
    thread.map((m) => m.$id),
    ['m_1', 'm_2']
  );
});

test('messaging service throws typed MessagingClientError on function error status', async () => {
  const service = createAppwriteMessagingService({
    config: {
      databaseId: 'thrifted_messaging',
      conversationsTableId: 'conversations',
      messagesTableId: 'messages',
      messagingFunctionId: 'messaging-api',
    },
    functions: {
      async createExecution() {
        return {
          status: 'completed',
          responseStatusCode: 400,
          responseBody: JSON.stringify({
            error: 'You cannot message yourself on your own listing.',
            code: 'self_conversation',
          }),
        };
      },
    },
    tablesDB: {
      async listRows() {
        return { total: 0, rows: [] };
      },
      async getRow<Row = Record<string, unknown>>(): Promise<Row> {
        return {} as unknown as Row;
      },
    },
  });

  await assert.rejects(
    () =>
      service.openOrGetConversation({
        sellerUid: 'fb-me',
        listingId: '11111111-1111-4111-8111-111111111111',
      }),
    (err: unknown) =>
      err instanceof MessagingClientError &&
      err.status === 400 &&
      err.code === 'self_conversation'
  );
});

test('optimistic reconcile, failed retry idempotency, monotonic receipts, and watermark selection', () => {
  assert.equal(pickMonotonicAppwriteDeliveryState('read', 'delivered'), 'read');
  assert.equal(pickMonotonicAppwriteDeliveryState('read', 'sent'), 'read');
  assert.equal(pickMonotonicAppwriteDeliveryState('sending', 'sent'), 'sent');
  assert.equal(pickMonotonicAppwriteDeliveryState('sending', 'failed'), 'failed');
  assert.equal(pickMonotonicAppwriteDeliveryState('sent', 'failed'), 'sent');

  const optimistic: ClientMessageItem = {
    ...makeMessage({ $id: 'temp_web_abc123', clientTempId: 'web_abc123' }),
    deliveryState: 'sending',
    optimistic: true,
  };
  const committed = makeMessage({
    $id: 'm_real_1',
    clientTempId: 'web_abc123',
    deliveryState: 'sent',
  });

  // Upserting server row with matching clientTempId replaces the optimistic row cleanly
  const afterCommit = upsertAppwriteMessage([optimistic], committed);
  assert.equal(afterCommit.length, 1);
  assert.equal(afterCommit[0].$id, 'm_real_1');
  assert.equal(afterCommit[0].optimistic, false);

  // Keeping a failed local message alongside committed server history
  const failedDraft: ClientMessageItem = {
    ...makeMessage({
      $id: 'temp_web_fail99',
      clientTempId: 'web_fail99',
      $createdAt: '2026-12-20T10:08:00.000Z',
    }),
    deliveryState: 'failed',
    optimistic: true,
  };
  const merged = mergeAppwriteMessages([afterCommit[0], failedDraft], [committed]);
  assert.equal(merged.length, 2);
  assert.equal(merged[1].$id, 'temp_web_fail99');
  assert.equal(merged[1].clientTempId, 'web_fail99');

  // Watermark picks the latest incoming persisted message timestamp or conversation.lastMessageAt
  const watermark = getLatestReadWatermark(
    makeConversation({ lastMessageAt: '2026-12-20T10:05:00.000Z' }),
    [
      {
        $createdAt: '2026-12-20T10:07:30.000Z',
        recipientAppwriteId: 'u_seller_appwrite_1',
        optimistic: false,
      },
      {
        $createdAt: '2026-12-20T10:09:00.000Z',
        recipientAppwriteId: 'u_seller_appwrite_1',
        optimistic: true,
      },
    ],
    'u_seller_appwrite_1'
  );
  assert.equal(watermark, '2026-12-20T10:07:30.000Z');
});

test('resolveConversationListingContext resolves live product details, preserves distinct listings on reopen, and never infers from message text', () => {
  const listingA = makeProduct({
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Vintage Denim Jacket — Updated',
    price: 240,
    size: 'L',
    condition: 'New',
    images: ['https://cdn.example.com/jacket-live.webp'],
  });
  const listingB = makeProduct({
    id: '22222222-2222-4222-8222-222222222222',
    title: 'Cream Linen Overshirt',
    price: 165,
    size: 'M',
    images: ['https://cdn.example.com/overshirt-live.webp'],
  });

  // Reopening two separate conversations with the same seller keeps each listing context isolated
  const convA = makeConversation({
    $id: 'c_conv_a',
    listingId: listingA.id,
    listingTitleSnapshot: 'Vintage Denim Jacket',
    lastMessageText: 'Do you also still have that Cream Linen Overshirt?',
  });
  const convB = makeConversation({
    $id: 'c_conv_b',
    listingId: listingB.id,
    listingTitleSnapshot: 'Cream Linen Overshirt',
    lastMessageText: 'What about the Vintage Denim Jacket?',
  });

  const resolvedA = resolveConversationListingContext({
    conversation: convA,
    catalogProduct: listingA,
  });
  assert.equal(resolvedA.listingId, listingA.id);
  assert.equal(resolvedA.title, 'Vintage Denim Jacket — Updated');
  assert.equal(resolvedA.price, 240);
  assert.equal(resolvedA.size, 'L');
  assert.equal(resolvedA.condition, 'New');
  assert.equal(resolvedA.imageUrl, 'https://cdn.example.com/jacket-live.webp');
  assert.equal(resolvedA.isAvailable, true);
  assert.equal(resolvedA.isUnavailableInCatalog, false);

  const resolvedB = resolveConversationListingContext({
    conversation: convB,
    fetchedProduct: listingB,
  });
  assert.equal(resolvedB.listingId, listingB.id);
  assert.equal(resolvedB.title, 'Cream Linen Overshirt');
  assert.equal(resolvedB.price, 165);
  assert.equal(resolvedB.imageUrl, 'https://cdn.example.com/overshirt-live.webp');
  assert.equal(resolvedB.isAvailable, true);

  // Even if no product is resolved and message text mentions another garment, never infer from lastMessageText
  const unlinkedConv = makeConversation({
    listingId: '33333333-3333-4333-8333-333333333333',
    listingTitleSnapshot: null,
    lastMessageText: 'Interested in the Red Suede Loafers please!',
  });
  const resolvedUnlinked = resolveConversationListingContext({
    conversation: unlinkedConv,
  });
  assert.equal(resolvedUnlinked.title, 'Marketplace listing');
  assert.equal(resolvedUnlinked.price, null);
  assert.equal(resolvedUnlinked.imageUrl, undefined);
  assert.equal(resolvedUnlinked.isAvailable, false);
  assert.equal(resolvedUnlinked.isUnavailableInCatalog, true);
});

test('resolveConversationListingContext falls back cleanly for deleted or paused listings and respects hydrateConversationListingSnapshot', () => {
  const deletedListingConv = makeConversation({
    listingId: '44444444-4444-4444-8444-444444444444',
    listingTitleSnapshot: 'Retro Varsity Bomber',
    lastMessageText: 'Is this bomber available?',
  });

  const fallbackResolved = resolveConversationListingContext({
    conversation: deletedListingConv,
  });
  assert.equal(fallbackResolved.listingId, deletedListingConv.listingId);
  assert.equal(fallbackResolved.title, 'Retro Varsity Bomber');
  assert.equal(fallbackResolved.price, null);
  assert.equal(fallbackResolved.imageUrl, undefined);
  assert.equal(fallbackResolved.product, null);
  assert.equal(fallbackResolved.isAvailable, false);
  assert.equal(fallbackResolved.isUnavailableInCatalog, true);

  // Sold-out or paused seller listing still displays saved price/photo but marks unavailable
  const pausedProduct = makeProduct({
    id: '55555555-5555-4555-8555-555555555555',
    title: 'Pleated Midi Skirt',
    price: 110,
    stock: 0,
    active: false,
  });
  const pausedConv = makeConversation({
    listingId: pausedProduct.id,
    listingTitleSnapshot: 'Pleated Midi Skirt',
  });
  const pausedResolved = resolveConversationListingContext({
    conversation: pausedConv,
    sellerOwnProduct: pausedProduct,
  });
  assert.equal(pausedResolved.title, 'Pleated Midi Skirt');
  assert.equal(pausedResolved.price, 110);
  assert.equal(pausedResolved.isAvailable, false);
  assert.equal(pausedResolved.isUnavailableInCatalog, true);

  // Snapshot hydration preserves existing non-empty snapshot and fills missing snapshot from explicit hint only
  const preserved = hydrateConversationListingSnapshot(deletedListingConv, 'Different Hint Title');
  assert.equal(preserved.listingTitleSnapshot, 'Retro Varsity Bomber');

  const emptySnapConv = makeConversation({ listingTitleSnapshot: null });
  const filled = hydrateConversationListingSnapshot(emptySnapConv, 'Explicit Hint Listing');
  assert.equal(filled.listingTitleSnapshot, 'Explicit Hint Listing');
});

test('fetchPublicListingsByIds resolves Supabase rows + signed thumbnails, ignores non-UUID IDs, and handles deleted listings safely', async () => {
  const validUuid = '11111111-1111-4111-8111-111111111111';
  const missingUuid = '22222222-2222-4222-8222-222222222222';
  let requestedIds: readonly string[] = [];

  const rows: SupabaseJoinedListingContextRow[] = [
    {
      id: validUuid,
      seller_id: 'fb-seller-1',
      category_id: 'cat-1',
      title: 'Kente Accent Tote',
      description: 'Handwoven tote bag.',
      brand: 'Local Artisan',
      currency: 'GHS',
      price_pesewas: 18500,
      previous_price_pesewas: 22000,
      condition: 'New',
      size: 'One Size',
      gender: 'Unisex',
      location: 'Accra',
      delivery_option: 'Pickup & Rider Delivery',
      negotiable: true,
      stock: 2,
      status: 'published',
      defects: null,
      garment_art: {
        silhouette: 'tote',
        primaryColor: '#1F6E43',
        fabricNote: 'Woven cotton',
        conditionGrade: 'Minted',
      },
      created_at: '2026-12-19T12:00:00.000Z',
      updated_at: '2026-12-19T12:00:00.000Z',
      categories: { name: 'Bags' },
      listing_images: [
        { storage_path: 'fb-seller-1/listing/2.webp', position: 1 },
        { storage_path: 'fb-seller-1/listing/1.webp', position: 0 },
      ],
    },
  ];

  const resolvedMap = await fetchPublicListingsByIds(
    ['demo-non-uuid', validUuid, validUuid, missingUuid],
    {
      fetchRows: async (ids) => {
        requestedIds = ids;
        return rows;
      },
      signUrls: async (paths) =>
        new Map(paths.map((p) => [p, `https://storage.example.com/${p}`])),
    }
  );

  assert.deepEqual(requestedIds, [validUuid, missingUuid]);
  assert.equal(resolvedMap.size, 1);
  assert.equal(resolvedMap.has(missingUuid), false);

  const resolved = resolvedMap.get(validUuid);
  assert.ok(resolved);
  assert.equal(resolved.title, 'Kente Accent Tote');
  assert.equal(resolved.price, 185);
  assert.equal(resolved.category, 'Bags');
  assert.deepEqual(resolved.images, [
    'https://storage.example.com/fb-seller-1/listing/1.webp',
    'https://storage.example.com/fb-seller-1/listing/2.webp',
  ]);
  assert.equal(resolved.imageUrl, 'https://storage.example.com/fb-seller-1/listing/1.webp');
});

test('first message on homepage updates global unread badge immediately without refresh or double-counting', () => {
  const sellerAppwriteId = 'u_seller_appwrite_1';
  const buyerAppwriteId = 'u_buyer_appwrite_1';
  const convId = 'c_first_msg_1';

  // Case 1: Seller is on homepage (visibleConversationId = null) and messages.create arrives BEFORE conversation row.
  const firstMessage = makeMessage({
    $id: 'm_first_1',
    $createdAt: '2026-12-22T10:00:01.000Z',
    conversationId: convId,
    senderAppwriteId: buyerAppwriteId,
    recipientAppwriteId: sellerAppwriteId,
    deliveryState: 'sent',
  });

  let pending = recordPendingUnreadMessage([], {
    message: firstMessage,
    viewerAppwriteId: sellerAppwriteId,
    conversations: [],
    visibleConversationId: null,
  });
  assert.equal(pending.length, 1);
  assert.equal(computeGlobalUnreadCount([], sellerAppwriteId, pending), 1);

  // Duplicate messages.create delivery is idempotent.
  pending = recordPendingUnreadMessage(pending, {
    message: firstMessage,
    viewerAppwriteId: sellerAppwriteId,
    conversations: [],
    visibleConversationId: null,
  });
  assert.equal(pending.length, 1);
  assert.equal(computeGlobalUnreadCount([], sellerAppwriteId, pending), 1);

  // An initial conversation.create snapshot with sellerUnreadCount: 0 and lastMessageAt: null must NOT clear the badge.
  const emptyConvCreate = makeConversation({
    $id: convId,
    sellerAppwriteId,
    buyerAppwriteId,
    lastMessageAt: null,
    lastMessageText: null,
    sellerUnreadCount: 0,
  });
  assert.equal(computeGlobalUnreadCount([emptyConvCreate], sellerAppwriteId, pending), 1);

  // Second rapid message arrives before conversation update catches up -> badge shows 2.
  const secondMessage = makeMessage({
    $id: 'm_first_2',
    $createdAt: '2026-12-22T10:00:02.000Z',
    conversationId: convId,
    senderAppwriteId: buyerAppwriteId,
    recipientAppwriteId: sellerAppwriteId,
    deliveryState: 'sent',
  });
  pending = recordPendingUnreadMessage(pending, {
    message: secondMessage,
    viewerAppwriteId: sellerAppwriteId,
    conversations: [emptyConvCreate],
    visibleConversationId: null,
  });
  assert.equal(pending.length, 2);
  assert.equal(computeGlobalUnreadCount([emptyConvCreate], sellerAppwriteId, pending), 2);

  // Authoritative conversation.update arrives (lastMessageAt catches up, sellerUnreadCount = 2) -> reconciles to 2 with zero double-counting.
  const syncedConv = makeConversation({
    $id: convId,
    sellerAppwriteId,
    buyerAppwriteId,
    lastMessageAt: '2026-12-22T10:00:02.000Z',
    sellerUnreadCount: 2,
  });
  pending = reconcilePendingUnreadMessages(pending, [syncedConv], sellerAppwriteId);
  assert.equal(pending.length, 0);
  assert.equal(computeGlobalUnreadCount([syncedConv], sellerAppwriteId, pending), 2);

  // Case 2: Reversed order — conversation.update arrives first, then messages.create 50ms later -> stays 2 (never flashes 3).
  pending = recordPendingUnreadMessage(pending, {
    message: secondMessage,
    viewerAppwriteId: sellerAppwriteId,
    conversations: [syncedConv],
    visibleConversationId: null,
  });
  assert.equal(pending.length, 0);
  assert.equal(computeGlobalUnreadCount([syncedConv], sellerAppwriteId, pending), 2);

  // Case 3: Seller opens the thread (visibleConversationId = convId) -> incoming message does not create pending badge.
  pending = recordPendingUnreadMessage(pending, {
    message: makeMessage({
      $id: 'm_while_open',
      $createdAt: '2026-12-22T10:00:05.000Z',
      conversationId: convId,
      senderAppwriteId: buyerAppwriteId,
      recipientAppwriteId: sellerAppwriteId,
      deliveryState: 'sent',
    }),
    viewerAppwriteId: sellerAppwriteId,
    conversations: [syncedConv],
    visibleConversationId: convId,
  });
  assert.equal(pending.length, 0);

  // Case 4: Mark read prunes pending unread for that conversation cleanly.
  const pendingToClear = recordPendingUnreadMessage([], {
    message: makeMessage({
      $id: 'm_to_clear',
      $createdAt: '2026-12-22T10:00:10.000Z',
      conversationId: convId,
      senderAppwriteId: buyerAppwriteId,
      recipientAppwriteId: sellerAppwriteId,
      deliveryState: 'sent',
    }),
    viewerAppwriteId: sellerAppwriteId,
    conversations: [syncedConv],
    visibleConversationId: null,
  });
  assert.equal(pendingToClear.length, 1);
  assert.equal(
    prunePendingUnreadForConversation(
      pendingToClear,
      convId,
      Date.parse('2026-12-22T10:00:10.000Z')
    ).length,
    0
  );
});

test('mergeConversationEventRecord prevents out-of-order stale payloads from regressing unread state', () => {
  const newer = makeConversation({
    $id: 'c_order_guard',
    lastMessageText: 'Sending payment on delivery',
    lastMessageAt: '2026-12-22T10:05:00.000Z',
    sellerUnreadCount: 2,
    listingTitleSnapshot: 'Vintage Denim Jacket',
  });
  const staleCreate = makeConversation({
    $id: 'c_order_guard',
    lastMessageText: null,
    lastMessageAt: null,
    sellerUnreadCount: 0,
    listingTitleSnapshot: null,
  });

  const merged = mergeConversationEventRecord(newer, staleCreate);
  assert.equal(merged.lastMessageAt, '2026-12-22T10:05:00.000Z');
  assert.equal(merged.lastMessageText, 'Sending payment on delivery');
  assert.equal(merged.sellerUnreadCount, 2);
  assert.equal(merged.listingTitleSnapshot, 'Vintage Denim Jacket');

  // Same lastMessageAt with updated unreadCount = 0 (markConversationRead) MUST be accepted.
  const readReset = makeConversation({
    $id: 'c_order_guard',
    lastMessageText: 'Sending payment on delivery',
    lastMessageAt: '2026-12-22T10:05:00.000Z',
    sellerUnreadCount: 0,
    sellerLastReadAt: '2026-12-22T10:06:00.000Z',
    listingTitleSnapshot: null,
  });
  const afterRead = mergeConversationEventRecord(newer, readReset);
  assert.equal(afterRead.sellerUnreadCount, 0);
  assert.equal(afterRead.sellerLastReadAt, '2026-12-22T10:06:00.000Z');
  assert.equal(afterRead.listingTitleSnapshot, 'Vintage Denim Jacket');
});

test('classifyAppwriteRealtimeEvent handles payload shapes, upsert/delete events, and channel fallbacks', () => {
  const config = { conversationsTableId: 'conversations', messagesTableId: 'messages' };

  assert.equal(extractAppwriteRealtimeEventType(['tablesdb.db.tables.messages.rows.m1.create']), 'create');
  assert.equal(extractAppwriteRealtimeEventType(['tablesdb.db.tables.conversations.rows.c1.upsert']), 'update');
  assert.equal(extractAppwriteRealtimeEventType(['tablesdb.db.tables.conversations.rows.c1.delete']), 'delete');

  const convEvent = classifyAppwriteRealtimeEvent(
    {
      events: ['tablesdb.thrifted_messaging.tables.conversations.rows.c_1.update'],
      payload: makeConversation({ $id: 'c_1' }) as unknown as Record<string, unknown>,
    },
    config
  );
  assert.equal(convEvent.kind, 'conversation');
  assert.equal(convEvent.eventType, 'update');

  const msgEvent = classifyAppwriteRealtimeEvent(
    {
      events: ['tablesdb.thrifted_messaging.tables.messages.rows.m_1.create'],
      payload: makeMessage({ $id: 'm_1' }) as unknown as Record<string, unknown>,
    },
    config
  );
  assert.equal(msgEvent.kind, 'message');
  assert.equal(msgEvent.eventType, 'create');

  // Sparse delete event with only $id falls back to channel name.
  const sparseDelete = classifyAppwriteRealtimeEvent(
    {
      channels: ['tablesdb.thrifted_messaging.tables.conversations.rows'],
      events: ['tablesdb.thrifted_messaging.tables.conversations.rows.c_deleted.delete'],
      payload: { $id: 'c_deleted' },
    },
    config
  );
  assert.equal(sparseDelete.kind, 'conversation');
  assert.equal(sparseDelete.eventType, 'delete');

  const legacyDbMessage = classifyAppwriteRealtimeEvent(
    {
      channels: ['databases.thrifted_messaging.collections.messages.documents'],
      events: ['databases.thrifted_messaging.collections.messages.documents.m_leg.create'],
      payload: { $id: 'm_leg' },
    },
    config
  );
  assert.equal(legacyDbMessage.kind, 'message');
  assert.equal(legacyDbMessage.eventType, 'create');
});

test('Appwrite Realtime subscription hub handles reconnects, auth error codes, disconnect, and zero listener leaks', async () => {
  const openCallbacks: Array<() => void> = [];
  const closeCallbacks: Array<() => void> = [];
  const errorCallbacks: Array<(error: Error, statusCode?: number) => void> = [];
  const subscribedCallbacks = new Set<
    (event: AppwriteRealtimeEventLike & { payload: Record<string, unknown> }) => void
  >();
  let unsubCount = 0;
  let disconnectCount = 0;
  const subscribedChannels: string[][] = [];

  const mockRealtime: AppwriteRealtimeClientLike = {
    async subscribe(channels, callback) {
      subscribedChannels.push(channels.map((ch) => String(ch)));
      const cb = callback as unknown as (
        event: AppwriteRealtimeEventLike & { payload: Record<string, unknown> }
      ) => void;
      subscribedCallbacks.add(cb);
      return {
        async unsubscribe() {
          unsubCount += 1;
          subscribedCallbacks.delete(cb);
        },
      };
    },
    async disconnect() {
      disconnectCount += 1;
    },
    onOpen(cb) {
      openCallbacks.push(cb);
    },
    onClose(cb) {
      closeCallbacks.push(cb);
    },
    onError(cb) {
      errorCallbacks.push(cb);
    },
  };

  let reconnects = 0;
  let closes = 0;
  const errors: Array<number | undefined> = [];
  const receivedMsgIds: string[] = [];

  const config = {
    databaseId: 'thrifted_messaging',
    conversationsTableId: 'conversations',
    messagesTableId: 'messages',
  };

  const dispose1 = createAppwriteRealtimeSubscription({ config, realtime: mockRealtime }, {
    onConversationChange: () => {},
    onMessageChange: (_type, row) => receivedMsgIds.push(row.$id),
    onReconnect: () => {
      reconnects += 1;
    },
    onClose: () => {
      closes += 1;
    },
    onError: (_err, statusCode) => errors.push(statusCode),
  });

  // Hub registers native listeners ONCE even across multiple subscriptions.
  const dispose2 = createAppwriteRealtimeSubscription({ config, realtime: mockRealtime }, {
    onConversationChange: () => {},
    onMessageChange: () => {},
  });
  await dispose2();

  assert.equal(openCallbacks.length, 1);
  assert.equal(closeCallbacks.length, 1);
  assert.equal(errorCallbacks.length, 1);
  assert.deepEqual(subscribedChannels[0], [
    'tablesdb.thrifted_messaging.tables.conversations.rows',
    'tablesdb.thrifted_messaging.tables.messages.rows',
  ]);

  // Initial open does NOT trigger reconnect; subsequent close -> open DOES trigger reconnect.
  openCallbacks.forEach((cb) => cb());
  assert.equal(reconnects, 0);
  closeCallbacks.forEach((cb) => cb());
  assert.equal(closes, 1);
  openCallbacks.forEach((cb) => cb());
  assert.equal(reconnects, 1);

  // Auth error status code (401) propagates to MessagingContext recovery handler.
  errorCallbacks.forEach((cb) => cb(new Error('Unauthorized'), 401));
  assert.deepEqual(errors, [401]);

  // Live incoming message reaches subscriber.
  const emitEvent = (event: AppwriteRealtimeEventLike & { payload: Record<string, unknown> }) => {
    subscribedCallbacks.forEach((cb) => cb(event));
  };
  emitEvent({
    events: ['tablesdb.thrifted_messaging.tables.messages.rows.m_live.create'],
    payload: makeMessage({ $id: 'm_live' }) as unknown as Record<string, unknown>,
  });
  assert.deepEqual(receivedMsgIds, ['m_live']);

  await dispose1();
  assert.equal(unsubCount, 2);

  // Events after unsubscribe are ignored.
  emitEvent({
    events: ['tablesdb.thrifted_messaging.tables.messages.rows.m_after.create'],
    payload: makeMessage({ $id: 'm_after' }) as unknown as Record<string, unknown>,
  });
  assert.deepEqual(receivedMsgIds, ['m_live']);
  openCallbacks.forEach((cb) => cb());
  assert.equal(reconnects, 1);
  assert.equal(disconnectCount, 0);
});

test('Auth Bridge session manager cancels in-flight establishSession after clearSession', async () => {
  let activeAccount: { $id: string; prefs?: Record<string, unknown> } | null = null;
  let resolveBridge!: (res: Response) => void;
  let markBridgeStarted!: () => void;
  const bridgeStarted = new Promise<void>((resolve) => {
    markBridgeStarted = resolve;
  });
  let deleteSessionCalls = 0;

  const manager = createAppwriteAuthSessionManager({
    authBridgeUrl: 'https://bridge.example.com',
    account: {
      async get() {
        if (!activeAccount) {
          const err = new Error('Unauthorized') as Error & { code: number };
          err.code = 401;
          throw err;
        }
        return activeAccount;
      },
      async createSession() {
        activeAccount = {
          $id: await deriveAppwriteUserId('fb-user-slow'),
          prefs: { firebaseUid: 'fb-user-slow' },
        };
        return {};
      },
      async deleteSession() {
        deleteSessionCalls += 1;
        activeAccount = null;
        return {};
      },
    },
    fetchImpl: (() => {
      markBridgeStarted();
      return new Promise<Response>((resolve) => {
        resolveBridge = resolve;
      });
    }) as typeof fetch,
  });

  const pendingLogin = manager.ensureSession({
    uid: 'fb-user-slow',
    getIdToken: async () => 'jwt-slow',
  });

  await bridgeStarted;

  // User signs out while bridge exchange is still pending.
  await manager.clearSession();
  resolveBridge(new Response(JSON.stringify({ tokenId: 't_old', secret: 's_old' }), { status: 200 }));

  await assert.rejects(() => pendingLogin, /cancelled/i);
  assert.equal(manager.getCachedIdentity(), null);
  assert.equal(activeAccount, null);
  assert.equal(deleteSessionCalls >= 1, true);
});

test('MarketplaceBrowser consumes live unreadMessagesCount from useMessaging and MessagingContext disconnects Realtime on logout/switch', () => {
  const browserSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/MarketplaceBrowser.tsx'),
    'utf8'
  );
  assert.match(browserSource, /import\s+\{\s*useMessaging\s*\}\s+from\s+'\.\.\/context\/MessagingContext'/);
  assert.match(browserSource, /const\s+\{\s*unreadMessagesCount\s*\}\s*=\s*useMessaging\(\)/);
  const marketplaceDestructure = browserSource.match(/const\s+\{[\s\S]*?\}\s*=\s*useMarketplace\(\)/);
  assert.ok(marketplaceDestructure);
  assert.doesNotMatch(marketplaceDestructure[0], /\bunreadMessagesCount\b/);

  const contextSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/MessagingContext.tsx'),
    'utf8'
  );
  assert.match(contextSource, /disconnectAppwriteRealtime\(\)/);
  assert.match(contextSource, /computeGlobalUnreadCount\(/);
  assert.match(contextSource, /recordPendingUnreadMessage\(/);
  assert.match(contextSource, /onReconnect:/);
  assert.match(contextSource, /onError:/);
});

test('existing unread messages hydrate immediately after fresh login and track inboxHydrated accurately', () => {
  const sellerAppwriteId = 'u_seller_fresh';
  const buyerConv = makeConversation({
    $id: 'c_buyer_unread',
    buyerAppwriteId: sellerAppwriteId,
    sellerAppwriteId: 'u_other_seller',
    lastMessageAt: '2026-12-22T09:00:00.000Z',
    buyerUnreadCount: 2,
    sellerUnreadCount: 0,
  });
  const sellerConv = makeConversation({
    $id: 'c_seller_unread',
    buyerAppwriteId: 'u_other_buyer',
    sellerAppwriteId: sellerAppwriteId,
    lastMessageAt: '2026-12-22T09:30:00.000Z',
    buyerUnreadCount: 0,
    sellerUnreadCount: 3,
  });
  const readConv = makeConversation({
    $id: 'c_already_read',
    buyerAppwriteId: 'u_other_buyer_2',
    sellerAppwriteId: sellerAppwriteId,
    lastMessageAt: '2026-12-22T08:00:00.000Z',
    buyerUnreadCount: 0,
    sellerUnreadCount: 0,
  });

  const hydrated = reconcileConversationsSnapshot([], [buyerConv, sellerConv, readConv]);
  assert.deepEqual(
    hydrated.map((c) => c.$id),
    ['c_seller_unread', 'c_buyer_unread', 'c_already_read']
  );
  assert.equal(computeGlobalUnreadCount(hydrated, sellerAppwriteId, []), 5);

  const contextSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/MessagingContext.tsx'),
    'utf8'
  );
  // Initial sync state starts false and resets on logout / account switch.
  assert.match(contextSource, /const \[inboxHydrated, setInboxHydrated\] = useState\(false\);/);
  assert.match(contextSource, /inboxHydratedRef\.current = true;\s*initialHydrateAttemptsRef\.current = 0;\s*setInboxHydrated\(true\);/);
  assert.match(contextSource, /if\s*\(\s*!inboxHydratedRef\.current\s*&&/);
  assert.match(contextSource, /void ackUnreadConversationsDelivery\(reconciled, activeIdentity, generation\);/);
  // All three badge surfaces share useMessaging().unreadMessagesCount.
  for (const relPath of [
    'src/components/Header.tsx',
    'src/components/MobileBottomNav.tsx',
    'src/components/MarketplaceBrowser.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    assert.match(src, /useMessaging\(\)/, `${relPath} should read from useMessaging()`);
    assert.match(src, /\bunreadMessagesCount\b/, `${relPath} should consume unreadMessagesCount`);
  }
});

test('first incoming message arriving during initial subscription setup triggers onSubscribed reconciliation', async () => {
  const pendingResolvers: Array<() => void> = [];
  let unsubCount = 0;

  const mockRealtime: AppwriteRealtimeClientLike = {
    subscribe() {
      return new Promise((resolve) => {
        pendingResolvers.push(() =>
          resolve({
            async unsubscribe() {
              unsubCount += 1;
            },
          })
        );
      });
    },
    async disconnect() {},
  };

  const config = {
    databaseId: 'thrifted_messaging',
    conversationsTableId: 'conversations',
    messagesTableId: 'messages',
  };

  let sub1Fired = 0;
  let sub2Fired = 0;
  let disposedSubFired = 0;

  const dispose1 = createAppwriteRealtimeSubscription({ config, realtime: mockRealtime }, {
    onConversationChange: () => {},
    onMessageChange: () => {},
    onSubscribed: () => {
      sub1Fired += 1;
    },
  });
  const dispose2 = createAppwriteRealtimeSubscription({ config, realtime: mockRealtime }, {
    onConversationChange: () => {},
    onMessageChange: () => {},
    onSubscribed: () => {
      sub2Fired += 1;
    },
  });
  const disposeEarly = createAppwriteRealtimeSubscription({ config, realtime: mockRealtime }, {
    onConversationChange: () => {},
    onMessageChange: () => {},
    onSubscribed: () => {
      disposedSubFired += 1;
    },
  });

  // Dispose the third subscription before the WebSocket subscription resolves.
  const earlyDisposePromise = disposeEarly();

  assert.equal(sub1Fired, 0);
  assert.equal(sub2Fired, 0);

  pendingResolvers.forEach((resolve) => resolve());
  await Promise.resolve();
  await Promise.resolve();
  await earlyDisposePromise;

  assert.equal(sub1Fired, 1);
  assert.equal(sub2Fired, 1);
  assert.equal(disposedSubFired, 0);
  assert.equal(unsubCount, 1);

  await dispose1();
  await dispose2();
  assert.equal(unsubCount, 3);

  const contextSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/MessagingContext.tsx'),
    'utf8'
  );
  assert.match(contextSource, /onSubscribed:\s*\(\)\s*=>\s*\{[\s\S]*?void refreshInbox\(\);/);
});

test('realtime events arriving before initial inbox hydration completes are preserved without double-counting', () => {
  const sellerAppwriteId = 'u_seller_race';
  const fetchStartedAtMs = 1_700_000_000_000;

  // Brand-new conversation arrived via Realtime while initial fetchConversations was in flight.
  const liveBrandNewConv = makeConversation({
    $id: 'c_live_new',
    sellerAppwriteId,
    buyerAppwriteId: 'u_buyer_new',
    lastMessageAt: '2026-12-22T10:01:00.000Z',
    sellerUnreadCount: 1,
  });
  // Existing conversation got a newer Realtime update while initial fetch returned stale unread=0.
  const liveUpdatedConv = makeConversation({
    $id: 'c_existing',
    sellerAppwriteId,
    buyerAppwriteId: 'u_buyer_existing',
    lastMessageAt: '2026-12-22T10:02:00.000Z',
    lastMessageText: 'Can you deliver today?',
    sellerUnreadCount: 1,
  });
  const staleFetchedExisting = makeConversation({
    $id: 'c_existing',
    sellerAppwriteId,
    buyerAppwriteId: 'u_buyer_existing',
    lastMessageAt: '2026-12-22T09:50:00.000Z',
    lastMessageText: 'Hello',
    sellerUnreadCount: 0,
  });
  // Old conversation deleted on server before fetch; NOT touched by Realtime after fetchStartedAtMs.
  const deletedOldConv = makeConversation({
    $id: 'c_deleted_old',
    sellerAppwriteId,
    buyerAppwriteId: 'u_buyer_old',
    lastMessageAt: '2026-12-21T10:00:00.000Z',
    sellerUnreadCount: 1,
  });

  const touchedAtById = new Map<string, number>([
    ['c_live_new', fetchStartedAtMs + 20],
    ['c_existing', fetchStartedAtMs + 35],
    ['c_deleted_old', fetchStartedAtMs - 500],
  ]);

  const reconciled = reconcileConversationsSnapshot(
    [liveBrandNewConv, liveUpdatedConv, deletedOldConv],
    [staleFetchedExisting],
    { touchedAtById, fetchStartedAtMs }
  );

  assert.deepEqual(
    reconciled.map((c) => c.$id),
    ['c_existing', 'c_live_new']
  );
  const existingAfter = reconciled.find((c) => c.$id === 'c_existing');
  assert.equal(existingAfter?.sellerUnreadCount, 1);
  assert.equal(existingAfter?.lastMessageText, 'Can you deliver today?');
  assert.equal(computeGlobalUnreadCount(reconciled, sellerAppwriteId, []), 2);

  // Pending message received BEFORE initial fetchConversations returned reconciles without flashing 3.
  const pendingBeforeHydrate = recordPendingUnreadMessage([], {
    message: makeMessage({
      $id: 'm_early_msg',
      $createdAt: '2026-12-22T10:01:00.000Z',
      conversationId: 'c_live_new',
      senderAppwriteId: 'u_buyer_new',
      recipientAppwriteId: sellerAppwriteId,
      deliveryState: 'sent',
    }),
    viewerAppwriteId: sellerAppwriteId,
    conversations: [],
    visibleConversationId: null,
  });
  assert.equal(computeGlobalUnreadCount([], sellerAppwriteId, pendingBeforeHydrate), 1);
  const remainingPending = reconcilePendingUnreadMessages(
    pendingBeforeHydrate,
    reconciled,
    sellerAppwriteId
  );
  assert.equal(remainingPending.length, 0);
  assert.equal(computeGlobalUnreadCount(reconciled, sellerAppwriteId, remainingPending), 2);
});

test('delivery acknowledgement selects unread incoming conversations after session ready without marking them read', () => {
  const sellerAppwriteId = 'u_seller_ack';
  const sellerFirebaseUid = 'fb-seller-ack';

  const unreadIncoming = makeConversation({
    $id: 'c_ack_incoming',
    buyerUid: 'fb-buyer-1',
    sellerUid: sellerFirebaseUid,
    buyerAppwriteId: 'u_buyer_1',
    sellerAppwriteId,
    lastMessageSenderUid: 'fb-buyer-1',
    lastMessageAt: '2026-12-22T10:05:00.000Z',
    sellerUnreadCount: 1,
    buyerUnreadCount: 0,
  });
  const unreadSelfSent = makeConversation({
    $id: 'c_ack_self',
    buyerUid: sellerFirebaseUid,
    sellerUid: 'fb-seller-2',
    buyerAppwriteId: sellerAppwriteId,
    sellerAppwriteId: 'u_seller_2',
    lastMessageSenderUid: sellerFirebaseUid,
    lastMessageAt: '2026-12-22T10:06:00.000Z',
    buyerUnreadCount: 1,
    sellerUnreadCount: 0,
  });
  const alreadyRead = makeConversation({
    $id: 'c_ack_read',
    buyerUid: 'fb-buyer-3',
    sellerUid: sellerFirebaseUid,
    buyerAppwriteId: 'u_buyer_3',
    sellerAppwriteId,
    lastMessageSenderUid: 'fb-buyer-3',
    lastMessageAt: '2026-12-22T10:04:00.000Z',
    sellerUnreadCount: 0,
    buyerUnreadCount: 0,
  });
  const visibleThread = makeConversation({
    $id: 'c_ack_visible',
    buyerUid: 'fb-buyer-4',
    sellerUid: sellerFirebaseUid,
    buyerAppwriteId: 'u_buyer_4',
    sellerAppwriteId,
    lastMessageSenderUid: 'fb-buyer-4',
    lastMessageAt: '2026-12-22T10:07:00.000Z',
    sellerUnreadCount: 2,
    buyerUnreadCount: 0,
  });

  const checked = new Set<string>();
  const firstPass = selectConversationsNeedingDeliveryAck(
    [unreadIncoming, unreadSelfSent, alreadyRead, visibleThread],
    sellerAppwriteId,
    sellerFirebaseUid,
    checked,
    { visibleConversationId: 'c_ack_visible' }
  );
  assert.deepEqual(
    firstPass.map((c) => c.$id),
    ['c_ack_incoming']
  );

  // Mark signature checked so repeated sync polls don't re-fetch messages unnecessarily.
  checked.add(buildDeliveryAckSignature(unreadIncoming, sellerAppwriteId));
  assert.deepEqual(
    selectConversationsNeedingDeliveryAck(
      [unreadIncoming],
      sellerAppwriteId,
      sellerFirebaseUid,
      checked
    ),
    []
  );

  // When a new message arrives on the same conversation, its signature changes and is selected again.
  const withSecondMessage = makeConversation({
    ...unreadIncoming,
    lastMessageAt: '2026-12-22T10:08:00.000Z',
    sellerUnreadCount: 2,
  });
  const secondPass = selectConversationsNeedingDeliveryAck(
    [withSecondMessage],
    sellerAppwriteId,
    sellerFirebaseUid,
    checked
  );
  assert.deepEqual(
    secondPass.map((c) => c.$id),
    ['c_ack_incoming']
  );

  // maxConversations cap is honored.
  const many = Array.from({ length: 12 }, (_, idx) =>
    makeConversation({
      $id: `c_cap_${idx}`,
      sellerUid: sellerFirebaseUid,
      sellerAppwriteId,
      lastMessageSenderUid: 'fb-buyer-cap',
      sellerUnreadCount: 1,
    })
  );
  assert.equal(
    selectConversationsNeedingDeliveryAck(many, sellerAppwriteId, sellerFirebaseUid, new Set(), {
      maxConversations: 5,
    }).length,
    5
  );

  // Verify MessagingContext ackUnreadConversationsDelivery uses ackDelivered (NOT markConversationRead)
  // and deletes failed signatures so future syncs retry.
  const contextSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/context/MessagingContext.tsx'),
    'utf8'
  );
  const ackFnMatch = contextSource.match(
    /const ackUnreadConversationsDelivery = useCallback\([\s\S]*?\n  \);/
  );
  assert.ok(ackFnMatch, 'Expected ackUnreadConversationsDelivery callback in MessagingContext.tsx');
  assert.match(ackFnMatch[0], /ackIncomingSentMessages\(/);
  assert.match(ackFnMatch[0], /checkedDeliveryAckSignaturesRef\.current\.delete\(signature\)/);
  assert.doesNotMatch(ackFnMatch[0], /markConversationAsRead|markConversationRead/);
});
