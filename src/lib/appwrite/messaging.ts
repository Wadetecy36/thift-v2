import { Channel, ExecutionMethod, Query } from 'appwrite';
import type { Tables } from '../../types/database.types';
import type { GarmentArtSpec, GhanaLocation, Product, Seller } from '../../types/marketplace';
import { getSupabaseClient } from '../supabase/client';
import { mapPublicListingToProduct } from '../supabase/inventory';
import { signProductImageUrls } from '../supabase/storage';
import { getAppwriteServices, type AppwriteConfig } from './client';
import {
  logMessagingDiagnostic,
  maskAppwriteUserId,
  nextMessagingRequestId,
} from './diagnostics';

export type AppwriteDeliveryState = 'sent' | 'delivered' | 'read';
export type ClientDeliveryState = 'sending' | AppwriteDeliveryState | 'failed';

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
  deliveryState: AppwriteDeliveryState;
  deliveredAt: string | null;
  readAt: string | null;
}

export interface ClientMessageItem extends Omit<MessageRecord, 'deliveryState'> {
  deliveryState: ClientDeliveryState;
  optimistic?: boolean;
}

export interface OpenOrGetConversationResult {
  conversation: ConversationRecord;
  created: boolean;
}

export interface SendMessageResult {
  message: MessageRecord;
  conversation: ConversationRecord;
  deduplicated: boolean;
}

export interface MarkConversationReadResult {
  markedCount: number;
  hasMore: boolean;
  unreadCount: number;
}

export interface AckDeliveredResult {
  updatedCount: number;
}

export interface FunctionsExecutionLike {
  createExecution(params: {
    functionId: string;
    body?: string;
    async?: boolean;
    xpath?: string;
    method?: ExecutionMethod;
    headers?: Record<string, string>;
  }): Promise<{
    status: string;
    responseStatusCode: number;
    responseBody: string;
    errors?: string;
  }>;
}

export interface TablesDBReadLike {
  listRows<Row = Record<string, unknown>>(params: {
    databaseId: string;
    tableId: string;
    queries?: string[];
  }): Promise<{
    total: number;
    rows: Row[];
  }>;
  getRow<Row = Record<string, unknown>>(params: {
    databaseId: string;
    tableId: string;
    rowId: string;
  }): Promise<Row>;
}

export interface AppwriteMessagingDependencies {
  config: Pick<
    AppwriteConfig,
    'databaseId' | 'conversationsTableId' | 'messagesTableId' | 'messagingFunctionId'
  >;
  functions: FunctionsExecutionLike;
  tablesDB: TablesDBReadLike;
}

export class MessagingClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'MessagingClientError';
    this.status = status;
    this.code = code;
  }
}

const DELIVERY_RANK: Record<ClientDeliveryState, number> = {
  failed: 0,
  sending: 1,
  sent: 2,
  delivered: 3,
  read: 4,
};

const MAX_READ_PAGES = 20;
const MAX_DELIVERY_ACK_BATCH = 50;
const SELLER_AVATAR_COLORS = ['#6D28D9', '#2E1065', '#9F1239', '#0F766E', '#B45309'];
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ResolvedConversationListing {
  listingId: string;
  title: string;
  price: number | null;
  size: string | null;
  condition: string | null;
  imageUrl: string | undefined;
  garmentArt: GarmentArtSpec | undefined;
  isAvailable: boolean;
  isUnavailableInCatalog: boolean;
  product: Product | null;
}

/**
 * Resolves listing display metadata strictly from `conversation.listingId` and
 * `conversation.listingTitleSnapshot` (never inferring a listing from message text).
 */
export function resolveConversationListingContext(params: {
  conversation: Pick<ConversationRecord, 'listingId' | 'listingTitleSnapshot'>;
  catalogProduct?: Product | null;
  sellerOwnProduct?: Product | null;
  fetchedProduct?: Product | null;
  hintTitle?: string | null;
}): ResolvedConversationListing {
  const { conversation, catalogProduct, sellerOwnProduct, fetchedProduct, hintTitle } = params;
  const product = catalogProduct ?? sellerOwnProduct ?? fetchedProduct ?? null;

  const title =
    product?.title?.trim() ||
    conversation.listingTitleSnapshot?.trim() ||
    hintTitle?.trim() ||
    'Marketplace listing';

  const price =
    typeof product?.price === 'number' && Number.isFinite(product.price) ? product.price : null;
  const imageUrl = product?.images?.[0] || product?.imageUrl || undefined;
  const isAvailable = Boolean(product && product.active !== false && product.stock > 0);
  const isUnavailableInCatalog = !isAvailable;

  return {
    listingId: conversation.listingId,
    title,
    price,
    size: product?.size ?? null,
    condition: product?.condition ?? null,
    imageUrl,
    garmentArt: product?.garmentArt,
    isAvailable,
    isUnavailableInCatalog,
    product,
  };
}

/**
 * Preserves the persisted `listingTitleSnapshot` when present; uses an explicit
 * UI hint only as an in-memory fallback when the snapshot is empty/null.
 */
export function hydrateConversationListingSnapshot(
  conversation: ConversationRecord,
  hintTitle?: string | null
): ConversationRecord {
  if (conversation.listingTitleSnapshot && conversation.listingTitleSnapshot.trim()) {
    return conversation;
  }
  const cleanHint = hintTitle?.trim();
  if (!cleanHint) return conversation;
  return {
    ...conversation,
    listingTitleSnapshot: cleanHint.slice(0, 255),
  };
}

export function pickMonotonicAppwriteDeliveryState(
  current: ClientDeliveryState | undefined,
  incoming: ClientDeliveryState
): ClientDeliveryState {
  if (!current) return incoming;
  if (incoming === 'failed') {
    return current === 'sending' ? 'failed' : current;
  }
  return DELIVERY_RANK[incoming] >= DELIVERY_RANK[current] ? incoming : current;
}

export function generateClientTempId(): string {
  const randomPart =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 24)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `web_${randomPart}`;
}

export function parseTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function sortConversationsDesc(list: readonly ConversationRecord[]): ConversationRecord[] {
  return [...list].sort((a, b) => {
    const timeA = parseTimestampMs(a.lastMessageAt ?? a.$createdAt);
    const timeB = parseTimestampMs(b.lastMessageAt ?? b.$createdAt);
    return timeB - timeA;
  });
}

export function upsertConversationRecord(
  list: readonly ConversationRecord[],
  incoming: ConversationRecord
): ConversationRecord[] {
  const filtered = list.filter((item) => item.$id !== incoming.$id);
  return sortConversationsDesc([incoming, ...filtered]);
}

export function getUnreadCountForViewer(
  conversation: Pick<
    ConversationRecord,
    'buyerAppwriteId' | 'sellerAppwriteId' | 'buyerUnreadCount' | 'sellerUnreadCount'
  >,
  viewerAppwriteId: string
): number {
  if (conversation.buyerAppwriteId === viewerAppwriteId) {
    return Math.max(0, Number(conversation.buyerUnreadCount) || 0);
  }
  if (conversation.sellerAppwriteId === viewerAppwriteId) {
    return Math.max(0, Number(conversation.sellerUnreadCount) || 0);
  }
  return 0;
}

export function getLastReadAtForViewer(
  conversation: Pick<
    ConversationRecord,
    'buyerAppwriteId' | 'sellerAppwriteId' | 'buyerLastReadAt' | 'sellerLastReadAt'
  >,
  viewerAppwriteId: string
): string | null {
  if (conversation.buyerAppwriteId === viewerAppwriteId) {
    return conversation.buyerLastReadAt ?? null;
  }
  if (conversation.sellerAppwriteId === viewerAppwriteId) {
    return conversation.sellerLastReadAt ?? null;
  }
  return null;
}

export interface PendingUnreadMessage {
  messageId: string;
  conversationId: string;
  createdAtMs: number;
  baselineUnread: number;
  baselineLastMessageAtMs: number;
}

/**
 * Merges an incoming real-time conversation row into the existing snapshot
 * without regressing newer `lastMessageAt` state from out-of-order deliveries
 * or losing an existing `listingTitleSnapshot`.
 */
export function mergeConversationEventRecord(
  existing: ConversationRecord | undefined,
  incoming: ConversationRecord
): ConversationRecord {
  if (!existing) return incoming;

  const existingMs = parseTimestampMs(existing.lastMessageAt);
  const incomingMs = parseTimestampMs(incoming.lastMessageAt);

  // Guard against delayed/stale `create` or older `update` payloads overwriting a newer message summary.
  if (existingMs > 0 && incomingMs < existingMs) {
    return {
      ...existing,
      status: incoming.status ?? existing.status,
      listingTitleSnapshot:
        existing.listingTitleSnapshot?.trim() || incoming.listingTitleSnapshot || null,
    };
  }

  return {
    ...existing,
    ...incoming,
    listingTitleSnapshot:
      incoming.listingTitleSnapshot?.trim() || existing.listingTitleSnapshot || null,
    buyerUnreadCount:
      incoming.buyerUnreadCount !== undefined && incoming.buyerUnreadCount !== null
        ? Math.max(0, Number(incoming.buyerUnreadCount) || 0)
        : existing.buyerUnreadCount,
    sellerUnreadCount:
      incoming.sellerUnreadCount !== undefined && incoming.sellerUnreadCount !== null
        ? Math.max(0, Number(incoming.sellerUnreadCount) || 0)
        : existing.sellerUnreadCount,
  };
}

/**
 * Records an incoming unread `messages.create` event so the global unread badge
 * updates on frame 0 even before the matching `conversations` update lands
 * (or if that event arrives out of order / is dropped).
 */
export function recordPendingUnreadMessage(
  pending: readonly PendingUnreadMessage[],
  params: {
    message: Pick<
      MessageRecord,
      '$id' | '$createdAt' | 'conversationId' | 'recipientAppwriteId' | 'deliveryState'
    >;
    viewerAppwriteId: string;
    conversations: readonly ConversationRecord[];
    visibleConversationId: string | null;
    nowMs?: number;
  }
): PendingUnreadMessage[] {
  const { message, viewerAppwriteId, conversations, visibleConversationId } = params;
  if (!message.$id || !message.conversationId) return [...pending];
  if (message.recipientAppwriteId !== viewerAppwriteId) return [...pending];
  if (message.deliveryState === 'read') return [...pending];
  if (visibleConversationId === message.conversationId) return [...pending];
  if (pending.some((item) => item.messageId === message.$id)) return [...pending];

  const createdAtMs = parseTimestampMs(message.$createdAt) || params.nowMs || Date.now();
  const conv = conversations.find((c) => c.$id === message.conversationId);
  if (conv) {
    const convLastMessageAtMs = parseTimestampMs(conv.lastMessageAt);
    const viewerLastReadAtMs = parseTimestampMs(getLastReadAtForViewer(conv, viewerAppwriteId));
    // Server conversation row already reflects this message or a read past it.
    if (convLastMessageAtMs >= createdAtMs || viewerLastReadAtMs >= createdAtMs) {
      return [...pending];
    }
    return [
      ...pending,
      {
        messageId: message.$id,
        conversationId: message.conversationId,
        createdAtMs,
        baselineUnread: getUnreadCountForViewer(conv, viewerAppwriteId),
        baselineLastMessageAtMs: convLastMessageAtMs,
      },
    ];
  }

  return [
    ...pending,
    {
      messageId: message.$id,
      conversationId: message.conversationId,
      createdAtMs,
      baselineUnread: 0,
      baselineLastMessageAtMs: 0,
    },
  ];
}

/**
 * Drops pending unread entries once the authoritative server `ConversationRecord`
 * catches up (by timestamp, read watermark, or unread increment past baseline).
 */
export function reconcilePendingUnreadMessages(
  pending: readonly PendingUnreadMessage[],
  conversations: readonly ConversationRecord[],
  viewerAppwriteId: string
): PendingUnreadMessage[] {
  if (pending.length === 0) return [];
  const byId = new Map<string, ConversationRecord>();
  for (const conv of conversations) {
    byId.set(conv.$id, conv);
  }

  return pending.filter((entry) => {
    const conv = byId.get(entry.conversationId);
    if (!conv) return true;

    const lastMessageAtMs = parseTimestampMs(conv.lastMessageAt);
    const viewerLastReadAtMs = parseTimestampMs(getLastReadAtForViewer(conv, viewerAppwriteId));
    const serverUnread = getUnreadCountForViewer(conv, viewerAppwriteId);

    if (lastMessageAtMs >= entry.createdAtMs) return false;
    if (viewerLastReadAtMs >= entry.createdAtMs) return false;
    if (
      lastMessageAtMs > entry.baselineLastMessageAtMs &&
      serverUnread > entry.baselineUnread
    ) {
      return false;
    }
    return true;
  });
}

export function prunePendingUnreadForConversation(
  pending: readonly PendingUnreadMessage[],
  conversationId: string,
  upToCreatedAtMs?: number
): PendingUnreadMessage[] {
  if (pending.length === 0) return [];
  return pending.filter((entry) => {
    if (entry.conversationId !== conversationId) return true;
    if (upToCreatedAtMs === undefined) return false;
    return entry.createdAtMs > upToCreatedAtMs;
  });
}

/**
 * Computes the global unread badge count from authoritative server conversations
 * plus any in-flight pending incoming `messages.create` events that haven't yet
 * been reflected in their `ConversationRecord`.
 */
export function computeGlobalUnreadCount(
  conversations: readonly ConversationRecord[],
  viewerAppwriteId: string,
  pending: readonly PendingUnreadMessage[] = []
): number {
  const reconciled = reconcilePendingUnreadMessages(pending, conversations, viewerAppwriteId);
  const pendingByConv = new Map<string, PendingUnreadMessage[]>();
  for (const entry of reconciled) {
    const list = pendingByConv.get(entry.conversationId);
    if (list) {
      list.push(entry);
    } else {
      pendingByConv.set(entry.conversationId, [entry]);
    }
  }

  let total = 0;
  const seenConvIds = new Set<string>();

  for (const conv of conversations) {
    seenConvIds.add(conv.$id);
    const serverUnread = getUnreadCountForViewer(conv, viewerAppwriteId);
    const convPending = pendingByConv.get(conv.$id);
    if (convPending && convPending.length > 0) {
      const minBaseline = Math.min(...convPending.map((item) => item.baselineUnread));
      total += Math.max(serverUnread, minBaseline + convPending.length);
    } else {
      total += serverUnread;
    }
  }

  // Brand-new conversations where `messages.create` arrived before `conversations`.
  for (const [convId, entries] of pendingByConv.entries()) {
    if (!seenConvIds.has(convId)) {
      total += entries.length;
    }
  }

  return total;
}

/**
 * Reconciles an authoritative `fetchConversations` response against current client state
 * so a stale in-flight fetch never overwrites newer Realtime events that arrived while
 * the request was running.
 */
export function reconcileConversationsSnapshot(
  existing: readonly ConversationRecord[],
  fetched: readonly ConversationRecord[],
  options?: {
    touchedAtById?: ReadonlyMap<string, number>;
    fetchStartedAtMs?: number;
  }
): ConversationRecord[] {
  const existingById = new Map<string, ConversationRecord>();
  for (const row of existing) {
    existingById.set(row.$id, row);
  }

  const mergedById = new Map<string, ConversationRecord>();
  for (const fetchedRow of fetched) {
    const current = existingById.get(fetchedRow.$id);
    mergedById.set(fetchedRow.$id, mergeConversationEventRecord(current, fetchedRow));
  }

  // Keep conversations created/updated via Realtime after this fetch began.
  const fetchStartedAtMs = options?.fetchStartedAtMs;
  const touchedAtById = options?.touchedAtById;
  if (fetchStartedAtMs !== undefined && touchedAtById) {
    for (const current of existing) {
      if (mergedById.has(current.$id)) continue;
      const touchedAt = touchedAtById.get(current.$id) ?? 0;
      if (touchedAt >= fetchStartedAtMs) {
        mergedById.set(current.$id, current);
      }
    }
  }

  return sortConversationsDesc(Array.from(mergedById.values()));
}

export function buildDeliveryAckSignature(
  conversation: Pick<ConversationRecord, '$id' | 'lastMessageAt' | 'buyerAppwriteId' | 'sellerAppwriteId' | 'buyerUnreadCount' | 'sellerUnreadCount'>,
  viewerAppwriteId: string
): string {
  const unread = getUnreadCountForViewer(conversation, viewerAppwriteId);
  return `${conversation.$id}|${conversation.lastMessageAt ?? ''}|${unread}`;
}

/**
 * Selects unread conversations whose latest message came from the counterpart
 * and whose current `(id, lastMessageAt, unreadCount)` state has not yet been
 * checked for background `ackDelivered` acknowledgement.
 */
export function selectConversationsNeedingDeliveryAck(
  conversations: readonly ConversationRecord[],
  viewerAppwriteId: string,
  viewerFirebaseUid: string,
  checkedSignatures: ReadonlySet<string>,
  options?: { maxConversations?: number; visibleConversationId?: string | null }
): ConversationRecord[] {
  const max = options?.maxConversations ?? 10;
  const visibleId = options?.visibleConversationId ?? null;
  const selected: ConversationRecord[] = [];

  for (const conv of conversations) {
    if (selected.length >= max) break;
    if (conv.$id === visibleId) continue;
    const unread = getUnreadCountForViewer(conv, viewerAppwriteId);
    if (unread <= 0) continue;
    if (conv.lastMessageSenderUid && conv.lastMessageSenderUid === viewerFirebaseUid) continue;
    const signature = buildDeliveryAckSignature(conv, viewerAppwriteId);
    if (checkedSignatures.has(signature)) continue;
    selected.push(conv);
  }

  return selected;
}

export function getLatestReadWatermark(
  conversation: Pick<ConversationRecord, 'lastMessageAt'> | null | undefined,
  messages: readonly Pick<ClientMessageItem, '$createdAt' | 'recipientAppwriteId' | 'optimistic'>[],
  viewerAppwriteId: string
): string {
  let latestMs = parseTimestampMs(conversation?.lastMessageAt);
  let latestIso = conversation?.lastMessageAt ?? null;

  for (const msg of messages) {
    if (msg.optimistic) continue;
    if (msg.recipientAppwriteId !== viewerAppwriteId) continue;
    const ms = parseTimestampMs(msg.$createdAt);
    if (ms >= latestMs && msg.$createdAt) {
      latestMs = ms;
      latestIso = msg.$createdAt;
    }
  }

  return latestIso ?? new Date().toISOString();
}

export function mergeAppwriteMessages(
  localMessages: readonly ClientMessageItem[],
  serverMessages: readonly MessageRecord[]
): ClientMessageItem[] {
  const byClientTempId = new Map<string, ClientMessageItem>();
  const byId = new Map<string, ClientMessageItem>();

  for (const server of serverMessages) {
    const normalized: ClientMessageItem = {
      ...server,
      deliveryState: server.deliveryState,
      optimistic: false,
    };
    byId.set(server.$id, normalized);
    if (server.clientTempId) {
      byClientTempId.set(server.clientTempId, normalized);
    }
  }

  for (const local of localMessages) {
    if (!local.optimistic && local.deliveryState !== 'sending' && local.deliveryState !== 'failed') {
      continue;
    }
    const committedByTemp = local.clientTempId ? byClientTempId.get(local.clientTempId) : undefined;
    const committedById = byId.get(local.$id);
    if (committedByTemp || committedById) {
      continue;
    }
    byId.set(local.$id, local);
  }

  return Array.from(byId.values()).sort((a, b) => {
    const diff = parseTimestampMs(a.$createdAt) - parseTimestampMs(b.$createdAt);
    if (diff !== 0) return diff;
    return a.$id.localeCompare(b.$id);
  });
}

export function upsertAppwriteMessage(
  messages: readonly ClientMessageItem[],
  incoming: MessageRecord | ClientMessageItem
): ClientMessageItem[] {
  const nextIncoming: ClientMessageItem = {
    ...incoming,
    optimistic: 'optimistic' in incoming ? incoming.optimistic : false,
  };

  let replaced = false;
  const updated = messages.map((existing) => {
    const matchesId = existing.$id === nextIncoming.$id;
    const matchesTemp =
      Boolean(existing.clientTempId) && existing.clientTempId === nextIncoming.clientTempId;
    if (!matchesId && !matchesTemp) {
      return existing;
    }
    replaced = true;
    return {
      ...existing,
      ...nextIncoming,
      deliveryState: pickMonotonicAppwriteDeliveryState(
        existing.deliveryState,
        nextIncoming.deliveryState
      ),
      readAt: nextIncoming.readAt ?? existing.readAt,
      deliveredAt: nextIncoming.deliveredAt ?? existing.deliveredAt,
      optimistic: Boolean(nextIncoming.optimistic),
    };
  });

  const combined = replaced ? updated : [...updated, nextIncoming];
  return combined.sort((a, b) => {
    const diff = parseTimestampMs(a.$createdAt) - parseTimestampMs(b.$createdAt);
    if (diff !== 0) return diff;
    return a.$id.localeCompare(b.$id);
  });
}

function parseExecutionPayload<T>(execution: {
  status: string;
  responseStatusCode: number;
  responseBody: string;
}): T {
  let parsed: Record<string, unknown> | null = null;
  if (typeof execution.responseBody === 'string' && execution.responseBody.trim()) {
    try {
      const candidate = JSON.parse(execution.responseBody) as unknown;
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsed = candidate as Record<string, unknown>;
      }
    } catch {
      parsed = null;
    }
  }

  const statusCode =
    typeof execution.responseStatusCode === 'number' && execution.responseStatusCode > 0
      ? execution.responseStatusCode
      : execution.status === 'failed'
        ? 500
        : 200;

  if (execution.status === 'failed' || statusCode >= 400 || !parsed) {
    const code =
      typeof parsed?.code === 'string' && parsed.code.trim()
        ? parsed.code.trim()
        : `http_${statusCode}`;
    const message =
      typeof parsed?.error === 'string' && parsed.error.trim()
        ? parsed.error.trim()
        : 'Messaging request could not be completed. Please try again.';
    throw new MessagingClientError(statusCode, code, message);
  }

  return parsed as unknown as T;
}

export function createAppwriteMessagingService(deps: AppwriteMessagingDependencies) {
  async function invoke<T>(action: string, payload: Record<string, unknown>): Promise<T> {
    // Strictly authenticate via Appwrite's browser session: never supply x-appwrite-* custom headers.
    const execution = await deps.functions.createExecution({
      functionId: deps.config.messagingFunctionId,
      body: JSON.stringify({
        action,
        ...payload,
      }),
      async: false,
      method: ExecutionMethod.POST,
      headers: {
        'Content-Type': 'application/json',
      },
    });
    return parseExecutionPayload<T>(execution);
  }

  return {
    async openOrGetConversation(params: {
      sellerUid: string;
      listingId: string;
    }): Promise<OpenOrGetConversationResult> {
      return invoke<OpenOrGetConversationResult>('openOrGetConversation', {
        sellerUid: params.sellerUid,
        listingId: params.listingId,
      });
    },

    async sendMessage(params: {
      conversationId: string;
      body: string;
      clientTempId: string;
      attachmentFileId?: string;
    }): Promise<SendMessageResult> {
      return invoke<SendMessageResult>('sendMessage', {
        conversationId: params.conversationId,
        body: params.body,
        clientTempId: params.clientTempId,
        ...(params.attachmentFileId ? { attachmentFileId: params.attachmentFileId } : {}),
      });
    },

    async markConversationRead(params: {
      conversationId: string;
      readUpToCreatedAt: string;
    }): Promise<MarkConversationReadResult> {
      let totalMarked = 0;
      let latestResult: MarkConversationReadResult = {
        markedCount: 0,
        hasMore: false,
        unreadCount: 0,
      };

      for (let page = 0; page < MAX_READ_PAGES; page += 1) {
        const res = await invoke<MarkConversationReadResult>('markConversationRead', {
          conversationId: params.conversationId,
          readUpToCreatedAt: params.readUpToCreatedAt,
        });
        totalMarked += Number(res.markedCount) || 0;
        latestResult = {
          markedCount: totalMarked,
          hasMore: Boolean(res.hasMore),
          unreadCount: Number(res.unreadCount) || 0,
        };
        if (!res.hasMore || res.markedCount === 0) {
          break;
        }
      }

      return latestResult;
    },

    async ackDelivered(params: {
      conversationId: string;
      messageIds: readonly string[];
    }): Promise<AckDeliveredResult> {
      const uniqueIds = Array.from(new Set(params.messageIds.map((id) => id.trim()).filter(Boolean)));
      if (uniqueIds.length === 0) return { updatedCount: 0 };

      let updatedCount = 0;
      for (let i = 0; i < uniqueIds.length; i += MAX_DELIVERY_ACK_BATCH) {
        const chunk = uniqueIds.slice(i, i + MAX_DELIVERY_ACK_BATCH);
        const res = await invoke<AckDeliveredResult>('ackDelivered', {
          conversationId: params.conversationId,
          messageIds: chunk,
        });
        updatedCount += Number(res.updatedCount) || 0;
      }

      return { updatedCount };
    },

    async fetchConversations(appwriteUserId: string): Promise<ConversationRecord[]> {
      const reqId = nextMessagingRequestId('tablesdb_inbox');
      const accountTag = maskAppwriteUserId(appwriteUserId);
      const startedAt = Date.now();
      const buyerQueries = [
        Query.equal('buyerAppwriteId', appwriteUserId),
        Query.orderDesc('lastMessageAt'),
        Query.limit(100),
      ];
      const sellerQueries = [
        Query.equal('sellerAppwriteId', appwriteUserId),
        Query.orderDesc('lastMessageAt'),
        Query.limit(100),
      ];
      const queryShape = 'equal(buyerAppwriteId|sellerAppwriteId)+orderDesc(lastMessageAt)+limit(100)';
      logMessagingDiagnostic('tablesdb.fetch_conversations.start', {
        reqId,
        accountTag,
        databaseId: deps.config.databaseId,
        tableId: deps.config.conversationsTableId,
        queryShape,
      });

      try {
        const [asBuyer, asSeller] = await Promise.all([
          deps.tablesDB.listRows<ConversationRecord>({
            databaseId: deps.config.databaseId,
            tableId: deps.config.conversationsTableId,
            queries: buyerQueries,
          }),
          deps.tablesDB.listRows<ConversationRecord>({
            databaseId: deps.config.databaseId,
            tableId: deps.config.conversationsTableId,
            queries: sellerQueries,
          }),
        ]);

        const merged = new Map<string, ConversationRecord>();
        for (const row of [...asBuyer.rows, ...asSeller.rows]) {
          merged.set(row.$id, row);
        }
        const sorted = sortConversationsDesc(Array.from(merged.values()));
        const totalUnread = sorted.reduce(
          (sum, row) => sum + getUnreadCountForViewer(row, appwriteUserId),
          0
        );
        logMessagingDiagnostic('tablesdb.fetch_conversations.ok', {
          reqId,
          accountTag,
          queryShape,
          buyerCount: asBuyer.rows.length,
          buyerTotal: asBuyer.total,
          sellerCount: asSeller.rows.length,
          sellerTotal: asSeller.total,
          mergedCount: sorted.length,
          totalUnread,
          durationMs: Date.now() - startedAt,
        });
        return sorted;
      } catch (err) {
        const status = (err as { code?: unknown; response?: { status?: unknown } })?.code;
        const responseStatus = (err as { response?: { status?: unknown } })?.response?.status;
        logMessagingDiagnostic('tablesdb.fetch_conversations.error', {
          reqId,
          accountTag,
          status:
            typeof status === 'number'
              ? status
              : typeof responseStatus === 'number'
                ? responseStatus
                : null,
          durationMs: Date.now() - startedAt,
          errorName: err instanceof Error ? err.name : 'unknown',
        });
        throw err;
      }
    },

    async fetchConversationMessages(
      conversationId: string,
      limit = 100
    ): Promise<MessageRecord[]> {
      const result = await deps.tablesDB.listRows<MessageRecord>({
        databaseId: deps.config.databaseId,
        tableId: deps.config.messagesTableId,
        queries: [
          Query.equal('conversationId', conversationId),
          Query.orderAsc('$createdAt'),
          Query.limit(limit),
        ],
      });

      return [...result.rows].sort((a, b) => {
        const diff = parseTimestampMs(a.$createdAt) - parseTimestampMs(b.$createdAt);
        if (diff !== 0) return diff;
        return a.$id.localeCompare(b.$id);
      });
    },
  };
}

let defaultService: ReturnType<typeof createAppwriteMessagingService> | undefined;

export function getAppwriteMessagingService() {
  if (defaultService) return defaultService;
  const services = getAppwriteServices();
  defaultService = createAppwriteMessagingService({
    config: services.config,
    functions: services.functions,
    tablesDB: services.tablesDB,
  });
  return defaultService;
}

export type AppwriteRealtimeEventType = 'create' | 'update' | 'delete';

export interface AppwriteRealtimeEventLike {
  events?: string[];
  channels?: string[];
  payload?: Record<string, unknown>;
}

export interface AppwriteRealtimeSubscriptionHandle {
  unsubscribe: () => Promise<void>;
}

export interface AppwriteRealtimeClientLike {
  subscribe<T = Record<string, unknown>>(
    channels: Array<string | { toString(): string }>,
    callback: (event: AppwriteRealtimeEventLike & { payload: T }) => void
  ): Promise<AppwriteRealtimeSubscriptionHandle>;
  disconnect(): Promise<void>;
  onOpen?(callback: () => void): void;
  onClose?(callback: () => void): void;
  onError?(callback: (error?: Error, statusCode?: number) => void): void;
}

export interface AppwriteRealtimeHandlers {
  onConversationChange: (eventType: AppwriteRealtimeEventType, row: ConversationRecord) => void;
  onMessageChange: (eventType: AppwriteRealtimeEventType, row: MessageRecord) => void;
  onSubscribed?: () => void;
  onReconnect?: () => void;
  onClose?: () => void;
  onError?: (error?: Error, statusCode?: number) => void;
}

export function extractAppwriteRealtimeEventType(events: readonly string[] = []): AppwriteRealtimeEventType {
  if (events.some((e) => e.endsWith('.delete'))) return 'delete';
  if (events.some((e) => e.endsWith('.create'))) return 'create';
  if (events.some((e) => e.endsWith('.upsert'))) return 'update';
  return 'update';
}

export type ClassifiedAppwriteRealtimeEvent =
  | { kind: 'conversation'; eventType: AppwriteRealtimeEventType; row: ConversationRecord }
  | { kind: 'message'; eventType: AppwriteRealtimeEventType; row: MessageRecord }
  | { kind: 'ignored' };

export function classifyAppwriteRealtimeEvent(
  event: AppwriteRealtimeEventLike,
  config: Pick<AppwriteConfig, 'conversationsTableId' | 'messagesTableId'>
): ClassifiedAppwriteRealtimeEvent {
  const payload = event.payload;
  if (!payload || typeof payload.$id !== 'string' || !payload.$id.trim()) {
    return { kind: 'ignored' };
  }

  const events = event.events ?? [];
  const channels = event.channels ?? [];
  const eventType = extractAppwriteRealtimeEventType(events);

  const looksLikeConversationPayload =
    typeof payload.conversationKey === 'string' &&
    (typeof payload.buyerAppwriteId === 'string' || typeof payload.sellerAppwriteId === 'string');
  const looksLikeMessagePayload =
    typeof payload.conversationId === 'string' &&
    (typeof payload.senderAppwriteId === 'string' || typeof payload.recipientAppwriteId === 'string');

  if (looksLikeConversationPayload) {
    return {
      kind: 'conversation',
      eventType,
      row: payload as unknown as ConversationRecord,
    };
  }
  if (looksLikeMessagePayload) {
    return {
      kind: 'message',
      eventType,
      row: payload as unknown as MessageRecord,
    };
  }

  // Fallback discriminator from event/channel names for sparse delete or partial update frames.
  const tags = [...channels, ...events];
  const convMarkerA = `.tables.${config.conversationsTableId}.`;
  const convMarkerB = `.collections.${config.conversationsTableId}.`;
  const msgMarkerA = `.tables.${config.messagesTableId}.`;
  const msgMarkerB = `.collections.${config.messagesTableId}.`;

  if (tags.some((t) => t.includes(convMarkerA) || t.includes(convMarkerB))) {
    return {
      kind: 'conversation',
      eventType,
      row: payload as unknown as ConversationRecord,
    };
  }
  if (tags.some((t) => t.includes(msgMarkerA) || t.includes(msgMarkerB))) {
    return {
      kind: 'message',
      eventType,
      row: payload as unknown as MessageRecord,
    };
  }

  return { kind: 'ignored' };
}

interface RealtimeListenerEntry {
  hasOpenedOnce: boolean;
  wasClosedSinceOpen: boolean;
  onReconnect?: () => void;
  onClose?: () => void;
  onError?: (error?: Error, statusCode?: number) => void;
}

interface RealtimeListenerHub {
  entries: Set<RealtimeListenerEntry>;
  resetConnectionFlags: () => void;
}

const realtimeHubs = new WeakMap<AppwriteRealtimeClientLike, RealtimeListenerHub>();

function getRealtimeListenerHub(realtime: AppwriteRealtimeClientLike): RealtimeListenerHub {
  const existing = realtimeHubs.get(realtime);
  if (existing) return existing;

  const entries = new Set<RealtimeListenerEntry>();
  const hub: RealtimeListenerHub = {
    entries,
    resetConnectionFlags() {
      entries.forEach((entry) => {
        entry.hasOpenedOnce = false;
        entry.wasClosedSinceOpen = false;
      });
    },
  };

  realtime.onOpen?.(() => {
    entries.forEach((entry) => {
      const isReconnect = entry.hasOpenedOnce || entry.wasClosedSinceOpen;
      entry.hasOpenedOnce = true;
      entry.wasClosedSinceOpen = false;
      if (isReconnect) {
        entry.onReconnect?.();
      }
    });
  });

  realtime.onClose?.(() => {
    entries.forEach((entry) => {
      if (entry.hasOpenedOnce) {
        entry.wasClosedSinceOpen = true;
      }
      entry.onClose?.();
    });
  });

  realtime.onError?.((error?: Error, statusCode?: number) => {
    entries.forEach((entry) => {
      entry.onError?.(error, statusCode);
    });
  });

  realtimeHubs.set(realtime, hub);
  return hub;
}

export function createAppwriteRealtimeSubscription(
  deps: {
    config: Pick<AppwriteConfig, 'databaseId' | 'conversationsTableId' | 'messagesTableId'>;
    realtime: AppwriteRealtimeClientLike;
  },
  handlers: AppwriteRealtimeHandlers
): () => Promise<void> {
  let disposed = false;
  let subscriptionPromise: Promise<AppwriteRealtimeSubscriptionHandle> | null = null;
  const hub = getRealtimeListenerHub(deps.realtime);

  const listenerEntry: RealtimeListenerEntry = {
    hasOpenedOnce: false,
    wasClosedSinceOpen: false,
    onReconnect: () => {
      if (!disposed) handlers.onReconnect?.();
    },
    onClose: () => {
      if (!disposed) handlers.onClose?.();
    },
    onError: (error, statusCode) => {
      if (!disposed) handlers.onError?.(error, statusCode);
    },
  };
  hub.entries.add(listenerEntry);

  const subId = nextMessagingRequestId('rt_sub');
  try {
    const convChannel = Channel.tablesdb(deps.config.databaseId)
      .table(deps.config.conversationsTableId)
      .row();
    const msgChannel = Channel.tablesdb(deps.config.databaseId)
      .table(deps.config.messagesTableId)
      .row();

    logMessagingDiagnostic('realtime.subscribe_start', {
      subId,
      databaseId: deps.config.databaseId,
      conversationsTableId: deps.config.conversationsTableId,
      messagesTableId: deps.config.messagesTableId,
    });

    subscriptionPromise = deps.realtime.subscribe<Record<string, unknown>>(
      [convChannel, msgChannel],
      (event) => {
        if (disposed || !event.payload) return;
        const classified = classifyAppwriteRealtimeEvent(event, deps.config);
        if (classified.kind === 'conversation') {
          handlers.onConversationChange(classified.eventType, classified.row);
        } else if (classified.kind === 'message') {
          handlers.onMessageChange(classified.eventType, classified.row);
        }
      }
    );

    void subscriptionPromise
      .then(() => {
        logMessagingDiagnostic('realtime.subscribe_resolved', { subId, disposed });
        if (!disposed) {
          handlers.onSubscribed?.();
        }
      })
      .catch((err: unknown) => {
        logMessagingDiagnostic('realtime.subscribe_rejected', {
          subId,
          disposed,
          errorName: err instanceof Error ? err.name : 'unknown',
        });
        if (!disposed) {
          handlers.onError?.(err instanceof Error ? err : new Error('Realtime subscription failed'));
        }
      });
  } catch (err) {
    logMessagingDiagnostic('realtime.subscribe_throw', {
      subId,
      errorName: err instanceof Error ? err.name : 'unknown',
    });
    handlers.onError?.(err instanceof Error ? err : new Error('Realtime subscription failed'));
  }

  return async () => {
    disposed = true;
    hub.entries.delete(listenerEntry);
    logMessagingDiagnostic('realtime.unsubscribe', { subId });
    if (!subscriptionPromise) return;
    try {
      const sub = await subscriptionPromise;
      await sub.unsubscribe();
    } catch {
      // Ignore WebSocket teardown errors
    }
  };
}

export function subscribeToAppwriteMessaging(handlers: AppwriteRealtimeHandlers): () => Promise<void> {
  try {
    const services = getAppwriteServices();
    return createAppwriteRealtimeSubscription(
      {
        config: services.config,
        realtime: services.realtime,
      },
      handlers
    );
  } catch (err) {
    handlers.onError?.(err instanceof Error ? err : new Error('Appwrite Realtime unavailable'));
    return async () => {};
  }
}

/**
 * Closes the shared Appwrite Realtime WebSocket and clears client-side
 * subscriptions so logout or account switching never leaves a socket open
 * under the previous user's session.
 */
export async function disconnectAppwriteRealtime(): Promise<void> {
  try {
    const services = getAppwriteServices();
    const hub = realtimeHubs.get(services.realtime);
    hub?.resetConnectionFlags();
    await services.realtime.disconnect();
  } catch {
    // Ignore when Appwrite is unconfigured or socket is already closed
  }
}

/**
 * Resolves public `seller_profiles` metadata from Supabase for seller UIDs present
 * in Appwrite conversations when they aren't already in the loaded catalog sellers list.
 */
export async function fetchPublicSellerProfilesByUids(
  sellerUids: readonly string[]
): Promise<Map<string, Seller>> {
  const unique = Array.from(new Set(sellerUids.map((id) => id.trim()).filter(Boolean)));
  const result = new Map<string, Seller>();
  if (unique.length === 0) return result;

  try {
    const { data, error } = await getSupabaseClient()
      .from('seller_profiles')
      .select('user_id, shop_name, location, bio, created_at')
      .in('user_id', unique);

    if (error || !data) return result;

    for (const row of data) {
      const colorIdx =
        Math.abs(row.user_id.charCodeAt(0) + row.shop_name.length) %
        SELLER_AVATAR_COLORS.length;
      result.set(row.user_id, {
        id: row.user_id,
        name: row.shop_name,
        shopName: row.shop_name,
        location: row.location as GhanaLocation,
        joinedYear: new Date(row.created_at).getFullYear(),
        bio: row.bio ?? 'Verified seller on THRIFTED Ghana.',
        avatarColor: SELLER_AVATAR_COLORS[colorIdx],
      });
    }
  } catch {
    // Fail safely when Supabase is unavailable or unconfigured in local/demo environments
  }

  return result;
}

export interface SupabaseJoinedListingContextRow extends Tables<'listings'> {
  categories?: { name: string } | null;
  listing_images?: { storage_path: string; position: number }[] | null;
}

export interface FetchPublicListingsDeps {
  fetchRows?: (listingIds: readonly string[]) => Promise<SupabaseJoinedListingContextRow[]>;
  signUrls?: (storagePaths: readonly string[]) => Promise<Map<string, string>>;
}

/**
 * Resolves current listing details and primary image URLs from Supabase for
 * Appwrite conversation `listingId`s not already present in the loaded catalog.
 * Missing, paused, or deleted listings simply remain absent so UI falls back
 * cleanly to `conversation.listingTitleSnapshot`.
 */
export async function fetchPublicListingsByIds(
  listingIds: readonly string[],
  deps?: FetchPublicListingsDeps
): Promise<Map<string, Product>> {
  const validIds = Array.from(
    new Set(
      listingIds
        .map((id) => id.trim())
        .filter((id) => UUID_REGEX.test(id))
    )
  );
  const result = new Map<string, Product>();
  if (validIds.length === 0) return result;

  try {
    const rows = deps?.fetchRows
      ? await deps.fetchRows(validIds)
      : await (async () => {
          const { data, error } = await getSupabaseClient()
            .from('listings')
            .select(
              `
              *,
              categories ( name ),
              listing_images ( storage_path, position )
            `
            )
            .in('id', validIds);
          if (error || !data) return [];
          return data as unknown as SupabaseJoinedListingContextRow[];
        })();

    if (!rows || rows.length === 0) return result;

    const allPaths = rows.flatMap((r) => (r.listing_images ?? []).map((img) => img.storage_path));
    const signedMap = deps?.signUrls
      ? await deps.signUrls(allPaths)
      : await signProductImageUrls(allPaths);

    for (const row of rows) {
      const sortedUrls = [...(row.listing_images ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((img) => signedMap.get(img.storage_path))
        .filter((u): u is string => Boolean(u));

      result.set(
        row.id,
        mapPublicListingToProduct({
          listing: row,
          categoryName: row.categories?.name ?? 'Vintage',
          imageUrls: sortedUrls,
        })
      );
    }
  } catch {
    // Fail safely when Supabase is unavailable or unconfigured in local/demo environments
  }

  return result;
}
