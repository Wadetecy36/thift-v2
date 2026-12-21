import { Channel, ExecutionMethod, Query } from 'appwrite';
import type { Tables } from '../../types/database.types';
import type { GarmentArtSpec, GhanaLocation, Product, Seller } from '../../types/marketplace';
import { getSupabaseClient } from '../supabase/client';
import { mapPublicListingToProduct } from '../supabase/inventory';
import { signProductImageUrls } from '../supabase/storage';
import { getAppwriteServices, type AppwriteConfig } from './client';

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
      const [asBuyer, asSeller] = await Promise.all([
        deps.tablesDB.listRows<ConversationRecord>({
          databaseId: deps.config.databaseId,
          tableId: deps.config.conversationsTableId,
          queries: [
            Query.equal('buyerAppwriteId', appwriteUserId),
            Query.orderDesc('lastMessageAt'),
            Query.limit(100),
          ],
        }),
        deps.tablesDB.listRows<ConversationRecord>({
          databaseId: deps.config.databaseId,
          tableId: deps.config.conversationsTableId,
          queries: [
            Query.equal('sellerAppwriteId', appwriteUserId),
            Query.orderDesc('lastMessageAt'),
            Query.limit(100),
          ],
        }),
      ]);

      const merged = new Map<string, ConversationRecord>();
      for (const row of [...asBuyer.rows, ...asSeller.rows]) {
        merged.set(row.$id, row);
      }
      return sortConversationsDesc(Array.from(merged.values()));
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

export function subscribeToAppwriteMessaging(handlers: {
  onConversationChange: (eventType: 'create' | 'update' | 'delete', row: ConversationRecord) => void;
  onMessageChange: (eventType: 'create' | 'update' | 'delete', row: MessageRecord) => void;
  onError?: () => void;
}): () => Promise<void> {
  let disposed = false;
  let subscriptionPromise: Promise<{ unsubscribe: () => Promise<void> }> | null = null;

  try {
    const services = getAppwriteServices();
    const convChannel = Channel.tablesdb(services.config.databaseId)
      .table(services.config.conversationsTableId)
      .row();
    const msgChannel = Channel.tablesdb(services.config.databaseId)
      .table(services.config.messagesTableId)
      .row();

    subscriptionPromise = services.realtime.subscribe<Record<string, unknown>>(
      [convChannel, msgChannel],
      (event) => {
        if (disposed || !event.payload) return;
        const events = event.events ?? [];
        const isDelete = events.some((e) => e.endsWith('.delete'));
        const isCreate = events.some((e) => e.endsWith('.create'));
        const eventType: 'create' | 'update' | 'delete' = isDelete
          ? 'delete'
          : isCreate
            ? 'create'
            : 'update';

        const payload = event.payload;
        if (
          typeof payload.$id === 'string' &&
          typeof payload.conversationKey === 'string' &&
          typeof payload.buyerAppwriteId === 'string'
        ) {
          handlers.onConversationChange(eventType, payload as unknown as ConversationRecord);
          return;
        }
        if (
          typeof payload.$id === 'string' &&
          typeof payload.conversationId === 'string' &&
          typeof payload.senderAppwriteId === 'string'
        ) {
          handlers.onMessageChange(eventType, payload as unknown as MessageRecord);
        }
      }
    );

    void subscriptionPromise.catch(() => {
      if (!disposed) handlers.onError?.();
    });
  } catch {
    handlers.onError?.();
  }

  return async () => {
    disposed = true;
    if (!subscriptionPromise) return;
    try {
      const sub = await subscriptionPromise;
      await sub.unsubscribe();
    } catch {
      // Ignore WebSocket teardown errors
    }
  };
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
