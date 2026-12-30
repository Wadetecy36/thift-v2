import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  computeGlobalUnreadCount,
  createSupabaseMessagingService,
  createSupabaseMessagingSubscriber,
  getLastReadAtForViewer,
  getLatestReadWatermark,
  getUnreadCountForViewer,
  isConversationParticipantOrStoreOwner,
  isStoreSideViewer,
  recordPendingUnreadMessage,
  selectConversationsNeedingDeliveryAck,
  type DbMarketplaceConversationRow,
  type DbMarketplaceMessageRow,
  type MarketplaceConversation,
} from '../src/lib/supabase/messaging';
import type {
  RealtimeChannelLike,
  RealtimeClientLike,
} from '../src/lib/supabase/notifications';
import { conversationFromMarketplace } from '../src/v0/lib/mapping';

const CONV_HISTORICAL = '40000000-0000-4000-8000-000000000401';
const MSG_BUYER_1 = '50000000-0000-4000-8000-000000000501';
const MSG_OWNER_REPLY = '50000000-0000-4000-8000-000000000502';
const LISTING_1 = '30000000-0000-4000-8000-000000000301';

const CUSTOMER_UID = 'firebase-customer-1';
const FORMER_SELLER_UID = 'firebase-former-seller';
const STORE_OWNER_UID = 'firebase-current-store-owner';
const SUPER_ADMIN_UID = 'firebase-super-admin-readonly';

function readProjectFile(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), 'utf8');
}

function makeConversationRow(
  overrides: Partial<DbMarketplaceConversationRow> = {}
): DbMarketplaceConversationRow {
  return {
    id: CONV_HISTORICAL,
    buyer_uid: CUSTOMER_UID,
    seller_uid: FORMER_SELLER_UID,
    listing_id: LISTING_1,
    last_message_at: '2026-12-29T10:00:00.000Z',
    last_message_preview: 'Is the denim jacket still available?',
    last_message_sender_uid: CUSTOMER_UID,
    buyer_unread_count: 0,
    seller_unread_count: 2,
    buyer_last_read_at: '2026-12-29T10:00:00.000Z',
    seller_last_read_at: null,
    created_at: '2026-12-29T09:50:00.000Z',
    updated_at: '2026-12-29T10:00:00.000Z',
    ...overrides,
  };
}

function makeAppConversation(
  overrides: Partial<MarketplaceConversation> = {}
): MarketplaceConversation {
  return {
    id: CONV_HISTORICAL,
    buyerUid: CUSTOMER_UID,
    sellerUid: FORMER_SELLER_UID,
    listingId: LISTING_1,
    listingTitleSnapshot: 'Vintage Denim Jacket',
    lastMessageAt: '2026-12-29T10:00:00.000Z',
    lastMessagePreview: 'Is the denim jacket still available?',
    lastMessageSenderUid: CUSTOMER_UID,
    buyerUnreadCount: 0,
    sellerUnreadCount: 2,
    buyerLastReadAt: '2026-12-29T10:00:00.000Z',
    sellerLastReadAt: null,
    createdAt: '2026-12-29T09:50:00.000Z',
    updatedAt: '2026-12-29T10:00:00.000Z',
    ...overrides,
  };
}

function createFakeRealtimeClient() {
  const listeners: Array<{
    filter: Record<string, unknown>;
    callback: (payload: { eventType: string; new?: Record<string, unknown> }) => void;
  }> = [];

  const channel: RealtimeChannelLike = {
    on(_type, filter, callback) {
      listeners.push({
        filter: filter as Record<string, unknown>,
        callback: callback as (payload: { eventType: string; new?: Record<string, unknown> }) => void,
      });
      return channel;
    },
    subscribe(cb) {
      cb?.('SUBSCRIBED');
      return channel;
    },
  };

  const client: RealtimeClientLike = {
    realtime: {
      setAuth: async () => {},
    },
    channel: () => channel,
    removeChannel: async () => 'ok',
  };

  return { client, listeners };
}

test('single-owner messaging migration preserves RLS, email-free auth, and read-only Super Admin', () => {
  const sql = readProjectFile(
    'supabase/migrations/20261229200000_single_owner_store_messaging_access.sql'
  );

  assert.match(sql, /create or replace function public\.is_thrifted_store_conversation\(/);
  assert.match(sql, /set search_path = ''/);
  assert.match(sql, /public\.is_thrifted_authorized_seller\(\) is true/);
  assert.match(sql, /p_buyer_uid is distinct from \(auth\.jwt\(\)->>'sub'\)/);
  assert.match(sql, /marketplace_conversations_last_sender_uid_valid/);
  assert.match(sql, /public\.is_thrifted_admin\(\)/);

  // Must never authorize by email.
  assert.doesNotMatch(sql, /auth\.jwt\(\)->>'email'/i);
  assert.doesNotMatch(sql, /email_verified/i);

  // Helper must never query marketplace_conversations itself (prevents RLS recursion).
  const helperStart = sql.indexOf('create or replace function public.is_thrifted_store_conversation');
  const helperEnd = sql.indexOf('revoke all on function public.is_thrifted_store_conversation');
  const helperBody = sql.slice(helperStart, helperEnd);
  assert.doesNotMatch(helperBody, /from\s+public\.marketplace_conversations/i);

  // Super Admin must NOT be granted INSERT/UPDATE/DELETE messaging policies.
  const insertPolicyMatch = sql.match(
    /create policy "conversation participants send messages as themselves"[\s\S]*?;/
  );
  assert.ok(insertPolicyMatch, 'INSERT policy must exist');
  assert.doesNotMatch(insertPolicyMatch[0], /is_thrifted_admin/i);
  assert.doesNotMatch(insertPolicyMatch[0], /conv\.seller_uid\s*=/i);

  const updatePolicyMatch = sql.match(
    /create policy "recipients acknowledge delivery and read state on incoming messages"[\s\S]*?;/
  );
  assert.ok(updatePolicyMatch, 'UPDATE policy must exist');
  assert.doesNotMatch(updatePolicyMatch[0], /is_thrifted_admin/i);
  assert.doesNotMatch(updatePolicyMatch[0], /conv\.seller_uid\s*=/i);

  // Neither SELECT policy nor RPCs/triggers may bypass seller_users via bare seller_uid = sub.
  const convSelectMatch = sql.match(
    /create policy "participants and admins read marketplace conversations"[\s\S]*?;/
  );
  assert.ok(convSelectMatch, 'Conversations SELECT policy must exist');
  assert.doesNotMatch(convSelectMatch[0], /\bseller_uid\s*=/i);

  const msgSelectMatch = sql.match(
    /create policy "participants and admins read marketplace messages"[\s\S]*?;/
  );
  assert.ok(msgSelectMatch, 'Messages SELECT policy must exist');
  assert.doesNotMatch(msgSelectMatch[0], /conv\.seller_uid\s*=/i);
  assert.doesNotMatch(msgSelectMatch[0], /recipient_uid\s*=/i);

  const ackFnMatch = sql.match(
    /create or replace function public\.ack_marketplace_messages_delivered[\s\S]*?\$\$;/
  );
  assert.ok(ackFnMatch, 'ack_marketplace_messages_delivered must exist');
  assert.doesNotMatch(ackFnMatch[0], /caller_uid\s*=\s*conv_row\.seller_uid/i);

  const markReadFnMatch = sql.match(
    /create or replace function public\.mark_marketplace_messages_read[\s\S]*?\$\$;/
  );
  assert.ok(markReadFnMatch, 'mark_marketplace_messages_read must exist');
  assert.doesNotMatch(markReadFnMatch[0], /caller_uid\s*=\s*conv_row\.seller_uid/i);

  const unreadCountFnMatch = sql.match(
    /create or replace function public\.get_unread_marketplace_message_count[\s\S]*?\$\$;/
  );
  assert.ok(unreadCountFnMatch, 'get_unread_marketplace_message_count must exist');
  assert.doesNotMatch(unreadCountFnMatch[0], /seller_uid\s*=\s*\(select auth\.jwt\(\)->>'sub'\)/i);

  // Trigger must be explicitly SECURITY INVOKER and guard against PostgREST session_user escalation.
  const prepTriggerMatch = sql.match(
    /create or replace function public\.prepare_marketplace_message_insert[\s\S]*?\$\$;/
  );
  assert.ok(prepTriggerMatch, 'prepare_marketplace_message_insert must exist');
  assert.match(prepTriggerMatch[0], /\bsecurity invoker\b/i);
  assert.doesNotMatch(prepTriggerMatch[0], /\bsecurity definer\b/i);
  assert.match(prepTriggerMatch[0], /current_user = 'service_role'/);
  assert.match(prepTriggerMatch[0], /current_user not in \('anon', 'authenticated'\)/);
  assert.match(prepTriggerMatch[0], /session_user not in \('anon', 'authenticated', 'authenticator'\)/);
  assert.match(prepTriggerMatch[0], /is_store_owner/);

  // Verify no destructive statements appear in the forward migration.
  assert.doesNotMatch(sql, /\bdelete\s+from\b/i);
  assert.doesNotMatch(sql, /\btruncate\b/i);
  assert.doesNotMatch(sql, /\bdrop\s+table\b/i);
});

test('single_owner_messaging_rls pgTAP test plan matches exact assertion count and covers all 5 invariants', () => {
  const testSql = readProjectFile(
    'supabase/tests/database/single_owner_messaging_rls.test.sql'
  );
  const planMatch = testSql.match(/select plan\((\d+)\);/);
  assert.ok(planMatch, 'pgTAP plan(N) declaration must exist');
  const planned = Number(planMatch[1]);
  const assertions = testSql.match(/select\s+(?:is|ok)\(/g) ?? [];
  assert.equal(assertions.length, planned);

  assert.match(testSql, /authorised store owner can reply inside historical transferred conversation/);
  assert.match(testSql, /super admin without seller_users enrollment cannot reply even when conv\.seller_uid equals admin UID/);
  assert.match(testSql, /deactivated seller cannot send messages through historical conv\.seller_uid ownership/);
  assert.match(testSql, /super admin retains read-only visibility across all marketplace conversations/);
  assert.match(testSql, /customer can still send follow-up messages in own conversation/);

  const messagingBaselineTestSql = readProjectFile(
    'supabase/tests/database/messaging_rls.test.sql'
  );
  assert.match(messagingBaselineTestSql, /insert into public\.seller_users/i);
});

test('store-side helpers resolve historical conversations only for authorised store owner', () => {
  const conv = makeAppConversation();

  // Authorised store owner sees store-side unread state & watermark on historical thread.
  assert.equal(isStoreSideViewer(conv, STORE_OWNER_UID, true), true);
  assert.equal(isConversationParticipantOrStoreOwner(conv, STORE_OWNER_UID, true), true);
  assert.equal(getUnreadCountForViewer(conv, STORE_OWNER_UID, true), 2);
  assert.equal(getLastReadAtForViewer(conv, STORE_OWNER_UID, true), null);

  // Without store-owner flag (default), non-participant UID gets zero access/unread.
  assert.equal(isStoreSideViewer(conv, SUPER_ADMIN_UID, false), false);
  assert.equal(isConversationParticipantOrStoreOwner(conv, SUPER_ADMIN_UID, false), false);
  assert.equal(getUnreadCountForViewer(conv, SUPER_ADMIN_UID, false), 0);
  assert.equal(getLastReadAtForViewer(conv, STORE_OWNER_UID), null);
  assert.equal(getUnreadCountForViewer(conv, STORE_OWNER_UID), 0);

  // Pending incoming buyer message increments store owner unread count on historical thread.
  const pending = recordPendingUnreadMessage([], {
    message: {
      id: MSG_BUYER_1,
      conversationId: CONV_HISTORICAL,
      senderUid: CUSTOMER_UID,
      recipientUid: FORMER_SELLER_UID,
      createdAt: '2026-12-29T10:05:00.000Z',
      deliveryState: 'sent',
    },
    viewerUid: STORE_OWNER_UID,
    conversations: [conv],
    visibleConversationId: null,
    isAuthorizedStoreOwner: true,
  });
  assert.equal(pending.length, 1);
  assert.equal(computeGlobalUnreadCount([conv], STORE_OWNER_UID, pending, true), 3);

  // Store owner's own reply must NOT create a pending unread entry for themselves.
  const ignoredSelf = recordPendingUnreadMessage([], {
    message: {
      id: MSG_OWNER_REPLY,
      conversationId: CONV_HISTORICAL,
      senderUid: STORE_OWNER_UID,
      recipientUid: CUSTOMER_UID,
      createdAt: '2026-12-29T10:06:00.000Z',
      deliveryState: 'sent',
    },
    viewerUid: STORE_OWNER_UID,
    conversations: [conv],
    visibleConversationId: null,
    isAuthorizedStoreOwner: true,
  });
  assert.equal(ignoredSelf.length, 0);

  // Delivery ack selection & read watermark include incoming buyer messages.
  const ackCandidates = selectConversationsNeedingDeliveryAck([conv], STORE_OWNER_UID, new Set(), {
    isAuthorizedStoreOwner: true,
  });
  assert.deepEqual(
    ackCandidates.map((c) => c.id),
    [CONV_HISTORICAL]
  );

  const watermark = getLatestReadWatermark(
    conv,
    [
      {
        createdAt: '2026-12-29T10:05:00.000Z',
        senderUid: CUSTOMER_UID,
        recipientUid: FORMER_SELLER_UID,
        optimistic: false,
      },
    ],
    STORE_OWNER_UID,
    true
  );
  assert.equal(watermark, '2026-12-29T10:05:00.000Z');
});

test('fetchConversations forwards isAuthorizedStoreOwner flag only when true', async () => {
  const calls: Array<{ uid: string; limit: number; options?: { isAuthorizedStoreOwner?: boolean } }> = [];
  const service = createSupabaseMessagingService({
    getCurrentUser: () => ({ uid: STORE_OWNER_UID }),
    getAccessToken: async () => 'token-owner',
    backend: {
      async listConversations(uid, limit, options) {
        calls.push({ uid, limit, options });
        return [makeConversationRow()];
      },
      async listMessagesPage() {
        return [];
      },
      async getOrCreateConversation() {
        return makeConversationRow();
      },
      async insertMessage() {
        throw new Error('not used');
      },
      async findMessageByClientId() {
        return null;
      },
      async ackDelivered() {
        return 0;
      },
      async markConversationRead() {
        return 0;
      },
      async getUnreadCount() {
        return 0;
      },
    },
  });

  const ownerInbox = await service.fetchConversations(50, { isAuthorizedStoreOwner: true });
  assert.equal(ownerInbox.length, 1);
  assert.equal(ownerInbox[0]?.sellerUid, FORMER_SELLER_UID);
  assert.deepEqual(calls[0], {
    uid: STORE_OWNER_UID,
    limit: 50,
    options: { isAuthorizedStoreOwner: true },
  });

  await service.fetchConversations(25);
  assert.deepEqual(calls[1], {
    uid: STORE_OWNER_UID,
    limit: 25,
    options: undefined,
  });
});

test('Realtime subscriber receives historical store events for authorised store owner while keeping customers isolated', async () => {
  const convRow = makeConversationRow();
  const msgRow: DbMarketplaceMessageRow = {
    id: MSG_BUYER_1,
    conversation_id: CONV_HISTORICAL,
    sender_uid: CUSTOMER_UID,
    recipient_uid: FORMER_SELLER_UID,
    body: 'Is the denim jacket still available?',
    client_message_id: 'web_1',
    attachment_key: null,
    attachment_url: null,
    attachment_mime: null,
    attachment_size_bytes: null,
    created_at: '2026-12-29T10:00:00.000Z',
    delivered_at: null,
    read_at: null,
  };

  // Authorised store owner receives RLS-scoped historical conversation/message events.
  const ownerRt = createFakeRealtimeClient();
  const ownerConvs: string[] = [];
  const ownerMsgs: string[] = [];
  createSupabaseMessagingSubscriber(ownerRt.client)({
    uid: STORE_OWNER_UID,
    isAuthorizedStoreOwner: true,
    getIdToken: async () => 'owner-jwt',
    onConversationChange: (_type, row) => ownerConvs.push(row.id),
    onMessageChange: (_type, row) => ownerMsgs.push(row.id),
  });
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(ownerRt.listeners.length, 2);
  assert.equal(ownerRt.listeners[0]?.filter.filter, undefined);
  assert.equal(ownerRt.listeners[1]?.filter.filter, undefined);
  ownerRt.listeners[0]?.callback({ eventType: 'UPDATE', new: convRow as unknown as Record<string, unknown> });
  ownerRt.listeners[1]?.callback({ eventType: 'INSERT', new: msgRow as unknown as Record<string, unknown> });
  assert.deepEqual(ownerConvs, [CONV_HISTORICAL]);
  assert.deepEqual(ownerMsgs, [MSG_BUYER_1]);

  // Regular customer / non-owner remains strictly UID-filtered with 4 listeners.
  const userRt = createFakeRealtimeClient();
  const userConvs: string[] = [];
  const userMsgs: string[] = [];
  createSupabaseMessagingSubscriber(userRt.client)({
    uid: 'firebase-unrelated-customer',
    getIdToken: async () => 'user-jwt',
    onConversationChange: (_type, row) => userConvs.push(row.id),
    onMessageChange: (_type, row) => userMsgs.push(row.id),
  });
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(userRt.listeners.length, 4);
  userRt.listeners[0]?.callback({ eventType: 'UPDATE', new: convRow as unknown as Record<string, unknown> });
  userRt.listeners[2]?.callback({ eventType: 'INSERT', new: msgRow as unknown as Record<string, unknown> });
  assert.deepEqual(userConvs, []);
  assert.deepEqual(userMsgs, []);
});

test('conversationFromMarketplace labels current store owner replies on historical threads as store', () => {
  const conv = makeAppConversation();
  const mapped = conversationFromMarketplace(
    conv,
    [
      {
        id: MSG_BUYER_1,
        conversationId: CONV_HISTORICAL,
        senderUid: CUSTOMER_UID,
        recipientUid: FORMER_SELLER_UID,
        body: 'Still available?',
        clientMessageId: 'c1',
        attachmentKey: null,
        attachmentUrl: null,
        attachmentMime: null,
        attachmentSizeBytes: null,
        createdAt: '2026-12-29T10:00:00.000Z',
        deliveredAt: null,
        readAt: null,
        deliveryState: 'sent',
      },
      {
        id: MSG_OWNER_REPLY,
        conversationId: CONV_HISTORICAL,
        senderUid: STORE_OWNER_UID,
        recipientUid: CUSTOMER_UID,
        body: 'Yes, ready for pickup or rider delivery.',
        clientMessageId: 's1',
        attachmentKey: null,
        attachmentUrl: null,
        attachmentMime: null,
        attachmentSizeBytes: null,
        createdAt: '2026-12-29T10:01:00.000Z',
        deliveredAt: null,
        readAt: null,
        deliveryState: 'sent',
      },
    ],
    { uid: STORE_OWNER_UID, role: 'owner', name: 'THRIFTED Store' }
  );

  assert.equal(mapped.messages[0]?.sender, 'customer');
  assert.equal(mapped.messages[1]?.sender, 'store');
  assert.equal(mapped.unreadCount, 2);
});
