import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deriveAppwriteUserId,
  deriveConversationId,
  detectImageMimeFromMagicBytes,
  isStrictSingleUserPermissionList,
} from '../appwrite/functions/messaging-api/src/domain';
import { createMessagingApiHandler } from '../appwrite/functions/messaging-api/src/handler';
import { createSupabaseListingVerifier } from '../appwrite/functions/messaging-api/src/listingVerifier';
import {
  createMessagingService,
  type AttachmentStorage,
  type ConversationRecord,
  type MessageRecord,
  type MessagingStore,
  type RateLimitRow,
  type StorageFileMetadata,
} from '../appwrite/functions/messaging-api/src/service';

const BUYER_UID = 'fb-buyer-001';
const SELLER_UID = 'fb-seller-002';
const OUTSIDER_UID = 'fb-outsider-003';
const LISTING_A = '11111111-2222-4333-8444-555555555555';
const LISTING_B = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

const BUYER = { appwriteUserId: deriveAppwriteUserId(BUYER_UID), firebaseUid: BUYER_UID };
const SELLER = { appwriteUserId: deriveAppwriteUserId(SELLER_UID), firebaseUid: SELLER_UID };
const OUTSIDER = { appwriteUserId: deriveAppwriteUserId(OUTSIDER_UID), firebaseUid: OUTSIDER_UID };

const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);

interface PendingTx {
  baseConvVersions: Map<string, number>;
  stagedConvOps: (() => void)[];
  stagedMsgOps: (() => void)[];
  touchedConvIds: Set<string>;
}

/**
 * In-memory Appwrite TablesDB simulator with optimistic transaction conflict detection
 * (mirrors Appwrite's documented transaction commit behavior when rows change outside a tx).
 */
class MemoryMessagingStore implements MessagingStore {
  readonly conversations = new Map<string, ConversationRecord>();
  readonly convVersions = new Map<string, number>();
  readonly messages = new Map<string, MessageRecord>();
  readonly rateLimits = new Map<string, RateLimitRow>();
  readonly txs = new Map<string, PendingTx>();
  readonly transactionTtls: number[] = [];
  readonly createMessagePayloads: Record<string, unknown>[] = [];
  private txSeq = 0;
  private commitMsgSeq = 0;
  nextTxCreatedAtOverride: string | null = null;
  nextMessageCreatedAtOverride: string | null = null;
  returnBlankStagedMessageCreatedAt = false;
  txTickMs = 0;
  commitTickMs = 0;

  constructor(
    private readonly nowRef = { value: 1_760_000_000_000 },
    private readonly dbNowRef: { value: number } = nowRef
  ) {}

  private stamp(): string {
    return new Date(this.dbNowRef.value).toISOString();
  }

  async createTransaction(ttlSeconds: number): Promise<{ id: string; createdAt: string }> {
    this.transactionTtls.push(ttlSeconds);
    this.txSeq += 1;
    const id = `tx-${this.txSeq}`;
    const createdAt =
      this.nextTxCreatedAtOverride !== null
        ? this.nextTxCreatedAtOverride
        : new Date(this.dbNowRef.value + (this.txTickMs > 0 ? (this.txSeq - 1) * this.txTickMs : 0)).toISOString();
    this.txs.set(id, {
      baseConvVersions: new Map(this.convVersions),
      stagedConvOps: [],
      stagedMsgOps: [],
      touchedConvIds: new Set(),
    });
    return { id, createdAt };
  }

  async commitTransaction(transactionId: string): Promise<void> {
    const tx = this.txs.get(transactionId);
    if (!tx) throw new Error('Unknown tx');
    this.txs.delete(transactionId);

    for (const convId of tx.touchedConvIds) {
      const before = tx.baseConvVersions.get(convId) ?? 0;
      const now = this.convVersions.get(convId) ?? 0;
      if (now !== before) {
        const err = new Error('Row modified outside transaction conflict') as Error & { code: number };
        err.code = 409;
        throw err;
      }
    }

    for (const op of tx.stagedMsgOps) op();
    for (const op of tx.stagedConvOps) op();
    for (const convId of tx.touchedConvIds) {
      this.convVersions.set(convId, (this.convVersions.get(convId) ?? 0) + 1);
    }
  }

  async rollbackTransaction(transactionId: string): Promise<void> {
    this.txs.delete(transactionId);
  }

  async getConversation(conversationId: string): Promise<ConversationRecord | null> {
    const conv = this.conversations.get(conversationId);
    return conv ? { ...conv } : null;
  }

  async createConversation(
    rowId: string,
    data: Omit<ConversationRecord, '$id' | '$permissions'>,
    permissions: string[]
  ): Promise<ConversationRecord> {
    if (this.conversations.has(rowId)) {
      const err = new Error('Duplicate conversation') as Error & { code: number };
      err.code = 409;
      throw err;
    }
    const nowIso = this.stamp();
    const row: ConversationRecord = {
      $id: rowId,
      $createdAt: nowIso,
      $updatedAt: nowIso,
      $permissions: [...permissions],
      ...data,
    };
    this.conversations.set(rowId, row);
    this.convVersions.set(rowId, 1);
    return { ...row };
  }

  async updateConversation(
    rowId: string,
    data: Partial<Omit<ConversationRecord, '$id' | '$permissions'>>,
    transactionId?: string
  ): Promise<ConversationRecord> {
    const current = this.conversations.get(rowId);
    if (!current) throw new Error('Conversation not found');
    const updatedAt = this.stamp();
    const apply = () => {
      const latest = this.conversations.get(rowId)!;
      this.conversations.set(rowId, { ...latest, ...data, $updatedAt: updatedAt });
    };
    if (transactionId) {
      const tx = this.txs.get(transactionId)!;
      tx.touchedConvIds.add(rowId);
      tx.stagedConvOps.push(apply);
      return { ...current, ...data, $updatedAt: updatedAt };
    }
    apply();
    this.convVersions.set(rowId, (this.convVersions.get(rowId) ?? 0) + 1);
    return { ...this.conversations.get(rowId)! };
  }

  async incrementUnread(
    conversationId: string,
    column: 'buyerUnreadCount' | 'sellerUnreadCount',
    amount: number,
    transactionId?: string
  ): Promise<ConversationRecord> {
    const current = this.conversations.get(conversationId);
    if (!current) throw new Error('Conversation not found');
    const apply = () => {
      const latest = this.conversations.get(conversationId)!;
      this.conversations.set(conversationId, { ...latest, [column]: latest[column] + amount });
    };
    if (transactionId) {
      const tx = this.txs.get(transactionId)!;
      tx.touchedConvIds.add(conversationId);
      tx.stagedConvOps.push(apply);
      return { ...current, [column]: current[column] + amount };
    }
    apply();
    this.convVersions.set(conversationId, (this.convVersions.get(conversationId) ?? 0) + 1);
    return { ...this.conversations.get(conversationId)! };
  }

  async decrementUnread(
    conversationId: string,
    column: 'buyerUnreadCount' | 'sellerUnreadCount',
    amount: number,
    transactionId?: string
  ): Promise<ConversationRecord> {
    const current = this.conversations.get(conversationId);
    if (!current) throw new Error('Conversation not found');
    const apply = () => {
      const latest = this.conversations.get(conversationId)!;
      this.conversations.set(conversationId, {
        ...latest,
        [column]: Math.max(0, latest[column] - amount),
      });
    };
    if (transactionId) {
      const tx = this.txs.get(transactionId)!;
      tx.touchedConvIds.add(conversationId);
      tx.stagedConvOps.push(apply);
      return { ...current, [column]: Math.max(0, current[column] - amount) };
    }
    apply();
    this.convVersions.set(conversationId, (this.convVersions.get(conversationId) ?? 0) + 1);
    return { ...this.conversations.get(conversationId)! };
  }

  async getMessage(messageId: string): Promise<MessageRecord | null> {
    const msg = this.messages.get(messageId);
    return msg ? { ...msg } : null;
  }

  async findMessageByAttachment(attachmentFileId: string): Promise<MessageRecord | null> {
    for (const msg of this.messages.values()) {
      if (msg.attachmentFileId === attachmentFileId) return { ...msg };
    }
    return null;
  }

  async createMessage(
    rowId: string,
    data: Omit<MessageRecord, '$id' | '$permissions' | '$createdAt' | '$updatedAt'>,
    permissions: string[],
    transactionId?: string
  ): Promise<MessageRecord> {
    this.createMessagePayloads.push({ ...(data as Record<string, unknown>) });
    const nowIso = this.stamp();
    const override = this.nextMessageCreatedAtOverride;
    this.nextMessageCreatedAtOverride = null;
    const committedCreatedAt =
      override !== null
        ? override
        : this.commitTickMs > 0
          ? new Date(this.dbNowRef.value + this.commitMsgSeq++ * this.commitTickMs).toISOString()
          : nowIso;
    const row: MessageRecord = {
      $id: rowId,
      $updatedAt: nowIso,
      $permissions: [...permissions],
      ...data,
      $createdAt: committedCreatedAt,
    };
    const apply = () => {
      if (this.messages.has(rowId)) {
        const err = new Error('Duplicate message') as Error & { code: number };
        err.code = 409;
        throw err;
      }
      this.messages.set(rowId, row);
    };
    if (transactionId) {
      this.txs.get(transactionId)!.stagedMsgOps.push(apply);
      return this.returnBlankStagedMessageCreatedAt ? { ...row, $createdAt: '' } : { ...row };
    }
    apply();
    return { ...row };
  }

  async listUnreadMessagesForRecipient({
    conversationId,
    recipientAppwriteId,
    readUpToCreatedAt,
    limit,
  }: {
    conversationId: string;
    recipientAppwriteId: string;
    readUpToCreatedAt: string;
    limit: number;
  }): Promise<MessageRecord[]> {
    const cutoff = Date.parse(readUpToCreatedAt);
    return Array.from(this.messages.values())
      .filter(
        (m) =>
          m.conversationId === conversationId &&
          m.recipientAppwriteId === recipientAppwriteId &&
          m.deliveryState !== 'read' &&
          m.$createdAt !== undefined &&
          Date.parse(m.$createdAt) <= cutoff
      )
      .sort((a, b) => Date.parse(a.$createdAt!) - Date.parse(b.$createdAt!))
      .slice(0, limit)
      .map((m) => ({ ...m }));
  }

  async updateMessage(
    rowId: string,
    data: Partial<Omit<MessageRecord, '$id' | '$permissions'>>,
    transactionId?: string
  ): Promise<MessageRecord> {
    const current = this.messages.get(rowId);
    if (!current) throw new Error('Message not found');
    const updatedAt = this.stamp();
    const apply = () => {
      const latest = this.messages.get(rowId)!;
      this.messages.set(rowId, { ...latest, ...data, $updatedAt: updatedAt });
    };
    if (transactionId) {
      this.txs.get(transactionId)!.stagedMsgOps.push(apply);
      return { ...current, ...data, $updatedAt: updatedAt };
    }
    apply();
    return { ...this.messages.get(rowId)! };
  }

  async getRateLimit(rowId: string): Promise<RateLimitRow | null> {
    return this.rateLimits.get(rowId) ?? null;
  }

  async createRateLimit(rowId: string, data: Omit<RateLimitRow, '$id'>): Promise<RateLimitRow> {
    const row = { $id: rowId, ...data };
    this.rateLimits.set(rowId, row);
    return row;
  }

  async incrementRateLimit(rowId: string): Promise<RateLimitRow> {
    const row = this.rateLimits.get(rowId)!;
    const next = { ...row, requestCount: row.requestCount + 1 };
    this.rateLimits.set(rowId, next);
    return next;
  }

  async resetRateLimit(
    rowId: string,
    data: Pick<RateLimitRow, 'windowStart' | 'requestCount' | 'expiresAt'>
  ): Promise<RateLimitRow> {
    const row = this.rateLimits.get(rowId)!;
    const next = { ...row, ...data };
    this.rateLimits.set(rowId, next);
    return next;
  }
}

class MemoryAttachmentStorage implements AttachmentStorage {
  readonly files = new Map<string, { meta: StorageFileMetadata; bytes: Uint8Array }>();

  seed(fileId: string, meta: Omit<StorageFileMetadata, '$id'>, bytes: Uint8Array) {
    this.files.set(fileId, { meta: { $id: fileId, ...meta }, bytes });
  }

  async getFile(fileId: string): Promise<StorageFileMetadata | null> {
    const entry = this.files.get(fileId);
    return entry ? { ...entry.meta, $permissions: [...entry.meta.$permissions] } : null;
  }

  async downloadFileBytes(fileId: string): Promise<Uint8Array> {
    const entry = this.files.get(fileId);
    if (!entry) throw new Error('File not found');
    return entry.bytes;
  }

  async updateFilePermissions(fileId: string, permissions: string[]): Promise<void> {
    const entry = this.files.get(fileId);
    if (!entry) throw new Error('File not found');
    entry.meta.$permissions = [...permissions];
  }

  async deleteFile(fileId: string): Promise<void> {
    this.files.delete(fileId);
  }
}

function makeServiceHarness(
  nowRef = { value: 1_760_000_000_000 },
  dbNowRef: { value: number } = nowRef
) {
  const store = new MemoryMessagingStore(nowRef, dbNowRef);
  const storage = new MemoryAttachmentStorage();
  const service = createMessagingService({
    store,
    storage,
    verifyListing: async ({ listingId, sellerUid }) => {
      if (sellerUid !== SELLER_UID) {
        const err = new Error('Mismatch') as Error & { status: number; code: string };
        err.status = 400;
        err.code = 'seller_mismatch';
        throw err;
      }
      return { id: listingId, sellerUid, title: 'Vintage Denim Jacket' };
    },
    sendRateLimitMax: 20,
    sendRateLimitWindowSeconds: 60,
    now: () => nowRef.value,
    sleep: async () => {},
  });
  return { store, storage, service, nowRef, dbNowRef };
}

test('messaging-api ignores spoofed x-appwrite-user-id and requires valid x-appwrite-user-jwt', async () => {
  const { service } = makeServiceHarness();
  let jwtVerifiedCalls = 0;

  const handler = createMessagingApiHandler({
    service,
    async verifyAppwriteJwt(jwt) {
      jwtVerifiedCalls += 1;
      if (jwt === 'good-buyer-jwt') {
        return { $id: BUYER.appwriteUserId, prefs: { firebaseUid: BUYER_UID } };
      }
      if (jwt === 'unlinked-jwt') {
        return { $id: BUYER.appwriteUserId, prefs: {} };
      }
      if (jwt === 'mismatched-jwt') {
        return { $id: 'u_00000000000000000000000000000000', prefs: { firebaseUid: BUYER_UID } };
      }
      throw new Error('Invalid JWT');
    },
  });

  const call = async (headers: Record<string, string | undefined>, body: Record<string, unknown>) => {
    let result: { status: number; data: Record<string, unknown> } = { status: 0, data: {} };
    await handler({
      req: { method: 'POST', headers, bodyRaw: JSON.stringify(body) },
      res: {
        json(data, status = 200) {
          result = { status, data: data as Record<string, unknown> };
          return result;
        },
      },
      log: () => {},
      error: () => {},
    });
    return result;
  };

  // Spoofed x-appwrite-user-id without JWT MUST fail 401.
  const spoofed = await call(
    { 'x-appwrite-user-id': BUYER.appwriteUserId },
    { action: 'openOrGetConversation', sellerUid: SELLER_UID, listingId: LISTING_A }
  );
  assert.equal(spoofed.status, 401);
  assert.equal(jwtVerifiedCalls, 0);

  // Unlinked account fails 403.
  const unlinked = await call(
    { 'x-appwrite-user-jwt': 'unlinked-jwt' },
    { action: 'openOrGetConversation', sellerUid: SELLER_UID, listingId: LISTING_A }
  );
  assert.equal(unlinked.status, 403);

  // Mismatched Appwrite ID fails 403.
  const mismatched = await call(
    { 'x-appwrite-user-jwt': 'mismatched-jwt' },
    { action: 'openOrGetConversation', sellerUid: SELLER_UID, listingId: LISTING_A }
  );
  assert.equal(mismatched.status, 403);

  // Valid JWT succeeds.
  const valid = await call(
    { 'x-appwrite-user-jwt': 'good-buyer-jwt' },
    { action: 'openOrGetConversation', sellerUid: SELLER_UID, listingId: LISTING_A }
  );
  assert.equal(valid.status, 201);
});

test('openOrGetConversation creates one idempotent conversation per buyer/seller/listing with participant-only permissions', async () => {
  const { service, store } = makeServiceHarness();

  await assert.rejects(
    () => service.openOrGetConversation(BUYER, { sellerUid: BUYER_UID, listingId: LISTING_A }),
    (err: unknown) => (err as { code?: string }).code === 'self_conversation'
  );

  const first = await service.openOrGetConversation(BUYER, { sellerUid: SELLER_UID, listingId: LISTING_A });
  const second = await service.openOrGetConversation(BUYER, { sellerUid: SELLER_UID, listingId: LISTING_A });
  const otherListing = await service.openOrGetConversation(BUYER, { sellerUid: SELLER_UID, listingId: LISTING_B });

  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.equal(first.conversation.$id, second.conversation.$id);
  assert.equal(first.conversation.$id, deriveConversationId(BUYER_UID, SELLER_UID, LISTING_A));
  assert.notEqual(first.conversation.$id, otherListing.conversation.$id);

  const storedConv = store.conversations.get(first.conversation.$id)!;
  assert.equal('createdAt' in storedConv, false);
  assert.ok(typeof storedConv.$createdAt === 'string');
  assert.deepEqual(storedConv.$permissions, [
    `read("user:${BUYER.appwriteUserId}")`,
    `read("user:${SELLER.appwriteUserId}")`,
  ]);
});

test('sendMessage enforces participant permissions, idempotency, and race-safe concurrent unread counters', async () => {
  const { service, store, nowRef } = makeServiceHarness();
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  // Non-participant blocked.
  await assert.rejects(
    () =>
      service.sendMessage(OUTSIDER, {
        conversationId: conversation.$id,
        body: 'Sneaky message',
        clientTempId: 'temp-outsider-1',
      }),
    (err: unknown) => (err as { status?: number }).status === 403
  );

  // Idempotent duplicate clientTempId does not double-increment unread count.
  const msg1 = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'Is this still available?',
    clientTempId: 'temp-buyer-001',
  });
  const msg1Retry = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'Is this still available?',
    clientTempId: 'temp-buyer-001',
  });
  assert.equal(msg1.deduplicated, false);
  assert.equal(msg1Retry.deduplicated, true);
  assert.equal(msg1.message.$id, msg1Retry.message.$id);
  assert.equal(store.conversations.get(conversation.$id)?.sellerUnreadCount, 1);

  // Every message row must carry participant-only read permissions and no custom createdAt.
  const storedMsg = store.messages.get(msg1.message.$id)!;
  assert.equal('createdAt' in storedMsg, false);
  assert.ok(typeof storedMsg.$createdAt === 'string');
  assert.deepEqual(storedMsg.$permissions, [
    `read("user:${BUYER.appwriteUserId}")`,
    `read("user:${SELLER.appwriteUserId}")`,
  ]);

  // Concurrent sends from buyer & seller trigger transaction conflict retry with zero lost counts.
  nowRef.value += 500;
  const [bA, sA, bB, sB] = await Promise.all([
    service.sendMessage(BUYER, { conversationId: conversation.$id, body: 'Buyer A', clientTempId: 'temp-conc-b1' }),
    service.sendMessage(SELLER, { conversationId: conversation.$id, body: 'Seller A', clientTempId: 'temp-conc-s1' }),
    service.sendMessage(BUYER, { conversationId: conversation.$id, body: 'Buyer B', clientTempId: 'temp-conc-b2' }),
    service.sendMessage(SELLER, { conversationId: conversation.$id, body: 'Seller B', clientTempId: 'temp-conc-s2' }),
  ]);

  assert.equal(bA.deduplicated, false);
  assert.equal(sA.deduplicated, false);
  assert.equal(bB.deduplicated, false);
  assert.equal(sB.deduplicated, false);

  const finalConv = store.conversations.get(conversation.$id)!;
  assert.equal(finalConv.sellerUnreadCount, 3); // initial + Buyer A + Buyer B
  assert.equal(finalConv.buyerUnreadCount, 2); // Seller A + Seller B
});

test('markConversationRead preserves newer concurrent messages and ackDelivered stays monotonic', async () => {
  const { service, store, nowRef } = makeServiceHarness();
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  const t1 = new Date(nowRef.value).toISOString();
  const m1 = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'First',
    clientTempId: 'temp-read-001',
  });
  nowRef.value += 1000;
  await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'Second arrives later',
    clientTempId: 'temp-read-002',
  });

  // Seller marks read only up to t1 — message 2 MUST remain unread!
  const readResult = await service.markConversationRead(SELLER, {
    conversationId: conversation.$id,
    readUpToCreatedAt: t1,
  });
  assert.equal(readResult.markedCount, 1);
  assert.equal(readResult.unreadCount, 1);
  assert.equal(store.messages.get(m1.message.$id)?.deliveryState, 'read');

  // Calling ackDelivered on an already-read message must NOT downgrade it to 'delivered'.
  const ack = await service.ackDelivered(SELLER, {
    conversationId: conversation.$id,
    messageIds: [m1.message.$id],
  });
  assert.equal(ack.updatedCount, 0);
  assert.equal(store.messages.get(m1.message.$id)?.deliveryState, 'read');
});

test('attachment validation verifies magic bytes, strict single-user upload permissions, and locks down permissions on send', async () => {
  assert.equal(detectImageMimeFromMagicBytes(WEBP_BYTES), 'image/webp');
  assert.equal(detectImageMimeFromMagicBytes(PNG_BYTES), 'image/png');
  assert.equal(detectImageMimeFromMagicBytes(JPEG_BYTES), 'image/jpeg');
  assert.equal(detectImageMimeFromMagicBytes(new TextEncoder().encode('<html>not image</html>')), null);

  assert.equal(
    isStrictSingleUserPermissionList(
      [`read("user:${BUYER.appwriteUserId}")`, `delete("user:${BUYER.appwriteUserId}")`],
      BUYER.appwriteUserId
    ),
    true
  );
  assert.equal(
    isStrictSingleUserPermissionList([`read("any")`], BUYER.appwriteUserId),
    false
  );
  assert.equal(
    isStrictSingleUserPermissionList(
      [`read("user:${BUYER.appwriteUserId}")`, `read("user:${OUTSIDER.appwriteUserId}")`],
      BUYER.appwriteUserId
    ),
    false
  );

  const { service, storage } = makeServiceHarness();
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  // File with public/foreign permission is rejected.
  storage.seed(
    'file-bad-perm',
    { $permissions: ['read("any")'], mimeType: 'image/webp', sizeOriginal: WEBP_BYTES.byteLength },
    WEBP_BYTES
  );
  await assert.rejects(
    () =>
      service.sendMessage(BUYER, {
        conversationId: conversation.$id,
        body: '',
        clientTempId: 'temp-att-badperm',
        attachmentFileId: 'file-bad-perm',
      }),
    (err: unknown) => (err as { code?: string }).code === 'attachment_permission_denied'
  );

  // Spoofed MIME / corrupt content is rejected.
  storage.seed(
    'file-spoofed',
    {
      $permissions: [`read("user:${BUYER.appwriteUserId}")`],
      mimeType: 'image/webp',
      sizeOriginal: 32,
    },
    new TextEncoder().encode('<script>alert(1)</script>1234567')
  );
  await assert.rejects(
    () =>
      service.sendMessage(BUYER, {
        conversationId: conversation.$id,
        body: '',
        clientTempId: 'temp-att-spoof',
        attachmentFileId: 'file-spoofed',
      }),
    (err: unknown) => (err as { code?: string }).code === 'invalid_image_content'
  );

  // Valid WebP attachment succeeds and permissions are locked to participant-only read.
  storage.seed(
    'file-good-webp',
    {
      $permissions: [`read("user:${BUYER.appwriteUserId}")`, `delete("user:${BUYER.appwriteUserId}")`],
      mimeType: 'image/webp',
      sizeOriginal: WEBP_BYTES.byteLength,
    },
    WEBP_BYTES
  );
  const sent = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: '',
    clientTempId: 'temp-att-good',
    attachmentFileId: 'file-good-webp',
  });
  assert.equal(sent.message.body, null);
  assert.equal(sent.message.attachmentMime, 'image/webp');
  assert.deepEqual(storage.files.get('file-good-webp')?.meta.$permissions, [
    `read("user:${BUYER.appwriteUserId}")`,
    `read("user:${SELLER.appwriteUserId}")`,
  ]);

  // Re-using the same attachment ID in another message is blocked.
  await assert.rejects(
    () =>
      service.sendMessage(BUYER, {
        conversationId: conversation.$id,
        body: 'Reuse',
        clientTempId: 'temp-att-reuse',
        attachmentFileId: 'file-good-webp',
      }),
    (err: unknown) => (err as { code?: string }).code === 'attachment_already_used'
  );

  // Bound attachment cannot be deleted via orphan cleanup.
  await assert.rejects(
    () => service.deleteOrphanAttachment(BUYER, { fileId: 'file-good-webp' }),
    (err: unknown) => (err as { status?: number }).status === 403
  );
});

test('Supabase listing verifier uses publishable key only and checks ownership + status', async () => {
  assert.throws(() =>
    createSupabaseListingVerifier({
      supabaseUrl: 'https://example.supabase.co',
      supabasePublishableKey: 'sb_secret_should_fail',
    })
  );

  const calls: { url: string; headers: HeadersInit | undefined }[] = [];
  const verifier = createSupabaseListingVerifier({
    supabaseUrl: 'https://example.supabase.co',
    supabasePublishableKey: 'sb_publishable_test_key',
    fetchImpl: async (input, init) => {
      calls.push({ url: String(input), headers: init?.headers });
      return new Response(
        JSON.stringify([{ id: LISTING_A, seller_id: SELLER_UID, title: 'Retro Tee', status: 'published' }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });

  const ok = await verifier({ listingId: LISTING_A, sellerUid: SELLER_UID });
  assert.equal(ok.title, 'Retro Tee');
  assert.ok(calls[0].url.includes(`id=eq.${LISTING_A}`));

  await assert.rejects(
    () => verifier({ listingId: LISTING_A, sellerUid: OUTSIDER_UID }),
    (err: unknown) => (err as { code?: string }).code === 'seller_mismatch'
  );
});

test('rate_limits uses 64-char keyHash, 35-char row $id, requestCount, and enforces 429 limit', async () => {
  const { service, store, nowRef } = makeServiceHarness();
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  for (let i = 1; i <= 20; i += 1) {
    await service.sendMessage(BUYER, {
      conversationId: conversation.$id,
      body: `msg ${i}`,
      clientTempId: `temp-rl-${i}`,
    });
  }

  assert.equal(store.rateLimits.size, 1);
  const rlRow = Array.from(store.rateLimits.values())[0];
  assert.match(rlRow.keyHash, /^[0-9a-f]{64}$/);
  assert.match(rlRow.$id, /^rl_[0-9a-f]{32}$/);
  assert.equal(rlRow.$id.length, 35);
  assert.equal(rlRow.requestCount, 20);
  assert.equal('count' in rlRow, false);
  assert.equal('scope' in rlRow, false);
  assert.equal('bucketKey' in rlRow, false);

  await assert.rejects(
    () =>
      service.sendMessage(BUYER, {
        conversationId: conversation.$id,
        body: 'msg 21',
        clientTempId: 'temp-rl-21',
      }),
    (err: unknown) => (err as { status?: number }).status === 429
  );

  // After window expires, counter resets cleanly.
  nowRef.value += 61 * 1000;
  const afterReset = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'msg after reset',
    clientTempId: 'temp-rl-after',
  });
  assert.equal(afterReset.deduplicated, false);
  assert.equal(store.rateLimits.get(rlRow.$id)?.requestCount, 1);
});

test('message.$createdAt, conversation.lastMessageAt, and markConversationRead share one DB transaction clock despite Function clock skew', async () => {
  // Function container clock is 5 MINUTES BEHIND Appwrite DB clock.
  const fnNowRef = { value: 1_760_000_000_000 };
  const dbNowRef = { value: 1_760_000_300_000 };
  const { service, store } = makeServiceHarness(fnNowRef, dbNowRef);
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  const m1 = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'First message under skew',
    clientTempId: 'temp-skew-001',
  });
  const expectedT1 = new Date(dbNowRef.value).toISOString();
  assert.equal(m1.message.$createdAt, expectedT1);
  assert.equal(m1.conversation.lastMessageAt, expectedT1);
  assert.equal(store.messages.get(m1.message.$id)?.$createdAt, m1.conversation.lastMessageAt);

  // Now flip Function clock 5 MINUTES AHEAD of DB clock and send a second message 1s later on DB clock.
  fnNowRef.value = dbNowRef.value + 300_000;
  dbNowRef.value += 1_000;
  const m2 = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'Second message 1s later on DB clock',
    clientTempId: 'temp-skew-002',
  });
  const expectedT2 = new Date(dbNowRef.value).toISOString();
  assert.equal(m2.message.$createdAt, expectedT2);
  assert.equal(m2.conversation.lastMessageAt, expectedT2);

  // Marking read up to m1's exact lastMessageAt MUST mark m1 read and leave m2 unread.
  dbNowRef.value += 2_000;
  const read1 = await service.markConversationRead(SELLER, {
    conversationId: conversation.$id,
    readUpToCreatedAt: m1.conversation.lastMessageAt!,
  });
  assert.equal(read1.markedCount, 1);
  assert.equal(read1.unreadCount, 1);
  assert.equal(store.messages.get(m1.message.$id)?.deliveryState, 'read');
  assert.equal(store.messages.get(m1.message.$id)?.readAt, new Date(dbNowRef.value).toISOString());
  assert.equal(store.messages.get(m2.message.$id)?.deliveryState, 'sent');

  // Marking read up to m2's lastMessageAt clears the remaining unread message cleanly.
  const read2 = await service.markConversationRead(SELLER, {
    conversationId: conversation.$id,
    readUpToCreatedAt: m2.conversation.lastMessageAt!,
  });
  assert.equal(read2.markedCount, 1);
  assert.equal(read2.unreadCount, 0);
  assert.equal(store.messages.get(m2.message.$id)?.deliveryState, 'read');
});

test('concurrent sends under conflict retry keep lastMessageAt monotonic and matched to winning DB timestamp', async () => {
  const { service, store } = makeServiceHarness();
  // Each committed message and transaction gets a strictly advancing DB clock tick (+10ms).
  store.txTickMs = 10;
  store.commitTickMs = 10;
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  const results = await Promise.all([
    service.sendMessage(BUYER, { conversationId: conversation.$id, body: 'b1', clientTempId: 'temp-ts-b1' }),
    service.sendMessage(SELLER, { conversationId: conversation.$id, body: 's1', clientTempId: 'temp-ts-s1' }),
    service.sendMessage(BUYER, { conversationId: conversation.$id, body: 'b2', clientTempId: 'temp-ts-b2' }),
    service.sendMessage(SELLER, { conversationId: conversation.$id, body: 's2', clientTempId: 'temp-ts-s2' }),
  ]);

  const maxMessageTs = Math.max(...results.map((r) => Date.parse(r.message.$createdAt!)));
  const finalConv = store.conversations.get(conversation.$id)!;
  assert.equal(Date.parse(finalConv.lastMessageAt!), maxMessageTs);
  assert.equal(finalConv.sellerUnreadCount, 2);
  assert.equal(finalConv.buyerUnreadCount, 2);

  // Reading up to finalConv.lastMessageAt marks ALL of the recipient's messages as read (no stuck unread).
  const buyerRead = await service.markConversationRead(BUYER, {
    conversationId: conversation.$id,
    readUpToCreatedAt: finalConv.lastMessageAt!,
  });
  const sellerRead = await service.markConversationRead(SELLER, {
    conversationId: conversation.$id,
    readUpToCreatedAt: finalConv.lastMessageAt!,
  });
  assert.equal(buyerRead.markedCount, 2);
  assert.equal(buyerRead.unreadCount, 0);
  assert.equal(sellerRead.markedCount, 2);
  assert.equal(sellerRead.unreadCount, 0);
});

test('sendMessage and markConversationRead fail closed when DB omits a valid server timestamp', async () => {
  const { service, store } = makeServiceHarness();
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  store.nextMessageCreatedAtOverride = '';
  await assert.rejects(
    () =>
      service.sendMessage(BUYER, {
        conversationId: conversation.$id,
        body: 'Should fail closed when persisted message lacks $createdAt',
        clientTempId: 'temp-bad-ts',
      }),
    (err: unknown) =>
      (err as { status?: number; code?: string }).status === 500 &&
      (err as { code?: string }).code === 'invalid_server_timestamp'
  );

  store.nextTxCreatedAtOverride = '';
  await assert.rejects(
    () =>
      service.markConversationRead(SELLER, {
        conversationId: conversation.$id,
        readUpToCreatedAt: new Date(1_760_000_000_000).toISOString(),
      }),
    (err: unknown) =>
      (err as { status?: number; code?: string }).status === 500 &&
      (err as { code?: string }).code === 'invalid_server_timestamp'
  );
  assert.equal(store.conversations.get(conversation.$id)?.lastMessageAt, null);
});

test('sendMessage logs exact failing operation, sanitized category, and scrubbed/truncated message without leaking secrets', async () => {
  const fakeJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ0ZXN0In0.sigValue12345';
  const sensitiveEmail = 'buyer-secret@example.com';
  const sensitiveApiKey = 'standard_super_secret_appwrite_key_999';
  const sensitivePassword = 'pw-value-secret';

  const makeErr = (code: number, type: string, detail: string) => {
    const err = new Error(
      `${detail} email=${sensitiveEmail} jwt=${fakeJwt} key=${sensitiveApiKey} password=${sensitivePassword} uid=${BUYER_UID} aw=${BUYER.appwriteUserId} listing=${LISTING_A} ${'x'.repeat(300)}`
    ) as Error & { code: number; type: string };
    err.name = 'AppwriteException';
    err.code = code;
    err.type = type;
    return err;
  };

  const scenarios: {
    expectedOp: string;
    expectedCategory: string;
    expectedStatus: number;
    expectedType: string;
    configure: (store: MemoryMessagingStore) => void;
  }[] = [
    {
      expectedOp: 'messages.get_existing',
      expectedCategory: 'not_found',
      expectedStatus: 404,
      expectedType: 'table_not_found',
      configure: (store) => {
        store.getMessage = async () => {
          throw makeErr(404, 'table_not_found', 'Table messages not found');
        };
      },
    },
    {
      expectedOp: 'rate_limit_send.create_row',
      expectedCategory: 'invalid_request_or_schema',
      expectedStatus: 400,
      expectedType: 'row_invalid_structure',
      configure: (store) => {
        store.createRateLimit = async () => {
          throw makeErr(400, 'row_invalid_structure', 'Invalid column requestCount');
        };
      },
    },
    {
      expectedOp: 'tx.create',
      expectedCategory: 'unauthorized_or_scope',
      expectedStatus: 401,
      expectedType: 'general_unauthorized_scope',
      configure: (store) => {
        store.createTransaction = async () => {
          throw makeErr(401, 'general_unauthorized_scope', 'Missing scope for transaction');
        };
      },
    },
    {
      expectedOp: 'tx.create_message',
      expectedCategory: 'invalid_request_or_schema',
      expectedStatus: 400,
      expectedType: 'row_invalid_structure',
      configure: (store) => {
        store.createMessage = async () => {
          throw makeErr(400, 'row_invalid_structure', 'Unknown attribute $createdAt');
        };
      },
    },
    {
      expectedOp: 'tx.increment_unread',
      expectedCategory: 'invalid_request_or_schema',
      expectedStatus: 400,
      expectedType: 'general_argument_invalid',
      configure: (store) => {
        store.incrementUnread = async () => {
          throw makeErr(400, 'general_argument_invalid', 'Invalid column sellerUnreadCount');
        };
      },
    },
    {
      expectedOp: 'tx.update_conversation',
      expectedCategory: 'upstream_unavailable',
      expectedStatus: 500,
      expectedType: 'general_unknown',
      configure: (store) => {
        store.updateConversation = async () => {
          throw makeErr(500, 'general_unknown', 'Conversation update failed');
        };
      },
    },
    {
      expectedOp: 'tx.commit',
      expectedCategory: 'invalid_request_or_schema',
      expectedStatus: 400,
      expectedType: 'transaction_failed',
      configure: (store) => {
        store.commitTransaction = async () => {
          throw makeErr(400, 'transaction_failed', 'Commit rejected');
        };
      },
    },
  ];

  for (const s of scenarios) {
    const { service, store } = makeServiceHarness();
    const { conversation } = await service.openOrGetConversation(BUYER, {
      sellerUid: SELLER_UID,
      listingId: LISTING_A,
    });
    s.configure(store);

    const errorLogs: string[] = [];
    const handler = createMessagingApiHandler({
      service,
      verifyAppwriteJwt: async () => ({
        $id: BUYER.appwriteUserId,
        prefs: { firebaseUid: BUYER_UID },
      }),
    });

    let result: { status: number; data: Record<string, unknown> } = { status: 0, data: {} };
    await handler({
      req: {
        method: 'POST',
        headers: { 'x-appwrite-user-jwt': fakeJwt },
        bodyRaw: JSON.stringify({
          action: 'sendMessage',
          conversationId: conversation.$id,
          body: 'hello',
          clientTempId: 'temp-diag-001',
        }),
      },
      res: {
        json(data, status = 200) {
          result = { status, data: data as Record<string, unknown> };
          return result;
        },
      },
      log: () => {},
      error: (m) => errorLogs.push(m),
    });

    assert.equal(result.status, 500);
    assert.deepEqual(result.data, { error: 'Messaging operation failed.' });
    assert.equal(errorLogs.length, 1);

    const parsed = JSON.parse(errorLogs[0]) as Record<string, unknown>;
    assert.equal(parsed.event, 'messaging_api_internal_error');
    assert.equal(parsed.operation, s.expectedOp);
    assert.equal(parsed.category, s.expectedCategory);
    assert.equal(parsed.upstreamStatus, s.expectedStatus);
    assert.equal(parsed.upstreamType, s.expectedType);
    assert.equal(parsed.errorName, 'AppwriteException');
    assert.equal(typeof parsed.message, 'string');
    assert.ok((parsed.message as string).length <= 240);
    assert.ok((parsed.message as string).endsWith('...'));

    for (const forbidden of [
      fakeJwt,
      sensitiveEmail,
      sensitiveApiKey,
      sensitivePassword,
      BUYER_UID,
      BUYER.appwriteUserId,
      LISTING_A,
    ]) {
      assert.equal(errorLogs[0].includes(forbidden), false, `Log leaked ${forbidden}`);
    }
  }
});

test('sendMessage and markConversationRead pass a valid Appwrite transaction TTL between 60 and 3600 seconds', async () => {
  const { service, store } = makeServiceHarness();
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  const sent = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'TTL regression check',
    clientTempId: 'temp-ttl-001',
  });
  await service.markConversationRead(SELLER, {
    conversationId: conversation.$id,
    readUpToCreatedAt: sent.message.$createdAt!,
  });

  assert.equal(store.transactionTtls.length, 3);
  for (const ttl of store.transactionTtls) {
    assert.ok(Number.isInteger(ttl), `Expected integer TTL, got ${ttl}`);
    assert.ok(ttl >= 60 && ttl <= 3600, `Expected TTL within 60-3600s, got ${ttl}`);
    assert.equal(ttl, 300);
  }
});

test('seller markConversationRead marks buyer message read with +00:00 watermark and ackDelivered does not downgrade', async () => {
  const fnNowRef = { value: 1_760_000_000_000 };
  const dbNowRef = { value: 1_760_000_000_000 };
  const { service, store } = makeServiceHarness(fnNowRef, dbNowRef);
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  const sent = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'Hello seller, is this available?',
    clientTempId: 'temp-seller-read-001',
  });
  assert.equal(store.conversations.get(conversation.$id)?.sellerUnreadCount, 1);

  // Format watermark with explicit +00:00 offset (matching Appwrite Datetime output).
  const offsetWatermark = sent.conversation.lastMessageAt!.replace(/Z$/, '+00:00');
  dbNowRef.value += 5_000;
  const readResult = await service.markConversationRead(SELLER, {
    conversationId: conversation.$id,
    readUpToCreatedAt: offsetWatermark,
  });

  assert.equal(readResult.markedCount, 1);
  assert.equal(readResult.hasMore, false);
  assert.equal(readResult.unreadCount, 0);

  const storedMsg = store.messages.get(sent.message.$id)!;
  assert.equal(storedMsg.deliveryState, 'read');
  assert.equal(storedMsg.readAt, new Date(dbNowRef.value).toISOString());
  assert.equal(storedMsg.deliveredAt, new Date(dbNowRef.value).toISOString());
  assert.equal(store.conversations.get(conversation.$id)?.sellerUnreadCount, 0);

  // Subsequent ackDelivered must not downgrade 'read' back to 'delivered'.
  const ack = await service.ackDelivered(SELLER, {
    conversationId: conversation.$id,
    messageIds: [sent.message.$id],
  });
  assert.equal(ack.updatedCount, 0);
  assert.equal(store.messages.get(sent.message.$id)?.deliveryState, 'read');
});

test('non-recipient caller reproduces markedCount=0, unreadCount=0, sent/null, and ackDelivered=0', async () => {
  const { service, store } = makeServiceHarness();
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  // Buyer sends message; recipient is seller, sellerUnreadCount=1, buyerUnreadCount=0.
  const sent = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'Unread for seller',
    clientTempId: 'temp-role-check-001',
  });
  assert.equal(sent.message.recipientAppwriteId, SELLER.appwriteUserId);
  assert.equal(store.conversations.get(conversation.$id)?.sellerUnreadCount, 1);
  assert.equal(store.conversations.get(conversation.$id)?.buyerUnreadCount, 0);

  // If the sender (not the recipient) calls markConversationRead and ackDelivered:
  const readResult = await service.markConversationRead(BUYER, {
    conversationId: conversation.$id,
    readUpToCreatedAt: sent.conversation.lastMessageAt!,
  });
  const ackResult = await service.ackDelivered(BUYER, {
    conversationId: conversation.$id,
    messageIds: [sent.message.$id],
  });

  assert.equal(readResult.markedCount, 0);
  assert.equal(readResult.hasMore, false);
  assert.equal(readResult.unreadCount, 0);
  assert.equal(ackResult.updatedCount, 0);
  assert.equal(store.messages.get(sent.message.$id)?.deliveryState, 'sent');
  assert.equal(store.messages.get(sent.message.$id)?.readAt, null);
  // Seller's unread count remains untouched until the actual recipient reads it.
  assert.equal(store.conversations.get(conversation.$id)?.sellerUnreadCount, 1);
});

test('397ms commit drift: sendMessage syncs conversation.lastMessageAt to persisted message.$createdAt and seller markConversationRead succeeds', async () => {
  const fnNowRef = { value: Date.parse('2026-12-21T03:37:15.000+00:00') };
  const dbNowRef = { value: Date.parse('2026-12-21T03:37:15.309+00:00') };
  const { service, store } = makeServiceHarness(fnNowRef, dbNowRef);
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  // Reproduce exact live Appwrite Cloud values:
  // - tx.$createdAt = 2026-12-21T03:37:15.309+00:00
  // - staged createRow returns blank $createdAt (node-appwrite applyDefaults)
  // - persisted messages.$createdAt after commit = 2026-12-21T03:37:15.706+00:00 (+397ms)
  const txCreatedAt = '2026-12-21T03:37:15.309+00:00';
  const persistedMessageCreatedAt = '2026-12-21T03:37:15.706+00:00';
  store.nextTxCreatedAtOverride = txCreatedAt;
  store.nextMessageCreatedAtOverride = persistedMessageCreatedAt;
  store.returnBlankStagedMessageCreatedAt = true;

  const sent = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'Live 397ms drift regression',
    clientTempId: 'temp-drift-397ms',
  });

  // Must never attempt to override $createdAt on createMessage inside a transaction.
  assert.equal('$createdAt' in store.createMessagePayloads[0], false);
  // Both returned message and conversation.lastMessageAt must match the persisted .706 timestamp.
  assert.equal(Date.parse(sent.message.$createdAt!), Date.parse(persistedMessageCreatedAt));
  assert.equal(Date.parse(sent.conversation.lastMessageAt!), Date.parse(persistedMessageCreatedAt));
  assert.equal(Date.parse(sent.message.$createdAt!), Date.parse(sent.conversation.lastMessageAt!));
  assert.notEqual(Date.parse(sent.conversation.lastMessageAt!), Date.parse(txCreatedAt));
  assert.equal(sent.conversation.sellerUnreadCount, 1);

  // Seller marks read up to conversation.lastMessageAt -> includes the persisted .706 message.
  store.nextTxCreatedAtOverride = '2026-12-21T03:37:16.200+00:00';
  const readResult = await service.markConversationRead(SELLER, {
    conversationId: conversation.$id,
    readUpToCreatedAt: sent.conversation.lastMessageAt!,
  });
  assert.equal(readResult.markedCount, 1);
  assert.equal(readResult.hasMore, false);
  assert.equal(readResult.unreadCount, 0);

  const storedMsg = store.messages.get(sent.message.$id)!;
  assert.equal(storedMsg.deliveryState, 'read');
  assert.equal(storedMsg.readAt, '2026-12-21T03:37:16.200Z');
  assert.equal(store.conversations.get(conversation.$id)?.sellerUnreadCount, 0);

  // Subsequent ackDelivered must NOT downgrade 'read' back to 'delivered'.
  const ackResult = await service.ackDelivered(SELLER, {
    conversationId: conversation.$id,
    messageIds: [sent.message.$id],
  });
  assert.equal(ackResult.updatedCount, 0);
  assert.equal(store.messages.get(sent.message.$id)?.deliveryState, 'read');
});

test('idempotent sendMessage retry self-heals stale conversation.lastMessageAt without double-counting unread', async () => {
  const { service, store } = makeServiceHarness();
  const { conversation } = await service.openOrGetConversation(BUYER, {
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });

  // First send fails right before the post-commit conversation preview update finishes.
  const origUpdateConversation = store.updateConversation.bind(store);
  let failOnce = true;
  store.updateConversation = async (...args) => {
    if (failOnce) {
      failOnce = false;
      throw new Error('Transient preview update failure');
    }
    return origUpdateConversation(...args);
  };

  store.nextMessageCreatedAtOverride = '2026-12-21T03:37:15.706+00:00';
  await assert.rejects(() =>
    service.sendMessage(BUYER, {
      conversationId: conversation.$id,
      body: 'Retry heals preview',
      clientTempId: 'temp-self-heal-001',
    })
  );

  // Message is committed with unread=1, while conversation.lastMessageAt is still null.
  assert.equal(store.conversations.get(conversation.$id)?.sellerUnreadCount, 1);
  assert.equal(store.conversations.get(conversation.$id)?.lastMessageAt, null);

  // Retrying with the same clientTempId deduplicates, heals lastMessageAt, and keeps unread=1.
  const retried = await service.sendMessage(BUYER, {
    conversationId: conversation.$id,
    body: 'Retry heals preview',
    clientTempId: 'temp-self-heal-001',
  });
  assert.equal(retried.deduplicated, true);
  assert.equal(
    Date.parse(retried.conversation.lastMessageAt!),
    Date.parse('2026-12-21T03:37:15.706+00:00')
  );
  assert.equal(retried.conversation.sellerUnreadCount, 1);
});

test('E2E reproduction: sellerUnread 2->3 with buyer calling markConversationRead returns markedCount=0, unreadCount=0, ackDelivered=0, while real seller clears all 3', async () => {
  const dbNowRef = { value: Date.parse('2026-12-21T03:37:15.000+00:00') };
  const { service, store } = makeServiceHarness(dbNowRef, dbNowRef);
  const infoLogs: string[] = [];

  const handler = createMessagingApiHandler({
    service,
    async verifyAppwriteJwt(jwt) {
      if (jwt === 'buyer-jwt-secret') {
        return { $id: BUYER.appwriteUserId, prefs: { firebaseUid: BUYER_UID } };
      }
      if (jwt === 'seller-jwt-secret') {
        return { $id: SELLER.appwriteUserId, prefs: { firebaseUid: SELLER_UID } };
      }
      throw new Error('bad jwt');
    },
  });

  const invoke = async (jwt: string, body: Record<string, unknown>) => {
    let result: { status: number; data: Record<string, unknown> } = { status: 0, data: {} };
    await handler({
      req: { method: 'POST', headers: { 'x-appwrite-user-jwt': jwt }, bodyRaw: JSON.stringify(body) },
      res: {
        json(data, status = 200) {
          result = { status, data: data as Record<string, unknown> };
          return result;
        },
      },
      log: (m) => infoLogs.push(m),
      error: () => {},
    });
    return result;
  };

  // Seed conversation + 2 prior buyer messages (sellerUnreadBefore = 2, buyerUnread = 0).
  const openRes = await invoke('buyer-jwt-secret', {
    action: 'openOrGetConversation',
    sellerUid: SELLER_UID,
    listingId: LISTING_A,
  });
  const convId = (openRes.data.conversation as ConversationRecord).$id;
  await invoke('buyer-jwt-secret', { action: 'sendMessage', conversationId: convId, body: 'm1', clientTempId: 'temp-e2e-m1' });
  dbNowRef.value += 100;
  await invoke('buyer-jwt-secret', { action: 'sendMessage', conversationId: convId, body: 'm2', clientTempId: 'temp-e2e-m2' });
  assert.equal(store.conversations.get(convId)?.sellerUnreadCount, 2);

  // 3rd buyer message: timestampsMatch=true, sellerUnread 2 -> 3, duplicate send deduplicates.
  dbNowRef.value += 100;
  const sendRes = await invoke('buyer-jwt-secret', {
    action: 'sendMessage',
    conversationId: convId,
    body: 'm3',
    clientTempId: 'temp-e2e-m3',
  });
  const sentMsg = sendRes.data.message as MessageRecord;
  const sentConv = sendRes.data.conversation as ConversationRecord;
  assert.equal(sendRes.status, 201);
  assert.equal(Date.parse(sentMsg.$createdAt!), Date.parse(sentConv.lastMessageAt!));
  assert.equal(sentConv.sellerUnreadCount, 3);
  assert.equal(sentConv.buyerUnreadCount, 0);

  const dupRes = await invoke('buyer-jwt-secret', {
    action: 'sendMessage',
    conversationId: convId,
    body: 'm3',
    clientTempId: 'temp-e2e-m3',
  });
  assert.equal(dupRes.status, 200);
  assert.equal(dupRes.data.deduplicated, true);
  assert.equal(store.conversations.get(convId)?.sellerUnreadCount, 3);

  // Calling markConversationRead & ackDelivered with the buyer JWT reproduces the EXACT live output:
  infoLogs.length = 0;
  const wrongCallerRead = await invoke('buyer-jwt-secret', {
    action: 'markConversationRead',
    conversationId: convId,
    readUpToCreatedAt: sentConv.lastMessageAt,
  });
  const wrongCallerAck = await invoke('buyer-jwt-secret', {
    action: 'ackDelivered',
    conversationId: convId,
    messageIds: [sentMsg.$id],
  });

  assert.equal(wrongCallerRead.status, 200);
  assert.deepEqual(wrongCallerRead.data, { markedCount: 0, hasMore: false, unreadCount: 0 });
  assert.equal(wrongCallerAck.status, 200);
  assert.deepEqual(wrongCallerAck.data, { updatedCount: 0 });
  assert.equal(store.messages.get(sentMsg.$id)?.deliveryState, 'sent');
  assert.equal(store.messages.get(sentMsg.$id)?.readAt, null);
  assert.equal(store.conversations.get(convId)?.sellerUnreadCount, 3);

  // Verify safe structured diagnostic logs pinpoint role='buyer' & skippedNotRecipient=1 with zero PII/IDs.
  assert.equal(infoLogs.length, 2);
  const readDiag = JSON.parse(infoLogs[0]) as Record<string, unknown>;
  assert.equal(readDiag.event, 'messaging_api_read_receipt');
  assert.equal(readDiag.role, 'buyer');
  assert.equal(readDiag.unreadColumn, 'buyerUnreadCount');
  assert.equal(readDiag.unreadBefore, 0);
  assert.equal(readDiag.matchedCount, 0);
  assert.equal(readDiag.markedCount, 0);
  assert.equal(readDiag.hasMore, false);
  assert.equal(readDiag.unreadAfter, 0);
  assert.equal(readDiag.watermarkMatchesLastMessageAt, true);
  assert.equal(readDiag.watermarkBeforeLastMessageAt, false);

  const ackDiag = JSON.parse(infoLogs[1]) as Record<string, unknown>;
  assert.equal(ackDiag.event, 'messaging_api_ack_delivered');
  assert.equal(ackDiag.role, 'buyer');
  assert.equal(ackDiag.updatedCount, 0);
  assert.equal(ackDiag.skippedNotRecipient, 1);

  for (const rawLog of infoLogs) {
    for (const forbidden of [
      BUYER_UID,
      SELLER_UID,
      BUYER.appwriteUserId,
      SELLER.appwriteUserId,
      convId,
      sentMsg.$id,
      'buyer-jwt-secret',
      'seller-jwt-secret',
    ]) {
      assert.equal(rawLog.includes(forbidden), false, `Diagnostic log leaked ${forbidden}`);
    }
  }

  // Calling with the real seller JWT marks all 3 unread buyer messages read and zeroes sellerUnreadCount.
  infoLogs.length = 0;
  dbNowRef.value += 500;
  const sellerRead = await invoke('seller-jwt-secret', {
    action: 'markConversationRead',
    conversationId: convId,
    readUpToCreatedAt: sentConv.lastMessageAt,
  });
  assert.equal(sellerRead.status, 200);
  assert.deepEqual(sellerRead.data, { markedCount: 3, hasMore: false, unreadCount: 0 });
  assert.equal(store.messages.get(sentMsg.$id)?.deliveryState, 'read');
  assert.ok(store.messages.get(sentMsg.$id)?.readAt);
  assert.equal(store.conversations.get(convId)?.sellerUnreadCount, 0);

  const sellerReadDiag = JSON.parse(infoLogs[0]) as Record<string, unknown>;
  assert.equal(sellerReadDiag.role, 'seller');
  assert.equal(sellerReadDiag.unreadColumn, 'sellerUnreadCount');
  assert.equal(sellerReadDiag.unreadBefore, 3);
  assert.equal(sellerReadDiag.matchedCount, 3);
  assert.equal(sellerReadDiag.markedCount, 3);
  assert.equal(sellerReadDiag.unreadAfter, 0);
  assert.notEqual(sellerReadDiag.callerRef, readDiag.callerRef);

  // Subsequent ackDelivered by seller does NOT downgrade 'read'.
  const sellerAck = await invoke('seller-jwt-secret', {
    action: 'ackDelivered',
    conversationId: convId,
    messageIds: [sentMsg.$id],
  });
  assert.deepEqual(sellerAck.data, { updatedCount: 0 });
  assert.equal(store.messages.get(sentMsg.$id)?.deliveryState, 'read');
  const sellerAckDiag = JSON.parse(infoLogs[1]) as Record<string, unknown>;
  assert.equal(sellerAckDiag.role, 'seller');
  assert.equal(sellerAckDiag.skippedNotSent, 1);
});




