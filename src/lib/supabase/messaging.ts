import type { User } from 'firebase/auth';
import type { Tables } from '../../types/database.types';
import type {
  GarmentArtSpec,
  GhanaLocation,
  MessageDeliveryState,
  Product,
  Seller,
} from '../../types/marketplace';
import { getFirebaseAuth } from '../firebase/client';
import {
  logMessagingDiagnostic,
  maskUserId,
  nextMessagingRequestId,
} from '../diagnostics/messaging';
import { measureRealtimeMutation, realtimeDiagnostics } from '../realtime/diagnostics';
import {
  extractConversationIdFromMessageKey,
  isValidR2MediaKey,
  MAX_MEDIA_UPLOAD_BYTES,
  normalizeMediaMime,
  type MediaImageMimeType,
} from '../media/client';
import { getSupabaseClient } from './client';
import { mapPublicListingToProduct } from './inventory';
import type {
  RealtimeChannelLike,
  RealtimeClientLike,
  RealtimeSubscriptionStatus,
} from './notifications';
import { resolveProductImageUrls, signProductImageUrls } from './storage';

export type DbMarketplaceConversationRow = Tables<'marketplace_conversations'>;
export type DbMarketplaceMessageRow = Tables<'marketplace_messages'>;

export type ServerDeliveryState = 'sent' | 'delivered' | 'read';

export interface MessagingIdentity {
  firebaseUid: string;
}

export interface MarketplaceConversation {
  id: string;
  buyerUid: string;
  sellerUid: string;
  listingId: string;
  listingTitleSnapshot: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  lastMessageSenderUid: string | null;
  buyerUnreadCount: number;
  sellerUnreadCount: number;
  buyerLastReadAt: string | null;
  sellerLastReadAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceMessage {
  id: string;
  conversationId: string;
  senderUid: string;
  recipientUid: string;
  body: string;
  clientMessageId: string | null;
  attachmentKey: string | null;
  attachmentUrl: string | null;
  attachmentMime: string | null;
  attachmentSizeBytes: number | null;
  createdAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  deliveryState: ServerDeliveryState;
}

export interface ClientMarketplaceMessage
  extends Omit<MarketplaceMessage, 'deliveryState'> {
  deliveryState: MessageDeliveryState;
  optimistic?: boolean;
  sendError?: string | null;
  localPreviewUrl?: string | null;
}

export interface MessageHistoryCursor {
  createdAt: string;
  id: string;
}

export interface MessageHistoryPage {
  messages: MarketplaceMessage[];
  hasMore: boolean;
  oldestCursor: MessageHistoryCursor | null;
}

export interface SendMarketplaceMessageResult {
  message: MarketplaceMessage;
  deduplicated: boolean;
}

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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_MESSAGE_BODY_LENGTH = 2000;
const DEFAULT_PAGE_LIMIT = 40;
const MAX_PAGE_LIMIT = 100;
const MAX_DELIVERY_ACK_BATCH = 10;
const SELLER_AVATAR_COLORS = ['#6D28D9', '#2E1065', '#9F1239', '#0F766E', '#B45309'];

const DELIVERY_RANK: Record<MessageDeliveryState, number> = {
  failed: 0,
  sending: 1,
  sent: 2,
  delivered: 3,
  read: 4,
};

function quotePostgrestFilterValue(value: string): string {
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${escaped}"`;
}

export function isMessagingAuthError(error: unknown): boolean {
  if (error instanceof MessagingClientError) {
    return error.status === 401 || error.status === 403;
  }
  return false;
}

export function normalizeMessagingError(
  error: unknown,
  fallbackMessage = 'Messaging request could not be completed. Please try again.'
): MessagingClientError {
  if (error instanceof MessagingClientError) {
    return error;
  }

  const candidate = error as {
    code?: unknown;
    status?: unknown;
    message?: unknown;
    details?: unknown;
  } | null;

  const rawCode = typeof candidate?.code === 'string' ? candidate.code.trim() : '';
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof candidate?.message === 'string'
        ? candidate.message
        : '';
  const statusFromErr =
    typeof candidate?.status === 'number' && Number.isFinite(candidate.status)
      ? candidate.status
      : 0;

  if (
    rawCode === 'PGRST301' ||
    rawCode === '42501' ||
    statusFromErr === 401 ||
    statusFromErr === 403 ||
    /jwt|unauthorized|firebase account is required|access denied/i.test(rawMessage)
  ) {
    const isForbidden =
      rawCode === '42501' ||
      statusFromErr === 403 ||
      /access denied|not a participant/i.test(rawMessage);
    return new MessagingClientError(
      isForbidden ? 403 : 401,
      rawCode || (isForbidden ? 'forbidden' : 'unauthorized'),
      rawMessage.trim() || 'Sign in with your THRIFTED account to continue messaging.'
    );
  }

  if (rawCode === 'P0002' || statusFromErr === 404) {
    return new MessagingClientError(
      404,
      rawCode || 'not_found',
      rawMessage.trim() || 'This listing or conversation is no longer available.'
    );
  }

  if (rawCode === '23505') {
    return new MessagingClientError(
      409,
      rawCode,
      rawMessage.trim() || 'Duplicate message submission detected.'
    );
  }

  if (rawCode === '23514' || rawCode === '22023' || statusFromErr === 400) {
    return new MessagingClientError(
      400,
      rawCode || 'invalid_request',
      rawMessage.trim() || 'Please check your message and try again.'
    );
  }

  return new MessagingClientError(
    statusFromErr >= 400 ? statusFromErr : 500,
    rawCode || 'messaging_error',
    rawMessage.trim() || fallbackMessage
  );
}

export function deriveServerDeliveryState(
  row: Pick<DbMarketplaceMessageRow, 'delivered_at' | 'read_at'>
): ServerDeliveryState {
  if (row.read_at) return 'read';
  if (row.delivered_at) return 'delivered';
  return 'sent';
}

export function mapDbConversationToApp(
  row: DbMarketplaceConversationRow,
  listingTitleSnapshot: string | null = null
): MarketplaceConversation {
  return {
    id: row.id,
    buyerUid: row.buyer_uid,
    sellerUid: row.seller_uid,
    listingId: row.listing_id,
    listingTitleSnapshot,
    lastMessageAt: row.last_message_at ?? null,
    lastMessagePreview: row.last_message_preview ?? null,
    lastMessageSenderUid: row.last_message_sender_uid ?? null,
    buyerUnreadCount: Math.max(0, Number(row.buyer_unread_count) || 0),
    sellerUnreadCount: Math.max(0, Number(row.seller_unread_count) || 0),
    buyerLastReadAt: row.buyer_last_read_at ?? null,
    sellerLastReadAt: row.seller_last_read_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapDbMessageToApp(row: DbMarketplaceMessageRow): MarketplaceMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderUid: row.sender_uid,
    recipientUid: row.recipient_uid,
    body: row.body ?? '',
    clientMessageId: row.client_message_id ?? null,
    attachmentKey: row.attachment_key ?? null,
    attachmentUrl: row.attachment_url ?? null,
    attachmentMime: row.attachment_mime ?? null,
    attachmentSizeBytes:
      typeof row.attachment_size_bytes === 'number' ? row.attachment_size_bytes : null,
    createdAt: row.created_at,
    deliveredAt: row.delivered_at ?? null,
    readAt: row.read_at ?? null,
    deliveryState: deriveServerDeliveryState(row),
  };
}

export function resolveConversationListingContext(params: {
  conversation: Pick<MarketplaceConversation, 'listingId' | 'listingTitleSnapshot'>;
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

export function hydrateConversationListingSnapshot(
  conversation: MarketplaceConversation,
  hintTitle?: string | null
): MarketplaceConversation {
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

export function pickMonotonicMessageDeliveryState(
  current: MessageDeliveryState | undefined,
  incoming: MessageDeliveryState
): MessageDeliveryState {
  if (!current) return incoming;
  if (incoming === 'failed') {
    return current === 'sending' || current === 'failed' ? 'failed' : current;
  }
  return DELIVERY_RANK[incoming] >= DELIVERY_RANK[current] ? incoming : current;
}

export function generateClientMessageId(): string {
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

export function sortConversationsDesc(
  list: readonly MarketplaceConversation[]
): MarketplaceConversation[] {
  return [...list].sort((a, b) => {
    const timeA = parseTimestampMs(a.lastMessageAt ?? a.createdAt);
    const timeB = parseTimestampMs(b.lastMessageAt ?? b.createdAt);
    if (timeB !== timeA) return timeB - timeA;
    const createdDiff = parseTimestampMs(b.createdAt) - parseTimestampMs(a.createdAt);
    if (createdDiff !== 0) return createdDiff;
    return b.id.localeCompare(a.id);
  });
}

export function upsertConversationRecord(
  list: readonly MarketplaceConversation[],
  incoming: MarketplaceConversation
): MarketplaceConversation[] {
  const existing = list.find((item) => item.id === incoming.id);
  const merged = mergeConversationEventRecord(existing, incoming);
  const filtered = list.filter((item) => item.id !== incoming.id);
  return sortConversationsDesc([merged, ...filtered]);
}

export function isStoreSideViewer(
  conversation: Pick<MarketplaceConversation, 'buyerUid' | 'sellerUid'>,
  viewerUid: string,
  isAuthorizedStoreOwner = false
): boolean {
  if (!viewerUid) return false;
  if (conversation.sellerUid === viewerUid) return true;
  return isAuthorizedStoreOwner && conversation.buyerUid !== viewerUid;
}

export function isConversationParticipantOrStoreOwner(
  conversation: Pick<MarketplaceConversation, 'buyerUid' | 'sellerUid'>,
  viewerUid: string,
  isAuthorizedStoreOwner = false
): boolean {
  if (!viewerUid) return false;
  return (
    conversation.buyerUid === viewerUid ||
    isStoreSideViewer(conversation, viewerUid, isAuthorizedStoreOwner)
  );
}

export function getUnreadCountForViewer(
  conversation: Pick<
    MarketplaceConversation,
    'buyerUid' | 'sellerUid' | 'buyerUnreadCount' | 'sellerUnreadCount'
  >,
  viewerUid: string,
  isAuthorizedStoreOwner = false
): number {
  if (conversation.buyerUid === viewerUid) {
    return Math.max(0, Number(conversation.buyerUnreadCount) || 0);
  }
  if (isStoreSideViewer(conversation, viewerUid, isAuthorizedStoreOwner)) {
    return Math.max(0, Number(conversation.sellerUnreadCount) || 0);
  }
  return 0;
}

export function getLastReadAtForViewer(
  conversation: Pick<
    MarketplaceConversation,
    'buyerUid' | 'sellerUid' | 'buyerLastReadAt' | 'sellerLastReadAt'
  >,
  viewerUid: string,
  isAuthorizedStoreOwner = false
): string | null {
  if (conversation.buyerUid === viewerUid) {
    return conversation.buyerLastReadAt ?? null;
  }
  if (isStoreSideViewer(conversation, viewerUid, isAuthorizedStoreOwner)) {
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

export function mergeConversationEventRecord(
  existing: MarketplaceConversation | undefined,
  incoming: MarketplaceConversation
): MarketplaceConversation {
  if (!existing) return incoming;

  const existingMs = parseTimestampMs(existing.lastMessageAt);
  const incomingMs = parseTimestampMs(incoming.lastMessageAt);

  // Guard against delayed/stale conversation payloads overwriting newer activity.
  if (existingMs > 0 && incomingMs < existingMs) {
    return {
      ...existing,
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

export function recordPendingUnreadMessage(
  pending: readonly PendingUnreadMessage[],
  params: {
    message: Pick<
      MarketplaceMessage,
      'id' | 'createdAt' | 'conversationId' | 'recipientUid' | 'deliveryState'
    > & { senderUid?: string };
    viewerUid: string;
    conversations: readonly MarketplaceConversation[];
    visibleConversationId: string | null;
    isAuthorizedStoreOwner?: boolean;
    nowMs?: number;
  }
): PendingUnreadMessage[] {
  const { message, viewerUid, conversations, visibleConversationId } = params;
  const isAuthorizedStoreOwner = Boolean(params.isAuthorizedStoreOwner);
  if (!message.id || !message.conversationId) return [...pending];

  const conv = conversations.find((c) => c.id === message.conversationId);
  const isDirectRecipient = message.recipientUid === viewerUid;
  const isStoreIncoming =
    isAuthorizedStoreOwner &&
    conv !== undefined &&
    conv.buyerUid !== viewerUid &&
    (message.senderUid ? message.senderUid === conv.buyerUid : message.recipientUid !== viewerUid);

  if (!isDirectRecipient && !isStoreIncoming) return [...pending];
  if (message.deliveryState === 'read') return [...pending];
  if (visibleConversationId === message.conversationId) return [...pending];
  if (pending.some((item) => item.messageId === message.id)) return [...pending];

  const createdAtMs = parseTimestampMs(message.createdAt) || params.nowMs || Date.now();
  if (conv) {
    const convLastMessageAtMs = parseTimestampMs(conv.lastMessageAt);
    const viewerLastReadAtMs = parseTimestampMs(
      getLastReadAtForViewer(conv, viewerUid, isAuthorizedStoreOwner)
    );
    if (convLastMessageAtMs >= createdAtMs || viewerLastReadAtMs >= createdAtMs) {
      return [...pending];
    }
    return [
      ...pending,
      {
        messageId: message.id,
        conversationId: message.conversationId,
        createdAtMs,
        baselineUnread: getUnreadCountForViewer(conv, viewerUid, isAuthorizedStoreOwner),
        baselineLastMessageAtMs: convLastMessageAtMs,
      },
    ];
  }

  return [
    ...pending,
    {
      messageId: message.id,
      conversationId: message.conversationId,
      createdAtMs,
      baselineUnread: 0,
      baselineLastMessageAtMs: 0,
    },
  ];
}

export function reconcilePendingUnreadMessages(
  pending: readonly PendingUnreadMessage[],
  conversations: readonly MarketplaceConversation[],
  viewerUid: string,
  isAuthorizedStoreOwner = false
): PendingUnreadMessage[] {
  if (pending.length === 0) return [];
  const byId = new Map<string, MarketplaceConversation>();
  for (const conv of conversations) {
    byId.set(conv.id, conv);
  }

  return pending.filter((entry) => {
    const conv = byId.get(entry.conversationId);
    if (!conv) return true;

    const lastMessageAtMs = parseTimestampMs(conv.lastMessageAt);
    const viewerLastReadAtMs = parseTimestampMs(
      getLastReadAtForViewer(conv, viewerUid, isAuthorizedStoreOwner)
    );
    const serverUnread = getUnreadCountForViewer(conv, viewerUid, isAuthorizedStoreOwner);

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

export function computeGlobalUnreadCount(
  conversations: readonly MarketplaceConversation[],
  viewerUid: string,
  pending: readonly PendingUnreadMessage[] = [],
  isAuthorizedStoreOwner = false
): number {
  const reconciled = reconcilePendingUnreadMessages(
    pending,
    conversations,
    viewerUid,
    isAuthorizedStoreOwner
  );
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
    seenConvIds.add(conv.id);
    const serverUnread = getUnreadCountForViewer(conv, viewerUid, isAuthorizedStoreOwner);
    const convPending = pendingByConv.get(conv.id);
    if (convPending && convPending.length > 0) {
      const minBaseline = Math.min(...convPending.map((item) => item.baselineUnread));
      total += Math.max(serverUnread, minBaseline + convPending.length);
    } else {
      total += serverUnread;
    }
  }

  for (const [convId, entries] of pendingByConv.entries()) {
    if (!seenConvIds.has(convId)) {
      total += entries.length;
    }
  }

  return total;
}

export function reconcileConversationsSnapshot(
  existing: readonly MarketplaceConversation[],
  fetched: readonly MarketplaceConversation[],
  options?: {
    touchedAtById?: ReadonlyMap<string, number>;
    fetchStartedAtMs?: number;
  }
): MarketplaceConversation[] {
  const existingById = new Map<string, MarketplaceConversation>();
  for (const row of existing) {
    existingById.set(row.id, row);
  }

  const mergedById = new Map<string, MarketplaceConversation>();
  for (const fetchedRow of fetched) {
    const current = existingById.get(fetchedRow.id);
    mergedById.set(fetchedRow.id, mergeConversationEventRecord(current, fetchedRow));
  }

  const fetchStartedAtMs = options?.fetchStartedAtMs;
  const touchedAtById = options?.touchedAtById;
  if (fetchStartedAtMs !== undefined && touchedAtById) {
    for (const current of existing) {
      if (mergedById.has(current.id)) continue;
      const touchedAt = touchedAtById.get(current.id) ?? 0;
      if (touchedAt >= fetchStartedAtMs) {
        mergedById.set(current.id, current);
      }
    }
  }

  return sortConversationsDesc(Array.from(mergedById.values()));
}

export function buildDeliveryAckSignature(
  conversation: Pick<
    MarketplaceConversation,
    'id' | 'lastMessageAt' | 'buyerUid' | 'sellerUid' | 'buyerUnreadCount' | 'sellerUnreadCount'
  >,
  viewerUid: string,
  isAuthorizedStoreOwner = false
): string {
  const unread = getUnreadCountForViewer(conversation, viewerUid, isAuthorizedStoreOwner);
  return `${conversation.id}|${conversation.lastMessageAt ?? ''}|${unread}`;
}

export function selectConversationsNeedingDeliveryAck(
  conversations: readonly MarketplaceConversation[],
  viewerUid: string,
  checkedSignatures: ReadonlySet<string>,
  options?: {
    maxConversations?: number;
    visibleConversationId?: string | null;
    isAuthorizedStoreOwner?: boolean;
  }
): MarketplaceConversation[] {
  const max = options?.maxConversations ?? MAX_DELIVERY_ACK_BATCH;
  const visibleId = options?.visibleConversationId ?? null;
  const isAuthorizedStoreOwner = Boolean(options?.isAuthorizedStoreOwner);
  const selected: MarketplaceConversation[] = [];

  for (const conv of conversations) {
    if (selected.length >= max) break;
    if (conv.id === visibleId) continue;
    const unread = getUnreadCountForViewer(conv, viewerUid, isAuthorizedStoreOwner);
    if (unread <= 0) continue;
    if (conv.lastMessageSenderUid && conv.lastMessageSenderUid === viewerUid) continue;
    const signature = buildDeliveryAckSignature(conv, viewerUid, isAuthorizedStoreOwner);
    if (checkedSignatures.has(signature)) continue;
    selected.push(conv);
  }

  return selected;
}

export function getLatestReadWatermark(
  conversation: Pick<MarketplaceConversation, 'lastMessageAt'> &
    Partial<Pick<MarketplaceConversation, 'buyerUid' | 'sellerUid'>> | null | undefined,
  messages: readonly (Pick<ClientMarketplaceMessage, 'createdAt' | 'recipientUid' | 'optimistic'> & {
    senderUid?: string;
  })[],
  viewerUid: string,
  isAuthorizedStoreOwner = false
): string {
  let latestMs = parseTimestampMs(conversation?.lastMessageAt);
  let latestIso = conversation?.lastMessageAt ?? null;
  const isStoreViewer =
    conversation?.buyerUid && conversation?.sellerUid
      ? isStoreSideViewer(
          { buyerUid: conversation.buyerUid, sellerUid: conversation.sellerUid },
          viewerUid,
          isAuthorizedStoreOwner
        )
      : false;

  for (const msg of messages) {
    if (msg.optimistic) continue;
    const isIncoming =
      msg.recipientUid === viewerUid ||
      (isStoreViewer && Boolean(conversation?.buyerUid) && msg.senderUid === conversation?.buyerUid);
    if (!isIncoming) continue;
    const ms = parseTimestampMs(msg.createdAt);
    if (ms >= latestMs && msg.createdAt) {
      latestMs = ms;
      latestIso = msg.createdAt;
    }
  }

  return latestIso ?? new Date().toISOString();
}

export function sortMessagesAsc(
  messages: readonly ClientMarketplaceMessage[]
): ClientMarketplaceMessage[] {
  return [...messages].sort((a, b) => {
    const diff = parseTimestampMs(a.createdAt) - parseTimestampMs(b.createdAt);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

export function mergeMarketplaceMessages(
  localMessages: readonly ClientMarketplaceMessage[],
  serverMessages: readonly MarketplaceMessage[],
  options?: { preserveCommittedOutsidePage?: boolean }
): ClientMarketplaceMessage[] {
  const byClientId = new Map<string, ClientMarketplaceMessage>();
  const byId = new Map<string, ClientMarketplaceMessage>();

  if (options?.preserveCommittedOutsidePage) {
    for (const local of localMessages) {
      if (local.optimistic || local.deliveryState === 'sending' || local.deliveryState === 'failed') {
        continue;
      }
      byId.set(local.id, local);
      if (local.clientMessageId) {
        byClientId.set(local.clientMessageId, local);
      }
    }
  }

  for (const server of serverMessages) {
    const existing =
      byId.get(server.id) ??
      (server.clientMessageId ? byClientId.get(server.clientMessageId) : undefined);

    const normalized: ClientMarketplaceMessage = existing
      ? {
          ...existing,
          ...server,
          deliveryState: pickMonotonicMessageDeliveryState(
            existing.deliveryState,
            server.deliveryState
          ),
          deliveredAt: server.deliveredAt ?? existing.deliveredAt,
          readAt: server.readAt ?? existing.readAt,
          optimistic: false,
          sendError: null,
        }
      : {
          ...server,
          deliveryState: server.deliveryState,
          optimistic: false,
          sendError: null,
        };

    byId.set(server.id, normalized);
    if (server.clientMessageId) {
      byClientId.set(server.clientMessageId, normalized);
    }
  }

  for (const local of localMessages) {
    if (!local.optimistic && local.deliveryState !== 'sending' && local.deliveryState !== 'failed') {
      continue;
    }
    const committedByClient = local.clientMessageId ? byClientId.get(local.clientMessageId) : undefined;
    const committedById = byId.get(local.id);
    if (committedByClient || committedById) {
      continue;
    }
    byId.set(local.id, local);
  }

  return sortMessagesAsc(Array.from(byId.values()));
}

export function upsertMarketplaceMessage(
  messages: readonly ClientMarketplaceMessage[],
  incoming: MarketplaceMessage | ClientMarketplaceMessage
): ClientMarketplaceMessage[] {
  const nextIncoming: ClientMarketplaceMessage = {
    ...incoming,
    optimistic: 'optimistic' in incoming ? incoming.optimistic : false,
    sendError: 'sendError' in incoming ? (incoming.sendError ?? null) : null,
  };

  let replaced = false;
  const updated = messages.map((existing) => {
    const matchesId = existing.id === nextIncoming.id;
    const matchesClientId =
      Boolean(existing.clientMessageId) &&
      existing.clientMessageId === nextIncoming.clientMessageId;
    if (!matchesId && !matchesClientId) {
      return existing;
    }
    replaced = true;
    return {
      ...existing,
      ...nextIncoming,
      deliveryState: pickMonotonicMessageDeliveryState(
        existing.deliveryState,
        nextIncoming.deliveryState
      ),
      readAt: nextIncoming.readAt ?? existing.readAt,
      deliveredAt: nextIncoming.deliveredAt ?? existing.deliveredAt,
      optimistic: Boolean(nextIncoming.optimistic),
      sendError: nextIncoming.sendError ?? null,
    };
  });

  const combined = replaced ? updated : [...updated, nextIncoming];
  return sortMessagesAsc(combined);
}

export type ConversationMessageStreamViewState =
  | 'loading'
  | 'error'
  | 'empty'
  | 'messages';

export function isValidConversationUuid(value: string | null | undefined): boolean {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function deriveConversationMessageStreamState(params: {
  messageCount: number;
  loading: boolean;
  loaded: boolean;
  error: string | null;
}): ConversationMessageStreamViewState {
  const { messageCount, loading, loaded, error } = params;
  if (messageCount > 0) return 'messages';
  if (loading) return 'loading';
  if (error) return 'error';
  if (loaded) return 'empty';
  return 'loading';
}

export interface ConversationMessageLoadRunnerDeps {
  getIdentityUid(): string | null;
  getAuthGeneration(): number;
  isLoaded(conversationId: string): boolean;
  fetchPage(conversationId: string): Promise<MessageHistoryPage>;
  recoverAuth(reason: string): Promise<boolean>;
  onStart(conversationId: string): void;
  onSuccess(conversationId: string, page: MessageHistoryPage, forced: boolean): void;
  onError(conversationId: string, errorMessage: string): void;
  onClearLoading(conversationId: string): void;
}

/**
 * Coordinates per-conversation message loading across forced refreshes,
 * deduplicated in-flight fetches, auth recovery retries, stale-request
 * cancellation, and guaranteed loading-state cleanup in `finally`.
 */
export function createConversationMessageLoadRunner(
  deps: ConversationMessageLoadRunnerDeps
) {
  let seq = 0;
  const activeReqByConv = new Map<string, number>();
  const inFlightPromiseByConv = new Map<
    string,
    { gen: number; reqId: number; promise: Promise<void> }
  >();

  return {
    reset() {
      activeReqByConv.clear();
      inFlightPromiseByConv.clear();
    },

    async load(
      rawConversationId: string,
      options?: { force?: boolean }
    ): Promise<void> {
      const conversationId = rawConversationId.trim();
      const uid = deps.getIdentityUid();
      const gen = deps.getAuthGeneration();
      if (!uid || !conversationId) return;

      if (!isValidConversationUuid(conversationId)) {
        deps.onError(conversationId, 'Invalid conversation ID.');
        deps.onClearLoading(conversationId);
        return;
      }

      const forced = Boolean(options?.force);
      if (!forced && deps.isLoaded(conversationId)) {
        return;
      }

      const existingInFlight = inFlightPromiseByConv.get(conversationId);
      if (!forced && existingInFlight && existingInFlight.gen === gen) {
        return existingInFlight.promise;
      }

      const reqId = ++seq;
      activeReqByConv.set(conversationId, reqId);
      deps.onStart(conversationId);

      const isStale = () =>
        deps.getAuthGeneration() !== gen ||
        deps.getIdentityUid() !== uid ||
        activeReqByConv.get(conversationId) !== reqId;

      const promise = (async () => {
        try {
          let page: MessageHistoryPage;
          try {
            page = await deps.fetchPage(conversationId);
          } catch (firstErr) {
            if (isStale()) return;
            if (isMessagingAuthError(firstErr)) {
              const recovered = await deps.recoverAuth('load_messages_auth_error');
              if (isStale()) return;
              if (recovered) {
                page = await deps.fetchPage(conversationId);
              } else {
                throw firstErr;
              }
            } else {
              throw firstErr;
            }
          }

          if (isStale()) return;
          deps.onSuccess(conversationId, page, forced);
        } catch (err) {
          if (isStale()) return;
          const message =
            err instanceof Error && err.message.trim()
              ? err.message.trim()
              : 'Unable to load messages for this conversation.';
          deps.onError(conversationId, message);
        } finally {
          const tracked = inFlightPromiseByConv.get(conversationId);
          if (tracked && tracked.reqId === reqId) {
            inFlightPromiseByConv.delete(conversationId);
          }
          const latestReqId = activeReqByConv.get(conversationId);
          if (latestReqId === undefined || latestReqId === reqId) {
            if (latestReqId === reqId) {
              activeReqByConv.delete(conversationId);
            }
            deps.onClearLoading(conversationId);
          }
        }
      })();

      inFlightPromiseByConv.set(conversationId, { gen, reqId, promise });
      return promise;
    },
  };
}

export type FirebaseMessagingIdentity = Pick<User, 'uid'>;

export interface SupabaseMessagingBackend {
  listConversations(
    viewerUid: string,
    limit: number,
    options?: { isAuthorizedStoreOwner?: boolean }
  ): Promise<DbMarketplaceConversationRow[]>;
  listMessagesPage(
    conversationId: string,
    options: { limit: number; before?: MessageHistoryCursor | null }
  ): Promise<DbMarketplaceMessageRow[]>;
  getOrCreateConversation(listingId: string): Promise<DbMarketplaceConversationRow>;
  insertMessage(input: {
    conversationId: string;
    senderUid: string;
    body: string;
    clientMessageId: string;
    attachmentKey?: string | null;
    attachmentMime?: string | null;
    attachmentSizeBytes?: number | null;
  }): Promise<DbMarketplaceMessageRow>;
  findMessageByClientId(
    conversationId: string,
    senderUid: string,
    clientMessageId: string
  ): Promise<DbMarketplaceMessageRow | null>;
  ackDelivered(conversationId: string): Promise<number>;
  markConversationRead(conversationId: string): Promise<number>;
  getUnreadCount(): Promise<number>;
}

export interface SupabaseMessagingServiceDependencies {
  getCurrentUser(): FirebaseMessagingIdentity | null;
  getAccessToken?: () => Promise<string | null>;
  backend: SupabaseMessagingBackend;
}

export function createSupabaseMessagingService(
  dependencies: SupabaseMessagingServiceDependencies
) {
  function requireSignedInUser(): FirebaseMessagingIdentity {
    const user = dependencies.getCurrentUser();
    if (!user?.uid?.trim()) {
      throw new MessagingClientError(
        401,
        'auth_required',
        'Sign in with your THRIFTED account to send or read messages.'
      );
    }
    return { uid: user.uid.trim() };
  }

  async function requireAuthenticatedSession(): Promise<FirebaseMessagingIdentity> {
    const user = requireSignedInUser();
    if (dependencies.getAccessToken) {
      let token: string | null = null;
      try {
        token = await dependencies.getAccessToken();
      } catch {
        token = null;
      }
      if (!token || !token.trim()) {
        throw new MessagingClientError(
          401,
          'auth_token_unavailable',
          'Your messaging session expired or is still connecting. Please retry.'
        );
      }
    }
    return user;
  }

  return {
    async fetchConversations(
      limit = 100,
      options?: { isAuthorizedStoreOwner?: boolean }
    ): Promise<MarketplaceConversation[]> {
      const user = await requireAuthenticatedSession();
      const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 200);
      const reqId = nextMessagingRequestId();

      try {
        const rows = options?.isAuthorizedStoreOwner
          ? await dependencies.backend.listConversations(user.uid, safeLimit, {
              isAuthorizedStoreOwner: true,
            })
          : await dependencies.backend.listConversations(user.uid, safeLimit);
        const mapped = sortConversationsDesc(rows.map((row) => mapDbConversationToApp(row)));
        logMessagingDiagnostic('supabase.inbox.fetched', {
          reqId,
          accountTag: maskUserId(user.uid),
          count: mapped.length,
        });
        return mapped;
      } catch (error) {
        const normalized = normalizeMessagingError(error, 'Could not load conversations.');
        logMessagingDiagnostic('supabase.inbox.fetch_failed', {
          reqId,
          status: normalized.status,
          code: normalized.code,
        });
        throw normalized;
      }
    },

    async fetchMessagesPage(
      conversationId: string,
      options?: { limit?: number; before?: MessageHistoryCursor | null }
    ): Promise<MessageHistoryPage> {
      await requireAuthenticatedSession();
      const cleanConversationId = conversationId.trim();
      if (!UUID_REGEX.test(cleanConversationId)) {
        throw new MessagingClientError(400, 'invalid_conversation_id', 'Invalid conversation ID.');
      }

      const limit = Math.min(
        Math.max(Math.trunc(options?.limit ?? DEFAULT_PAGE_LIMIT), 1),
        MAX_PAGE_LIMIT
      );
      const before = options?.before ?? null;
      if (
        before &&
        (!UUID_REGEX.test(before.id) || Number.isNaN(Date.parse(before.createdAt)))
      ) {
        throw new MessagingClientError(400, 'invalid_cursor', 'Invalid message pagination cursor.');
      }

      try {
        // Backend queries limit + 1 rows in descending (created_at, id) order.
        const descRows = await dependencies.backend.listMessagesPage(cleanConversationId, {
          limit: limit + 1,
          before,
        });
        const hasMore = descRows.length > limit;
        const pageRowsDesc = hasMore ? descRows.slice(0, limit) : descRows;
        const messages = pageRowsDesc.reverse().map(mapDbMessageToApp);
        const oldest = messages[0] ?? null;

        return {
          messages,
          hasMore,
          oldestCursor: oldest
            ? {
                createdAt: oldest.createdAt,
                id: oldest.id,
              }
            : null,
        };
      } catch (error) {
        throw normalizeMessagingError(error, 'Could not load conversation messages.');
      }
    },

    async openOrGetConversation(params: {
      listingId: string;
      listingTitleHint?: string | null;
    }): Promise<MarketplaceConversation> {
      await requireAuthenticatedSession();
      const listingId = params.listingId.trim();
      if (!UUID_REGEX.test(listingId)) {
        throw new MessagingClientError(
          400,
          'invalid_listing_id',
          'Direct messaging is only available on live catalog listings.'
        );
      }

      try {
        const row = await measureRealtimeMutation('messaging.openConversation', async () =>
          dependencies.backend.getOrCreateConversation(listingId)
        );
        if (!row || typeof row.id !== 'string' || !UUID_REGEX.test(row.id)) {
          throw new MessagingClientError(
            500,
            'invalid_conversation_response',
            'Unable to open this conversation right now.'
          );
        }
        return hydrateConversationListingSnapshot(
          mapDbConversationToApp(row),
          params.listingTitleHint
        );
      } catch (error) {
        throw normalizeMessagingError(error, 'Unable to open this conversation right now.');
      }
    },

    async sendMessage(params: {
      conversationId: string;
      body: string;
      clientMessageId?: string;
      attachment?: {
        key: string;
        mime: MediaImageMimeType;
        sizeBytes: number;
      } | null;
    }): Promise<SendMarketplaceMessageResult> {
      const user = await requireAuthenticatedSession();
      const conversationId = params.conversationId.trim();
      if (!UUID_REGEX.test(conversationId)) {
        throw new MessagingClientError(400, 'invalid_conversation_id', 'Invalid conversation ID.');
      }

      const trimmedBody = params.body.trim();
      const attachment = params.attachment ?? null;

      if (!trimmedBody && !attachment) {
        throw new MessagingClientError(
          400,
          'empty_message',
          'Type a message or attach an image before sending.'
        );
      }
      if (trimmedBody.length > MAX_MESSAGE_BODY_LENGTH) {
        throw new MessagingClientError(
          400,
          'message_too_long',
          `Messages must be ${MAX_MESSAGE_BODY_LENGTH} characters or fewer.`
        );
      }

      let normalizedAttachment: {
        key: string;
        mime: MediaImageMimeType;
        sizeBytes: number;
      } | null = null;
      if (attachment) {
        const cleanKey = attachment.key.trim();
        if (!isValidR2MediaKey(cleanKey, 'messages', user.uid)) {
          throw new MessagingClientError(
            400,
            'invalid_attachment_key',
            'Attachment key failed ownership or path validation.'
          );
        }
        const keyConversationId = extractConversationIdFromMessageKey(cleanKey);
        if (!keyConversationId || keyConversationId !== conversationId.toLowerCase()) {
          throw new MessagingClientError(
            403,
            'cross_conversation_access_denied',
            'Attachment does not belong to this conversation.'
          );
        }
        const normalizedMime = normalizeMediaMime(attachment.mime);
        if (!normalizedMime) {
          throw new MessagingClientError(
            400,
            'unsupported_attachment_type',
            'Chat attachments must be JPEG, PNG, or WebP images.'
          );
        }
        if (
          !Number.isInteger(attachment.sizeBytes) ||
          attachment.sizeBytes <= 0 ||
          attachment.sizeBytes > MAX_MEDIA_UPLOAD_BYTES
        ) {
          throw new MessagingClientError(
            400,
            'invalid_attachment_size',
            'Chat attachments must be under 5 MiB.'
          );
        }
        normalizedAttachment = {
          key: cleanKey,
          mime: normalizedMime,
          sizeBytes: attachment.sizeBytes,
        };
      }

      const clientMessageId =
        params.clientMessageId?.trim() || generateClientMessageId();

      try {
        const row = await measureRealtimeMutation('messaging.sendMessage', async () =>
          dependencies.backend.insertMessage({
            conversationId,
            senderUid: user.uid,
            body: trimmedBody,
            clientMessageId,
            attachmentKey: normalizedAttachment?.key ?? null,
            attachmentMime: normalizedAttachment?.mime ?? null,
            attachmentSizeBytes: normalizedAttachment?.sizeBytes ?? null,
          })
        );
        return {
          message: mapDbMessageToApp(row),
          deduplicated: false,
        };
      } catch (error) {
        const normalized = normalizeMessagingError(error, 'Could not send message.');
        if (normalized.code === '23505') {
          const existing = await dependencies.backend.findMessageByClientId(
            conversationId,
            user.uid,
            clientMessageId
          );
          if (existing) {
            return {
              message: mapDbMessageToApp(existing),
              deduplicated: true,
            };
          }
        }
        throw normalized;
      }
    },

    async ackDelivered(conversationId: string): Promise<{ updatedCount: number }> {
      await requireAuthenticatedSession();
      const cleanConversationId = conversationId.trim();
      if (!UUID_REGEX.test(cleanConversationId)) {
        throw new MessagingClientError(400, 'invalid_conversation_id', 'Invalid conversation ID.');
      }
      try {
        const updatedCount = await dependencies.backend.ackDelivered(cleanConversationId);
        return { updatedCount: Math.max(0, Number(updatedCount) || 0) };
      } catch (error) {
        throw normalizeMessagingError(error, 'Could not acknowledge message delivery.');
      }
    },

    async markConversationRead(conversationId: string): Promise<{ markedCount: number }> {
      await requireAuthenticatedSession();
      const cleanConversationId = conversationId.trim();
      if (!UUID_REGEX.test(cleanConversationId)) {
        throw new MessagingClientError(400, 'invalid_conversation_id', 'Invalid conversation ID.');
      }
      try {
        const markedCount = await measureRealtimeMutation('messaging.markRead', async () =>
          dependencies.backend.markConversationRead(cleanConversationId)
        );
        return { markedCount: Math.max(0, Number(markedCount) || 0) };
      } catch (error) {
        throw normalizeMessagingError(error, 'Could not mark messages as read.');
      }
    },

    async fetchUnreadCount(): Promise<number> {
      await requireAuthenticatedSession();
      try {
        const count = await dependencies.backend.getUnreadCount();
        return Math.max(0, Number(count) || 0);
      } catch (error) {
        throw normalizeMessagingError(error, 'Could not load unread message count.');
      }
    },
  };
}

let defaultMessagingService:
  | ReturnType<typeof createSupabaseMessagingService>
  | undefined;

export function getSupabaseMessagingService() {
  if (defaultMessagingService) return defaultMessagingService;

  defaultMessagingService = createSupabaseMessagingService({
    getCurrentUser: () => getFirebaseAuth().currentUser,
    getAccessToken: async () => {
      const currentUser = getFirebaseAuth().currentUser;
      if (!currentUser) return null;
      return currentUser.getIdToken(false);
    },
    backend: {
      async listConversations(viewerUid, limit, options) {
        let query = getSupabaseClient()
          .from('marketplace_conversations')
          .select('*');

        if (!options?.isAuthorizedStoreOwner) {
          const quotedUid = quotePostgrestFilterValue(viewerUid);
          query = query.or(`buyer_uid.eq.${quotedUid},seller_uid.eq.${quotedUid}`);
        }

        const { data, error } = await query
          .order('last_message_at', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(limit);

        if (error) throw error;
        return (data ?? []) as DbMarketplaceConversationRow[];
      },

      async listMessagesPage(conversationId, { limit, before }) {
        realtimeDiagnostics.recordTargetedFetch('messaging.messagesPage');
        let query = getSupabaseClient()
          .from('marketplace_messages')
          .select('*')
          .eq('conversation_id', conversationId);

        if (before) {
          const safeIso = new Date(before.createdAt).toISOString();
          query = query.or(
            `created_at.lt.${safeIso},and(created_at.eq.${safeIso},id.lt.${before.id})`
          );
        }

        const { data, error } = await query
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(limit);

        if (error) throw error;
        return (data ?? []) as DbMarketplaceMessageRow[];
      },

      async getOrCreateConversation(listingId) {
        const { data, error } = await getSupabaseClient().rpc(
          'get_or_create_marketplace_conversation',
          { p_listing_id: listingId }
        );
        if (error) throw error;
        const row = Array.isArray(data) ? data[0] : data;
        return row as DbMarketplaceConversationRow;
      },

      async insertMessage({
        conversationId,
        senderUid,
        body,
        clientMessageId,
        attachmentKey,
        attachmentMime,
        attachmentSizeBytes,
      }) {
        const { data, error } = await getSupabaseClient()
          .from('marketplace_messages')
          .insert({
            conversation_id: conversationId,
            sender_uid: senderUid,
            body,
            client_message_id: clientMessageId,
            attachment_key: attachmentKey ?? null,
            attachment_url: null,
            attachment_mime: attachmentMime ?? null,
            attachment_size_bytes: attachmentSizeBytes ?? null,
          })
          .select('*')
          .single();

        if (error) throw error;
        return data as DbMarketplaceMessageRow;
      },

      async findMessageByClientId(conversationId, senderUid, clientMessageId) {
        const { data, error } = await getSupabaseClient()
          .from('marketplace_messages')
          .select('*')
          .eq('conversation_id', conversationId)
          .eq('sender_uid', senderUid)
          .eq('client_message_id', clientMessageId)
          .maybeSingle();

        if (error) throw error;
        return (data as DbMarketplaceMessageRow | null) ?? null;
      },

      async ackDelivered(conversationId) {
        const { data, error } = await getSupabaseClient().rpc(
          'ack_marketplace_messages_delivered',
          { p_conversation_id: conversationId }
        );
        if (error) throw error;
        return typeof data === 'number' ? data : 0;
      },

      async markConversationRead(conversationId) {
        const { data, error } = await getSupabaseClient().rpc(
          'mark_marketplace_messages_read',
          { p_conversation_id: conversationId }
        );
        if (error) throw error;
        return typeof data === 'number' ? data : 0;
      },

      async getUnreadCount() {
        const { data, error } = await getSupabaseClient().rpc(
          'get_unread_marketplace_message_count'
        );
        if (error) throw error;
        return typeof data === 'number' ? data : 0;
      },
    },
  });

  return defaultMessagingService;
}

export type SupabaseMessagingRealtimeEventType = 'INSERT' | 'UPDATE';

export interface SupabaseMessagingRealtimeHandlers {
  uid: string;
  isAuthorizedStoreOwner?: boolean;
  getIdToken: () => Promise<string | null>;
  onConversationChange: (
    eventType: SupabaseMessagingRealtimeEventType,
    row: MarketplaceConversation
  ) => void;
  onMessageChange: (
    eventType: SupabaseMessagingRealtimeEventType,
    row: MarketplaceMessage
  ) => void;
  onStatusChange?: (status: RealtimeSubscriptionStatus) => void;
  onError?: (error: Error) => void;
}

export interface SupabaseMessagingSubscriptionHandle {
  updateAuthToken: (token: string | null) => Promise<void>;
  unsubscribe: () => Promise<void>;
}

/**
 * Single session-scoped Supabase Realtime subscription listening to Postgres
 * changes for the signed-in Firebase user across `marketplace_conversations`
 * and `marketplace_messages` without per-conversation or per-message sockets.
 */
export function createSupabaseMessagingSubscriber(client: RealtimeClientLike) {
  return function subscribeToMessaging(
    handlers: SupabaseMessagingRealtimeHandlers
  ): SupabaseMessagingSubscriptionHandle {
    const cleanUid = handlers.uid.trim();
    if (!cleanUid) {
      return {
        updateAuthToken: async () => {},
        unsubscribe: async () => {},
      };
    }

    let disposed = false;
    let activeChannel: RealtimeChannelLike | null = null;

    const isAuthorizedStoreOwner = Boolean(handlers.isAuthorizedStoreOwner);

    const handleConversationPayload = (payload: {
      eventType: string;
      new?: Record<string, unknown>;
    }) => {
      if (disposed) return;
      if (
        (payload.eventType !== 'INSERT' && payload.eventType !== 'UPDATE') ||
        !payload.new
      ) {
        return;
      }

      const row = payload.new as unknown as DbMarketplaceConversationRow;
      if (typeof row.id !== 'string' || !UUID_REGEX.test(row.id)) return;
      if (
        !isAuthorizedStoreOwner &&
        row.buyer_uid !== cleanUid &&
        row.seller_uid !== cleanUid
      ) {
        return;
      }

      realtimeDiagnostics.recordEventReceived(
        'messaging',
        row.last_message_at ?? row.updated_at ?? row.created_at
      );
      handlers.onConversationChange(payload.eventType, mapDbConversationToApp(row));
    };

    const handleMessagePayload = (payload: {
      eventType: string;
      new?: Record<string, unknown>;
    }) => {
      if (disposed) return;
      if (
        (payload.eventType !== 'INSERT' && payload.eventType !== 'UPDATE') ||
        !payload.new
      ) {
        return;
      }

      const row = payload.new as unknown as DbMarketplaceMessageRow;
      if (typeof row.id !== 'string' || !UUID_REGEX.test(row.id)) return;
      if (
        !isAuthorizedStoreOwner &&
        row.sender_uid !== cleanUid &&
        row.recipient_uid !== cleanUid
      ) {
        return;
      }

      realtimeDiagnostics.recordEventReceived(
        'messaging',
        row.read_at ?? row.delivered_at ?? row.created_at
      );
      handlers.onMessageChange(payload.eventType, mapDbMessageToApp(row));
    };

    void (async () => {
      try {
        const token = await handlers.getIdToken();
        if (disposed) return;
        await client.realtime.setAuth(token);
        if (disposed) return;

        const baseChannel = client.channel(`messaging:${cleanUid}`);
        const subscribedChannel = isAuthorizedStoreOwner
          ? baseChannel
              .on(
                'postgres_changes',
                {
                  event: '*',
                  schema: 'public',
                  table: 'marketplace_conversations',
                },
                handleConversationPayload
              )
              .on(
                'postgres_changes',
                {
                  event: '*',
                  schema: 'public',
                  table: 'marketplace_messages',
                },
                handleMessagePayload
              )
          : baseChannel
              .on(
                'postgres_changes',
                {
                  event: '*',
                  schema: 'public',
                  table: 'marketplace_conversations',
                  filter: `buyer_uid=eq.${cleanUid}`,
                },
                handleConversationPayload
              )
              .on(
                'postgres_changes',
                {
                  event: '*',
                  schema: 'public',
                  table: 'marketplace_conversations',
                  filter: `seller_uid=eq.${cleanUid}`,
                },
                handleConversationPayload
              )
              .on(
                'postgres_changes',
                {
                  event: '*',
                  schema: 'public',
                  table: 'marketplace_messages',
                  filter: `recipient_uid=eq.${cleanUid}`,
                },
                handleMessagePayload
              )
              .on(
                'postgres_changes',
                {
                  event: '*',
                  schema: 'public',
                  table: 'marketplace_messages',
                  filter: `sender_uid=eq.${cleanUid}`,
                },
                handleMessagePayload
              );

        const channel = subscribedChannel.subscribe((status, err) => {
          if (disposed) return;
          if (
            status === 'SUBSCRIBED' ||
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED'
          ) {
            realtimeDiagnostics.recordSubscriptionStatus('messaging', status);
            handlers.onStatusChange?.(status);
          }
          if (err) {
            handlers.onError?.(err);
          }
        });

        if (disposed) {
          await client.removeChannel(channel);
          return;
        }
        activeChannel = channel;
      } catch (err) {
        if (!disposed) {
          realtimeDiagnostics.recordSubscriptionStatus('messaging', 'CHANNEL_ERROR');
          handlers.onStatusChange?.('CHANNEL_ERROR');
          handlers.onError?.(
            err instanceof Error ? err : new Error('Supabase Messaging Realtime unavailable')
          );
        }
      }
    })();

    return {
      updateAuthToken: async (token) => {
        if (disposed) return;
        await client.realtime.setAuth(token);
      },
      unsubscribe: async () => {
        disposed = true;
        const channelToRemove = activeChannel;
        activeChannel = null;
        if (channelToRemove) {
          await client.removeChannel(channelToRemove);
        }
      },
    };
  };
}

export function subscribeToSupabaseMessaging(
  handlers: SupabaseMessagingRealtimeHandlers
): SupabaseMessagingSubscriptionHandle {
  try {
    const client = getSupabaseClient();
    const subscribe = createSupabaseMessagingSubscriber(
      client as unknown as RealtimeClientLike
    );
    return subscribe(handlers);
  } catch (err) {
    handlers.onError?.(
      err instanceof Error ? err : new Error('Supabase Messaging Realtime unavailable')
    );
    return {
      updateAuthToken: async () => {},
      unsubscribe: async () => {},
    };
  }
}

/**
 * Resolves public `seller_profiles` metadata from Supabase for seller UIDs present
 * in conversations when they aren't already in the loaded catalog sellers list.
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
 * Resolves listing details and primary image URLs from Supabase for
 * conversation `listingId`s not already present in the loaded catalog.
 */
export async function fetchPublicListingsByIds(
  listingIds: readonly string[],
  deps?: FetchPublicListingsDeps
): Promise<Map<string, Product>> {
  const validIds = Array.from(
    new Set(listingIds.map((id) => id.trim()).filter((id) => UUID_REGEX.test(id)))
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

    const allPaths = rows.flatMap((r) =>
      (r.listing_images ?? []).map((img) => img.storage_path)
    );
    const signedMap = await resolveProductImageUrls(
      allPaths,
      deps?.signUrls ?? signProductImageUrls
    );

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
    // Fail safely when Supabase is unavailable or unconfigured
  }

  return result;
}
