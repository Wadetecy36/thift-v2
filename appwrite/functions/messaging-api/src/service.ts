import {
  ALLOWED_ATTACHMENT_MIMES,
  MAX_ATTACHMENT_BYTES,
  MAX_DELIVERY_ACK_BATCH_SIZE,
  MAX_READ_BATCH_SIZE,
  MessagingError,
  buildParticipantReadPermissions,
  deriveAppwriteUserId,
  deriveConversationId,
  deriveConversationKey,
  deriveMessageId,
  detectImageMimeFromMagicBytes,
  hashRateLimitKey,
  isConflictError,
  isNotFoundError,
  isStrictSingleUserPermissionList,
  rateLimitRowIdFromKeyHash,
  truncatePreview,
  validateAppwriteId,
  validateClientTempId,
  validateFirebaseUid,
  validateIsoTimestamp,
  validateMessageBody,
  validateUuid,
} from './domain.js';
import type { VerifiedListing } from './listingVerifier.js';

export type MessageDeliveryState = 'sent' | 'delivered' | 'read';

export interface AuthenticatedCaller {
  appwriteUserId: string;
  firebaseUid: string;
}

export interface ConversationRecord {
  $id: string;
  $createdAt?: string;
  $updatedAt?: string;
  $permissions?: string[];
  conversationKey: string;
  buyerUid: string;
  sellerUid: string;
  buyerAppwriteId: string;
  sellerAppwriteId: string;
  listingId: string;
  listingTitleSnapshot: string | null;
  lastMessageText: string | null;
  lastMessageSenderUid: string | null;
  lastMessageAt: string | null;
  buyerUnreadCount: number;
  sellerUnreadCount: number;
  buyerLastReadAt: string | null;
  sellerLastReadAt: string | null;
  status: 'open' | 'archived' | 'blocked';
}

export interface MessageRecord {
  $id: string;
  $createdAt?: string;
  $updatedAt?: string;
  $permissions?: string[];
  conversationId: string;
  senderUid: string;
  senderAppwriteId: string;
  recipientUid: string;
  recipientAppwriteId: string;
  body: string | null;
  attachmentFileId: string | null;
  attachmentMime: string | null;
  attachmentOwnerAppwriteId: string | null;
  clientTempId: string;
  deliveryState: MessageDeliveryState;
  deliveredAt: string | null;
  readAt: string | null;
}

export interface StorageFileMetadata {
  $id: string;
  $permissions: string[];
  mimeType: string;
  sizeOriginal: number;
}

export interface RateLimitRow {
  $id: string;
  keyHash: string;
  windowStart: string;
  requestCount: number;
  expiresAt: string;
}

export interface TransactionHandle {
  id: string;
  /** Server-generated ISO 8601 timestamp from Appwrite's database clock (`transaction.$createdAt`). */
  createdAt: string;
}

export interface MessagingStore {
  createTransaction(ttlSeconds: number): Promise<TransactionHandle>;
  commitTransaction(transactionId: string): Promise<void>;
  rollbackTransaction(transactionId: string): Promise<void>;

  getConversation(conversationId: string, transactionId?: string): Promise<ConversationRecord | null>;
  createConversation(
    rowId: string,
    data: Omit<ConversationRecord, '$id' | '$permissions'>,
    permissions: string[]
  ): Promise<ConversationRecord>;
  updateConversation(
    rowId: string,
    data: Partial<Omit<ConversationRecord, '$id' | '$permissions'>>,
    transactionId?: string
  ): Promise<ConversationRecord>;
  incrementUnread(
    conversationId: string,
    column: 'buyerUnreadCount' | 'sellerUnreadCount',
    amount: number,
    transactionId?: string
  ): Promise<ConversationRecord>;
  decrementUnread(
    conversationId: string,
    column: 'buyerUnreadCount' | 'sellerUnreadCount',
    amount: number,
    transactionId?: string
  ): Promise<ConversationRecord>;

  getMessage(messageId: string, transactionId?: string): Promise<MessageRecord | null>;
  findMessageByAttachment(attachmentFileId: string): Promise<MessageRecord | null>;
  createMessage(
    rowId: string,
    data: Omit<MessageRecord, '$id' | '$permissions' | '$createdAt' | '$updatedAt'>,
    permissions: string[],
    transactionId?: string
  ): Promise<MessageRecord>;
  listUnreadMessagesForRecipient(params: {
    conversationId: string;
    recipientAppwriteId: string;
    readUpToCreatedAt: string;
    limit: number;
    transactionId?: string;
  }): Promise<MessageRecord[]>;
  updateMessage(
    rowId: string,
    data: Partial<Omit<MessageRecord, '$id' | '$permissions'>>,
    transactionId?: string
  ): Promise<MessageRecord>;

  getRateLimit(rowId: string): Promise<RateLimitRow | null>;
  createRateLimit(rowId: string, data: Omit<RateLimitRow, '$id'>): Promise<RateLimitRow>;
  incrementRateLimit(rowId: string): Promise<RateLimitRow>;
  resetRateLimit(
    rowId: string,
    data: Pick<RateLimitRow, 'windowStart' | 'requestCount' | 'expiresAt'>
  ): Promise<RateLimitRow>;
}

export interface AttachmentStorage {
  getFile(fileId: string): Promise<StorageFileMetadata | null>;
  downloadFileBytes(fileId: string): Promise<Uint8Array>;
  updateFilePermissions(fileId: string, permissions: string[]): Promise<void>;
  deleteFile(fileId: string): Promise<void>;
}

export interface MessagingServiceDependencies {
  store: MessagingStore;
  storage: AttachmentStorage;
  verifyListing: (params: { listingId: string; sellerUid: string }) => Promise<VerifiedListing>;
  sendRateLimitMax?: number;
  sendRateLimitWindowSeconds?: number;
  maxTxRetries?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export interface ReadReceiptDiagnostic {
  role: 'buyer' | 'seller';
  unreadColumn: 'buyerUnreadCount' | 'sellerUnreadCount';
  unreadBefore: number;
  matchedCount: number;
  markedCount: number;
  hasMore: boolean;
  unreadAfter: number;
  conversationFoundAfterCommit: boolean;
  readUpToCreatedAt: string;
  hasLastMessageAt: boolean;
  watermarkMatchesLastMessageAt: boolean;
  watermarkBeforeLastMessageAt: boolean;
}

export interface AckDeliveredDiagnostic {
  role: 'buyer' | 'seller';
  requestedCount: number;
  updatedCount: number;
  skippedMissing: number;
  skippedWrongConversation: number;
  skippedNotRecipient: number;
  skippedNotSent: number;
}

// Appwrite TablesDB transactions require a TTL between 60 and 3,600 seconds.
export const TRANSACTION_TTL_SECONDS = 300;

function assertParticipant(conversation: ConversationRecord, caller: AuthenticatedCaller): 'buyer' | 'seller' {
  if (conversation.buyerAppwriteId === caller.appwriteUserId) return 'buyer';
  if (conversation.sellerAppwriteId === caller.appwriteUserId) return 'seller';
  throw new MessagingError(403, 'forbidden', 'You are not a participant in this conversation.');
}

function normalizeServerTimestamp(raw: string, source: string): string {
  const parsed = Date.parse(raw);
  if (typeof raw !== 'string' || !raw.trim() || !Number.isFinite(parsed)) {
    throw new MessagingError(
      500,
      'invalid_server_timestamp',
      `Database did not return a valid server timestamp (${source}).`
    );
  }
  return new Date(parsed).toISOString();
}

async function checkSendRateLimit(
  store: MessagingStore,
  callerAppwriteId: string,
  maxRequests: number,
  windowSeconds: number,
  nowMs: number,
  onOp?: (op: string) => void
): Promise<void> {
  const keyHash = hashRateLimitKey('messaging-send', callerAppwriteId);
  const rowId = rateLimitRowIdFromKeyHash(keyHash);
  const windowStartIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + windowSeconds * 1000).toISOString();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    let existing: RateLimitRow | null = null;
    try {
      onOp?.('rate_limit_send.get_row');
      existing = await store.getRateLimit(rowId);
    } catch (err) {
      if (!isNotFoundError(err)) throw err;
    }

    if (!existing) {
      try {
        onOp?.('rate_limit_send.create_row');
        await store.createRateLimit(rowId, {
          keyHash,
          windowStart: windowStartIso,
          requestCount: 1,
          expiresAt: expiresAtIso,
        });
        return;
      } catch (err) {
        if (isConflictError(err)) continue;
        throw err;
      }
    }

    const expiresMs = Date.parse(existing.expiresAt);
    if (!Number.isFinite(expiresMs) || nowMs >= expiresMs) {
      onOp?.('rate_limit_send.reset_window');
      await store.resetRateLimit(rowId, {
        windowStart: windowStartIso,
        requestCount: 1,
        expiresAt: expiresAtIso,
      });
      return;
    }

    if (existing.requestCount >= maxRequests) {
      throw new MessagingError(429, 'rate_limited', 'You are sending messages too quickly. Please wait a moment.');
    }

    onOp?.('rate_limit_send.increment_count');
    const incremented = await store.incrementRateLimit(rowId);
    if (incremented.requestCount > maxRequests) {
      throw new MessagingError(429, 'rate_limited', 'You are sending messages too quickly. Please wait a moment.');
    }
    return;
  }

  throw new MessagingError(429, 'rate_limited', 'Please retry sending your message shortly.');
}

async function syncConversationLastMessage(params: {
  store: MessagingStore;
  conversationId: string;
  messageCreatedAt: string;
  preview: string;
  senderUid: string;
  maxTxRetries: number;
  sleepFn: (ms: number) => Promise<void>;
  onOp?: (op: string) => void;
}): Promise<ConversationRecord> {
  const {
    store,
    conversationId,
    messageCreatedAt,
    preview,
    senderUid,
    maxTxRetries,
    sleepFn,
    onOp,
  } = params;
  const targetMs = Date.parse(messageCreatedAt);

  for (let attempt = 0; attempt < maxTxRetries; attempt += 1) {
    onOp?.('tx_conv.create');
    const tx = await store.createTransaction(TRANSACTION_TTL_SECONDS);
    const txId = tx.id;
    try {
      onOp?.('tx_conv.get_conversation');
      const latestConv = await store.getConversation(conversationId, txId);
      if (!latestConv) {
        throw new MessagingError(404, 'conversation_not_found', 'Conversation not found.');
      }

      const currentMs = latestConv.lastMessageAt
        ? Date.parse(latestConv.lastMessageAt)
        : Number.NEGATIVE_INFINITY;
      const shouldAdvance = !Number.isFinite(currentMs) || targetMs >= currentMs;
      if (!shouldAdvance) {
        try {
          await store.rollbackTransaction(txId);
        } catch {
          // Read-only transaction may already have expired.
        }
        return latestConv;
      }

      onOp?.('tx.update_conversation');
      await store.updateConversation(
        conversationId,
        {
          lastMessageText: preview,
          lastMessageSenderUid: senderUid,
          lastMessageAt: messageCreatedAt,
        },
        txId
      );

      onOp?.('tx_conv.commit');
      await store.commitTransaction(txId);

      onOp?.('conversations.get_after_commit');
      return (
        (await store.getConversation(conversationId)) ?? {
          ...latestConv,
          lastMessageText: preview,
          lastMessageSenderUid: senderUid,
          lastMessageAt: messageCreatedAt,
        }
      );
    } catch (err) {
      try {
        await store.rollbackTransaction(txId);
      } catch {
        // Transaction may already have failed or expired.
      }
      if (err instanceof MessagingError) throw err;
      if (isConflictError(err) && attempt < maxTxRetries - 1) {
        await sleepFn(15 * (attempt + 1) + Math.floor(Math.random() * 20));
        continue;
      }
      throw err;
    }
  }

  throw new MessagingError(
    409,
    'write_conflict',
    'Conversation preview could not be updated due to concurrent updates. Please retry.'
  );
}

export function createMessagingService(deps: MessagingServiceDependencies) {
  const sendMax = deps.sendRateLimitMax ?? 20;
  const sendWindow = deps.sendRateLimitWindowSeconds ?? 60;
  // Two-phase send commits (message+unread tx, then monotonic lastMessageAt sync tx)
  // double row-version bumps under concurrent bursts, so allow 8 retry attempts by default.
  const maxTxRetries = deps.maxTxRetries ?? 8;
  const nowFn = deps.now ?? (() => Date.now());
  const sleepFn = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  return {
    async openOrGetConversation(
      caller: AuthenticatedCaller,
      input: { sellerUid: unknown; listingId: unknown },
      onOp?: (op: string) => void
    ): Promise<{ conversation: ConversationRecord; created: boolean }> {
      const buyerUid = caller.firebaseUid;
      const buyerAppwriteId = caller.appwriteUserId;
      const sellerUid = validateFirebaseUid(input.sellerUid, 'sellerUid');
      const listingId = validateUuid(input.listingId, 'listingId');

      if (buyerUid === sellerUid) {
        throw new MessagingError(400, 'self_conversation', 'You cannot start a conversation with yourself.');
      }

      const sellerAppwriteId = deriveAppwriteUserId(sellerUid);
      const conversationId = deriveConversationId(buyerUid, sellerUid, listingId);
      const conversationKey = deriveConversationKey(buyerUid, sellerUid, listingId);

      onOp?.('conversations.get');
      const existing = await deps.store.getConversation(conversationId);
      if (existing) {
        assertParticipant(existing, caller);
        return { conversation: existing, created: false };
      }

      onOp?.('listing.verify');
      const listing = await deps.verifyListing({ listingId, sellerUid });
      const permissions = buildParticipantReadPermissions(buyerAppwriteId, sellerAppwriteId);

      try {
        onOp?.('conversations.create');
        const created = await deps.store.createConversation(
          conversationId,
          {
            conversationKey,
            buyerUid,
            sellerUid,
            buyerAppwriteId,
            sellerAppwriteId,
            listingId: listing.id,
            listingTitleSnapshot: listing.title || null,
            lastMessageText: null,
            lastMessageSenderUid: null,
            lastMessageAt: null,
            buyerUnreadCount: 0,
            sellerUnreadCount: 0,
            buyerLastReadAt: null,
            sellerLastReadAt: null,
            status: 'open',
          },
          permissions
        );
        return { conversation: created, created: true };
      } catch (err) {
        if (isConflictError(err)) {
          const raceWinner = await deps.store.getConversation(conversationId);
          if (raceWinner) {
            assertParticipant(raceWinner, caller);
            return { conversation: raceWinner, created: false };
          }
        }
        throw err;
      }
    },

    async sendMessage(
      caller: AuthenticatedCaller,
      input: {
        conversationId: unknown;
        body?: unknown;
        clientTempId: unknown;
        attachmentFileId?: unknown;
      },
      onOp?: (op: string) => void
    ): Promise<{ message: MessageRecord; conversation: ConversationRecord; deduplicated: boolean }> {
      const conversationId = validateAppwriteId(input.conversationId, 'conversationId');
      const clientTempId = validateClientTempId(input.clientTempId);
      const hasAttachment =
        input.attachmentFileId !== undefined &&
        input.attachmentFileId !== null &&
        String(input.attachmentFileId).trim().length > 0;
      const attachmentFileId = hasAttachment
        ? validateAppwriteId(input.attachmentFileId, 'attachmentFileId')
        : null;
      const body = validateMessageBody(input.body, Boolean(attachmentFileId));

      const messageId = deriveMessageId(conversationId, caller.appwriteUserId, clientTempId);

      // Fast idempotency check before consuming rate-limit budget or locking attachments.
      onOp?.('messages.get_existing');
      const existingMessage = await deps.store.getMessage(messageId);
      if (existingMessage) {
        if (
          existingMessage.senderAppwriteId !== caller.appwriteUserId ||
          existingMessage.conversationId !== conversationId
        ) {
          throw new MessagingError(403, 'forbidden', 'Message identifier conflicts with another record.');
        }
        onOp?.('conversations.get_existing');
        let conv = await deps.store.getConversation(conversationId);
        if (!conv) {
          throw new MessagingError(404, 'conversation_not_found', 'Conversation not found.');
        }
        assertParticipant(conv, caller);
        // Self-heal conversation.lastMessageAt if a previous attempt committed the message
        // before finishing the post-commit conversation preview update.
        const existingCreatedAt = existingMessage.$createdAt
          ? normalizeServerTimestamp(existingMessage.$createdAt, 'message.$createdAt')
          : null;
        if (
          existingCreatedAt &&
          (!conv.lastMessageAt || Date.parse(existingCreatedAt) > Date.parse(conv.lastMessageAt))
        ) {
          conv = await syncConversationLastMessage({
            store: deps.store,
            conversationId,
            messageCreatedAt: existingCreatedAt,
            preview: truncatePreview(body, Boolean(attachmentFileId)),
            senderUid: caller.firebaseUid,
            maxTxRetries,
            sleepFn,
            onOp,
          });
        }
        return { message: existingMessage, conversation: conv, deduplicated: true };
      }

      onOp?.('conversations.get_initial');
      const conversation = await deps.store.getConversation(conversationId);
      if (!conversation) {
        throw new MessagingError(404, 'conversation_not_found', 'Conversation not found.');
      }
      const senderRole = assertParticipant(conversation, caller);
      if (conversation.status === 'blocked') {
        throw new MessagingError(403, 'conversation_blocked', 'This conversation is blocked.');
      }

      const nowMs = nowFn();
      await checkSendRateLimit(deps.store, caller.appwriteUserId, sendMax, sendWindow, nowMs, onOp);

      const participantPermissions = buildParticipantReadPermissions(
        conversation.buyerAppwriteId,
        conversation.sellerAppwriteId
      );

      let validatedMime: string | null = null;
      let lockedAttachmentId: string | null = null;
      let originalAttachmentPermissions: string[] | null = null;

      if (attachmentFileId) {
        onOp?.('messages.find_by_attachment');
        const alreadyBound = await deps.store.findMessageByAttachment(attachmentFileId);
        if (alreadyBound) {
          throw new MessagingError(409, 'attachment_already_used', 'This attachment is already linked to a message.');
        }

        onOp?.('storage.get_file');
        const fileMeta = await deps.storage.getFile(attachmentFileId);
        if (!fileMeta) {
          throw new MessagingError(404, 'attachment_not_found', 'Uploaded attachment was not found.');
        }

        if (!isStrictSingleUserPermissionList(fileMeta.$permissions, caller.appwriteUserId)) {
          throw new MessagingError(
            403,
            'attachment_permission_denied',
            'Attachment permissions must belong exclusively to the sender before sending.'
          );
        }

        if (!ALLOWED_ATTACHMENT_MIMES.has(fileMeta.mimeType)) {
          throw new MessagingError(400, 'unsupported_attachment_type', 'Only WebP, JPEG, and PNG images are allowed.');
        }

        if (fileMeta.sizeOriginal <= 0 || fileMeta.sizeOriginal > MAX_ATTACHMENT_BYTES) {
          throw new MessagingError(400, 'attachment_too_large', 'Attachments must be 2 MB or smaller.');
        }

        onOp?.('storage.download_file_bytes');
        const fileBytes = await deps.storage.downloadFileBytes(attachmentFileId);
        if (fileBytes.byteLength <= 0 || fileBytes.byteLength > MAX_ATTACHMENT_BYTES) {
          throw new MessagingError(400, 'attachment_too_large', 'Attachments must be 2 MB or smaller.');
        }

        const sniffedMime = detectImageMimeFromMagicBytes(fileBytes);
        if (!sniffedMime || sniffedMime !== fileMeta.mimeType) {
          throw new MessagingError(400, 'invalid_image_content', 'Uploaded file content does not match a supported image.');
        }

        validatedMime = sniffedMime;
        originalAttachmentPermissions = [...fileMeta.$permissions];
        onOp?.('storage.update_file_permissions');
        await deps.storage.updateFilePermissions(attachmentFileId, participantPermissions);
        lockedAttachmentId = attachmentFileId;
      }

      const recipientUid = senderRole === 'buyer' ? conversation.sellerUid : conversation.buyerUid;
      const recipientAppwriteId =
        senderRole === 'buyer' ? conversation.sellerAppwriteId : conversation.buyerAppwriteId;
      const unreadColumn = senderRole === 'buyer' ? 'sellerUnreadCount' : 'buyerUnreadCount';
      const preview = truncatePreview(body, Boolean(attachmentFileId));

      let committed = false;

      for (let attempt = 0; attempt < maxTxRetries; attempt += 1) {
        onOp?.('tx.create');
        const tx = await deps.store.createTransaction(TRANSACTION_TTL_SECONDS);
        const txId = tx.id;
        try {
          onOp?.('tx.get_conversation');
          const latestConv = await deps.store.getConversation(conversationId, txId);
          if (!latestConv) {
            throw new MessagingError(404, 'conversation_not_found', 'Conversation not found.');
          }
          assertParticipant(latestConv, caller);

          // Do not pass a $createdAt override inside a transaction — Appwrite assigns
          // the authoritative message.$createdAt when the row is actually persisted.
          onOp?.('tx.create_message');
          await deps.store.createMessage(
            messageId,
            {
              conversationId,
              senderUid: caller.firebaseUid,
              senderAppwriteId: caller.appwriteUserId,
              recipientUid,
              recipientAppwriteId,
              body: body.length > 0 ? body : null,
              attachmentFileId,
              attachmentMime: validatedMime,
              attachmentOwnerAppwriteId: attachmentFileId ? caller.appwriteUserId : null,
              clientTempId,
              deliveryState: 'sent',
              deliveredAt: null,
              readAt: null,
            },
            participantPermissions,
            txId
          );

          onOp?.('tx.increment_unread');
          await deps.store.incrementUnread(conversationId, unreadColumn, 1, txId);

          onOp?.('tx.commit');
          await deps.store.commitTransaction(txId);
          committed = true;
          break;
        } catch (err) {
          try {
            await deps.store.rollbackTransaction(txId);
          } catch {
            // Transaction may already have failed or expired.
          }

          if (err instanceof MessagingError) {
            if (lockedAttachmentId && originalAttachmentPermissions) {
              try {
                await deps.storage.updateFilePermissions(lockedAttachmentId, originalAttachmentPermissions);
              } catch {
                // Best-effort revert so failed sends do not leave dangling locked files.
              }
            }
            throw err;
          }

          if (isConflictError(err)) {
            const raceMessage = await deps.store.getMessage(messageId);
            if (raceMessage) {
              let latestConv = await deps.store.getConversation(conversationId);
              if (!latestConv) {
                throw new MessagingError(404, 'conversation_not_found', 'Conversation not found.');
              }
              assertParticipant(latestConv, caller);
              if (raceMessage.senderAppwriteId !== caller.appwriteUserId) {
                throw new MessagingError(403, 'forbidden', 'Message identifier conflicts with another record.');
              }
              const raceCreatedAt = raceMessage.$createdAt
                ? normalizeServerTimestamp(raceMessage.$createdAt, 'message.$createdAt')
                : null;
              if (
                raceCreatedAt &&
                (!latestConv.lastMessageAt ||
                  Date.parse(raceCreatedAt) > Date.parse(latestConv.lastMessageAt))
              ) {
                latestConv = await syncConversationLastMessage({
                  store: deps.store,
                  conversationId,
                  messageCreatedAt: raceCreatedAt,
                  preview,
                  senderUid: caller.firebaseUid,
                  maxTxRetries,
                  sleepFn,
                  onOp,
                });
              }
              return { message: raceMessage, conversation: latestConv, deduplicated: true };
            }

            if (attempt < maxTxRetries - 1) {
              await sleepFn(15 * (attempt + 1) + Math.floor(Math.random() * 20));
              continue;
            }
          }

          if (lockedAttachmentId && originalAttachmentPermissions) {
            try {
              await deps.storage.updateFilePermissions(lockedAttachmentId, originalAttachmentPermissions);
            } catch {
              // Best-effort revert.
            }
          }
          throw err;
        }
      }

      if (!committed) {
        if (lockedAttachmentId && originalAttachmentPermissions) {
          try {
            await deps.storage.updateFilePermissions(lockedAttachmentId, originalAttachmentPermissions);
          } catch {
            // Best-effort revert.
          }
        }
        throw new MessagingError(409, 'write_conflict', 'Message could not be saved due to concurrent updates. Please retry.');
      }

      // Read the actual committed message row so conversation.lastMessageAt and the
      // returned message share Appwrite's real persisted $createdAt (never a staged value).
      onOp?.('messages.get_after_commit');
      const persistedMessage = await deps.store.getMessage(messageId);
      if (!persistedMessage) {
        throw new MessagingError(500, 'message_not_persisted', 'Committed message could not be retrieved.');
      }
      const persistedCreatedAt = normalizeServerTimestamp(
        persistedMessage.$createdAt ?? '',
        'message.$createdAt'
      );

      const updatedConv = await syncConversationLastMessage({
        store: deps.store,
        conversationId,
        messageCreatedAt: persistedCreatedAt,
        preview,
        senderUid: caller.firebaseUid,
        maxTxRetries,
        sleepFn,
        onOp,
      });

      return {
        message: persistedMessage,
        conversation: updatedConv,
        deduplicated: false,
      };
    },

    async markConversationRead(
      caller: AuthenticatedCaller,
      input: { conversationId: unknown; readUpToCreatedAt: unknown },
      onOp?: (op: string) => void,
      onDiagnostic?: (diag: ReadReceiptDiagnostic) => void
    ): Promise<{ markedCount: number; hasMore: boolean; unreadCount: number }> {
      const conversationId = validateAppwriteId(input.conversationId, 'conversationId');
      const readUpToCreatedAt = validateIsoTimestamp(input.readUpToCreatedAt, 'readUpToCreatedAt');

      for (let attempt = 0; attempt < maxTxRetries; attempt += 1) {
        onOp?.('read.tx_create');
        const tx = await deps.store.createTransaction(TRANSACTION_TTL_SECONDS);
        const txId = tx.id;
        try {
          const readAt = normalizeServerTimestamp(tx.createdAt, 'transaction.$createdAt');
          onOp?.('read.tx_get_conversation');
          const conversation = await deps.store.getConversation(conversationId, txId);
          if (!conversation) {
            throw new MessagingError(404, 'conversation_not_found', 'Conversation not found.');
          }

          const role = assertParticipant(conversation, caller);
          const unreadColumn = role === 'buyer' ? 'buyerUnreadCount' : 'sellerUnreadCount';
          const lastReadColumn = role === 'buyer' ? 'buyerLastReadAt' : 'sellerLastReadAt';

          onOp?.('read.tx_list_unread_messages');
          const unreadRows = await deps.store.listUnreadMessagesForRecipient({
            conversationId,
            recipientAppwriteId: caller.appwriteUserId,
            readUpToCreatedAt,
            limit: MAX_READ_BATCH_SIZE + 1,
            transactionId: txId,
          });

          const hasMore = unreadRows.length > MAX_READ_BATCH_SIZE;
          const batch = unreadRows.slice(0, MAX_READ_BATCH_SIZE);

          for (const msg of batch) {
            onOp?.('read.tx_update_message');
            await deps.store.updateMessage(
              msg.$id,
              {
                deliveryState: 'read',
                deliveredAt: msg.deliveredAt ?? readAt,
                readAt,
              },
              txId
            );
          }

          if (batch.length > 0) {
            onOp?.('read.tx_decrement_unread');
            await deps.store.decrementUnread(conversationId, unreadColumn, batch.length, txId);
          }

          const currentLastRead = conversation[lastReadColumn];
          const shouldAdvanceLastRead =
            !currentLastRead || Date.parse(readUpToCreatedAt) > Date.parse(currentLastRead);
          if (shouldAdvanceLastRead) {
            onOp?.('read.tx_update_conversation');
            await deps.store.updateConversation(
              conversationId,
              { [lastReadColumn]: readUpToCreatedAt },
              txId
            );
          }

          onOp?.('read.tx_commit');
          await deps.store.commitTransaction(txId);

          onOp?.('read.get_conversation_after_commit');
          const refreshed = await deps.store.getConversation(conversationId);
          const unreadAfter = refreshed ? Math.max(0, refreshed[unreadColumn]) : 0;
          const lastMessageMs = conversation.lastMessageAt
            ? Date.parse(conversation.lastMessageAt)
            : Number.NaN;
          const watermarkMs = Date.parse(readUpToCreatedAt);
          onDiagnostic?.({
            role,
            unreadColumn,
            unreadBefore: conversation[unreadColumn],
            matchedCount: unreadRows.length,
            markedCount: batch.length,
            hasMore,
            unreadAfter,
            conversationFoundAfterCommit: Boolean(refreshed),
            readUpToCreatedAt,
            hasLastMessageAt: Number.isFinite(lastMessageMs),
            watermarkMatchesLastMessageAt:
              Number.isFinite(lastMessageMs) && watermarkMs === lastMessageMs,
            watermarkBeforeLastMessageAt:
              Number.isFinite(lastMessageMs) && watermarkMs < lastMessageMs,
          });
          return {
            markedCount: batch.length,
            hasMore,
            unreadCount: unreadAfter,
          };
        } catch (err) {
          try {
            await deps.store.rollbackTransaction(txId);
          } catch {
            // Already rolled back or expired.
          }

          if (err instanceof MessagingError) throw err;
          if (isConflictError(err) && attempt < maxTxRetries - 1) {
            await sleepFn(15 * (attempt + 1) + Math.floor(Math.random() * 20));
            continue;
          }
          throw err;
        }
      }

      throw new MessagingError(409, 'write_conflict', 'Could not update read receipt due to concurrent activity.');
    },

    async ackDelivered(
      caller: AuthenticatedCaller,
      input: { conversationId: unknown; messageIds: unknown },
      onDiagnostic?: (diag: AckDeliveredDiagnostic) => void
    ): Promise<{ updatedCount: number }> {
      const conversationId = validateAppwriteId(input.conversationId, 'conversationId');
      if (!Array.isArray(input.messageIds)) {
        throw new MessagingError(400, 'invalid_input', 'messageIds must be an array.');
      }

      const conversation = await deps.store.getConversation(conversationId);
      if (!conversation) {
        throw new MessagingError(404, 'conversation_not_found', 'Conversation not found.');
      }
      const role = assertParticipant(conversation, caller);

      const uniqueIds = Array.from(
        new Set(
          input.messageIds
            .slice(0, MAX_DELIVERY_ACK_BATCH_SIZE)
            .map((id) => validateAppwriteId(id, 'messageId'))
        )
      );

      const deliveredAt = new Date(nowFn()).toISOString();
      let updatedCount = 0;
      let skippedMissing = 0;
      let skippedWrongConversation = 0;
      let skippedNotRecipient = 0;
      let skippedNotSent = 0;

      for (const messageId of uniqueIds) {
        const msg = await deps.store.getMessage(messageId);
        if (!msg) {
          skippedMissing += 1;
          continue;
        }
        if (msg.conversationId !== conversationId) {
          skippedWrongConversation += 1;
          continue;
        }
        if (msg.recipientAppwriteId !== caller.appwriteUserId) {
          skippedNotRecipient += 1;
          continue;
        }
        // Monotonic guard: never downgrade 'delivered' or 'read'.
        if (msg.deliveryState !== 'sent') {
          skippedNotSent += 1;
          continue;
        }

        await deps.store.updateMessage(messageId, {
          deliveryState: 'delivered',
          deliveredAt,
        });
        updatedCount += 1;
      }

      onDiagnostic?.({
        role,
        requestedCount: uniqueIds.length,
        updatedCount,
        skippedMissing,
        skippedWrongConversation,
        skippedNotRecipient,
        skippedNotSent,
      });

      return { updatedCount };
    },

    async deleteOrphanAttachment(
      caller: AuthenticatedCaller,
      input: { fileId: unknown }
    ): Promise<{ deleted: true }> {
      const fileId = validateAppwriteId(input.fileId, 'fileId');
      const fileMeta = await deps.storage.getFile(fileId);
      if (!fileMeta) {
        throw new MessagingError(404, 'attachment_not_found', 'Attachment was not found.');
      }
      if (!isStrictSingleUserPermissionList(fileMeta.$permissions, caller.appwriteUserId)) {
        throw new MessagingError(403, 'forbidden', 'You cannot delete this attachment.');
      }
      const boundMessage = await deps.store.findMessageByAttachment(fileId);
      if (boundMessage) {
        throw new MessagingError(409, 'attachment_bound', 'Committed message attachments cannot be deleted.');
      }
      await deps.storage.deleteFile(fileId);
      return { deleted: true };
    },
  };
}
