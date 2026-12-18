import type { MessageDeliveryState, SellerChatMessage } from '../../types/marketplace';
import type { RealtimeSubscriptionStatus } from '../supabase/notifications';
import { realtimeDiagnostics } from './diagnostics';

/**
 * Architectural Evaluation: Broadcast vs PostgreSQL Changes
 * ---------------------------------------------------------------------------
 * - Postgres Changes (durable, RLS-authorized, recoverable from DB):
 *   Use for business-critical mutations — offers, offer_events, notifications,
 *   orders, and listing stock/availability changes. If a websocket frame is
 *   missed, state is always recoverable from PostgreSQL on reconnect.
 *
 * - Supabase Broadcast (ephemeral, low-latency, zero DB write amplification):
 *   Use strictly for transient UX signals that are safe to drop — typing
 *   indicators, presence pings, and lightweight "new message available" nudges.
 *   Never transmit private customer PII (addresses, phone numbers) or trust a
 *   Broadcast frame as authoritative state without database reconciliation.
 */
export const REALTIME_TRANSPORT_DECISIONS = {
  offers: 'postgres_changes',
  notifications: 'postgres_changes',
  orders: 'postgres_changes',
  listings: 'postgres_changes',
  messagingDurableMessages: 'postgres_changes',
  messagingTypingAndPresence: 'broadcast',
} as const;

export interface MessagingBackendCapability {
  mode: 'local-demo' | 'supabase-direct';
  /** True only when messages are persisted in a Firebase-UID-scoped Supabase table. */
  supportsRemoteDeliveryReceipts: boolean;
  /** True only when Broadcast typing indicators are active on an authenticated channel. */
  supportsTypingBroadcast: boolean;
  reason: string;
}

/**
 * Honest capability descriptor for THRIFTED's current messaging backend.
 * `public.conversation_messages` is currently an external-channel/WhatsApp schema
 * (`customer_jid`, `sender_jid`) without Firebase UID participant columns, so
 * buyer/seller chat remains local-demo until a dedicated Firebase-UID migration lands.
 */
export const CURRENT_MESSAGING_CAPABILITY: MessagingBackendCapability = {
  mode: 'local-demo',
  supportsRemoteDeliveryReceipts: false,
  supportsTypingBroadcast: false,
  reason:
    'Buyer-seller messaging currently runs in local browser storage. Dedicated Firebase-UID-backed messaging tables and RLS policies are required before enabling cross-device delivery guarantees.',
};

export interface RealtimeConversationMessage {
  id: string;
  conversationId: string;
  senderUid: string;
  recipientUid: string;
  body: string;
  deliveryState: MessageDeliveryState;
  createdAt: string;
  deliveredAt?: string;
  readAt?: string;
  clientTempId?: string;
}

export type EphemeralConversationEvent =
  | { type: 'typing'; senderUid: string; isTyping: boolean; sentAt: string }
  | { type: 'read_receipt'; readerUid: string; lastReadMessageId: string; readAt: string }
  | { type: 'sync_hint'; messageId: string; sentAt: string };

export interface BroadcastChannelLike {
  on(
    type: 'broadcast',
    filter: { event: string },
    callback: (payload: { payload?: Record<string, unknown> }) => void
  ): BroadcastChannelLike;
  send(message: {
    type: 'broadcast';
    event: string;
    payload: Record<string, unknown>;
  }): Promise<unknown> | unknown;
  subscribe(callback?: (status: string, err?: Error) => void): BroadcastChannelLike;
}

export interface BroadcastClientLike {
  realtime: {
    setAuth(token: string | null): Promise<void> | void;
  };
  channel(name: string, config?: { config?: { broadcast?: { self?: boolean } } }): BroadcastChannelLike;
  removeChannel(channel: BroadcastChannelLike): Promise<unknown> | unknown;
}

/**
 * Idempotently inserts or updates a chat message while preserving monotonic
 * delivery state progression (`sending` -> `sent` -> `delivered` -> `read`).
 */
const DELIVERY_STATE_RANK: Record<MessageDeliveryState, number> = {
  failed: 0,
  sending: 1,
  sent: 2,
  delivered: 3,
  read: 4,
};

export function pickMonotonicDeliveryState(
  current: MessageDeliveryState | undefined,
  incoming: MessageDeliveryState | undefined
): MessageDeliveryState | undefined {
  if (!current) return incoming;
  if (!incoming) return current;
  if (incoming === 'failed') {
    return current === 'sending' ? 'failed' : current;
  }
  return DELIVERY_STATE_RANK[incoming] >= DELIVERY_STATE_RANK[current]
    ? incoming
    : current;
}

export function upsertChatMessage(
  messages: readonly SellerChatMessage[],
  incoming: SellerChatMessage,
  options?: { replaceTempId?: string }
): SellerChatMessage[] {
  const matchTempId = options?.replaceTempId;
  let found = false;

  const updated = messages.map((existing) => {
    if (existing.id === incoming.id || (matchTempId && existing.id === matchTempId)) {
      found = true;
      return {
        ...existing,
        ...incoming,
        read: Boolean(existing.read || incoming.read),
        deliveryState: pickMonotonicDeliveryState(existing.deliveryState, incoming.deliveryState),
      };
    }
    return existing;
  });

  const nextList = found ? updated : [...updated, incoming];
  return nextList.sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
}

/**
 * Reconciles local optimistic/in-flight messages with authoritative server history
 * fetched after a reconnect or tab resume without duplicating delivered messages.
 */
export function mergeConversationHistory(
  localMessages: readonly SellerChatMessage[],
  authoritativeMessages: readonly SellerChatMessage[]
): SellerChatMessage[] {
  const byId = new Map<string, SellerChatMessage>();

  for (const msg of localMessages) {
    // Keep only uncommitted/failed local messages; server history is authoritative for committed rows.
    if (msg.deliveryState === 'sending' || msg.deliveryState === 'failed') {
      byId.set(msg.id, msg);
    }
  }

  for (const serverMsg of authoritativeMessages) {
    const existing = byId.get(serverMsg.id);
    if (!existing) {
      byId.set(serverMsg.id, serverMsg);
    } else {
      byId.set(serverMsg.id, {
        ...existing,
        ...serverMsg,
        read: Boolean(existing.read || serverMsg.read),
        deliveryState: pickMonotonicDeliveryState(existing.deliveryState, serverMsg.deliveryState),
      });
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
}

export function applyConversationReadReceipt(
  messages: readonly SellerChatMessage[],
  sellerId: string,
  readerRole: 'buyer' | 'seller'
): { messages: SellerChatMessage[]; changed: boolean } {
  let changed = false;
  const targetSender = readerRole === 'buyer' ? 'seller' : 'buyer';
  const next = messages.map((msg) => {
    if (msg.sellerId === sellerId && msg.sender === targetSender) {
      const needsRead = msg.read === false || (readerRole === 'seller' && msg.deliveryState !== 'read');
      if (!needsRead) return msg;
      changed = true;
      return {
        ...msg,
        read: true,
        deliveryState: readerRole === 'seller' ? ('read' as const) : msg.deliveryState,
      };
    }
    return msg;
  });
  return { messages: changed ? next : [...messages], changed };
}

export function countUnreadBySeller(messages: readonly SellerChatMessage[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const msg of messages) {
    if (msg.sender === 'seller' && msg.read === false) {
      counts[msg.sellerId] = (counts[msg.sellerId] ?? 0) + 1;
    }
  }
  return counts;
}

export interface ConversationRealtimeHandlers {
  conversationId: string;
  currentUid: string;
  participantUids: readonly string[];
  getIdToken: () => Promise<string | null>;
  onTyping?: (senderUid: string, isTyping: boolean) => void;
  onReadReceipt?: (readerUid: string, lastReadMessageId: string, readAt: string) => void;
  onSyncHint?: (messageId: string) => void;
  onStatusChange?: (status: RealtimeSubscriptionStatus) => void;
}

/**
 * Conversation-scoped ephemeral Broadcast channel adapter for instant typing,
 * read-receipt nudges, and message sync hints.
 *
 * Security & correctness guarantees:
 * - Strictly rejects events from senders not listed in `participantUids`.
 * - Ignores self-emitted frames.
 * - Never carries full message bodies or private contact details.
 * - Calls `onSyncHint` so the client reconciles from the authoritative database.
 */
export function createConversationRealtimeSubscriber(client: BroadcastClientLike) {
  return function subscribeToConversation(handlers: ConversationRealtimeHandlers): {
    sendTyping: (isTyping: boolean) => Promise<void>;
    sendReadReceipt: (lastReadMessageId: string) => Promise<void>;
    sendSyncHint: (messageId: string) => Promise<void>;
    unsubscribe: () => Promise<void>;
  } {
    const cleanConversationId = handlers.conversationId.trim();
    const cleanUid = handlers.currentUid.trim();
    const allowedParticipants = new Set(handlers.participantUids.map((uid) => uid.trim()).filter(Boolean));

    if (!cleanConversationId || !cleanUid || !allowedParticipants.has(cleanUid)) {
      return {
        sendTyping: async () => {},
        sendReadReceipt: async () => {},
        sendSyncHint: async () => {},
        unsubscribe: async () => {},
      };
    }

    let disposed = false;
    let activeChannel: BroadcastChannelLike | null = null;
    let isSubscribed = false;

    const handleBroadcastEvent = (packet: { payload?: Record<string, unknown> }) => {
      if (disposed || !packet.payload) return;
      const data = packet.payload;
      const type = data.type;

      if (type === 'typing') {
        const senderUid = typeof data.senderUid === 'string' ? data.senderUid : '';
        if (!senderUid || senderUid === cleanUid || !allowedParticipants.has(senderUid)) return;
        realtimeDiagnostics.recordBroadcastHint('messaging');
        handlers.onTyping?.(senderUid, Boolean(data.isTyping));
        return;
      }

      if (type === 'read_receipt') {
        const readerUid = typeof data.readerUid === 'string' ? data.readerUid : '';
        const lastReadMessageId =
          typeof data.lastReadMessageId === 'string' ? data.lastReadMessageId : '';
        const readAt = typeof data.readAt === 'string' ? data.readAt : new Date().toISOString();
        if (
          !readerUid ||
          readerUid === cleanUid ||
          !allowedParticipants.has(readerUid) ||
          !lastReadMessageId
        ) {
          return;
        }
        realtimeDiagnostics.recordBroadcastHint('messaging');
        handlers.onReadReceipt?.(readerUid, lastReadMessageId, readAt);
        return;
      }

      if (type === 'sync_hint') {
        const senderUid = typeof data.senderUid === 'string' ? data.senderUid : '';
        const messageId = typeof data.messageId === 'string' ? data.messageId : '';
        if (
          !senderUid ||
          senderUid === cleanUid ||
          !allowedParticipants.has(senderUid) ||
          !messageId
        ) {
          return;
        }
        realtimeDiagnostics.recordBroadcastHint('messaging');
        handlers.onSyncHint?.(messageId);
      }
    };

    void (async () => {
      try {
        const token = await handlers.getIdToken();
        if (disposed) return;
        await client.realtime.setAuth(token);
        if (disposed) return;

        const channel = client
          .channel(`conversation:${cleanConversationId}`, {
            config: { broadcast: { self: false } },
          })
          .on('broadcast', { event: 'conversation_event' }, handleBroadcastEvent)
          .subscribe((status) => {
            if (disposed) return;
            isSubscribed = status === 'SUBSCRIBED';
            if (
              status === 'SUBSCRIBED' ||
              status === 'CHANNEL_ERROR' ||
              status === 'TIMED_OUT' ||
              status === 'CLOSED'
            ) {
              realtimeDiagnostics.recordSubscriptionStatus('messaging', status);
              handlers.onStatusChange?.(status);
            }
          });

        if (disposed) {
          await client.removeChannel(channel);
          return;
        }
        activeChannel = channel;
      } catch {
        if (!disposed) {
          realtimeDiagnostics.recordSubscriptionStatus('messaging', 'CHANNEL_ERROR');
          handlers.onStatusChange?.('CHANNEL_ERROR');
        }
      }
    })();

    const emit = async (payload: Record<string, unknown>) => {
      if (disposed || !activeChannel || !isSubscribed) return;
      await activeChannel.send({
        type: 'broadcast',
        event: 'conversation_event',
        payload,
      });
    };

    return {
      sendTyping: (isTyping) =>
        emit({
          type: 'typing',
          senderUid: cleanUid,
          isTyping: Boolean(isTyping),
          sentAt: new Date().toISOString(),
        }),
      sendReadReceipt: (lastReadMessageId) =>
        emit({
          type: 'read_receipt',
          readerUid: cleanUid,
          lastReadMessageId,
          readAt: new Date().toISOString(),
        }),
      sendSyncHint: (messageId) =>
        emit({
          type: 'sync_hint',
          senderUid: cleanUid,
          messageId,
          sentAt: new Date().toISOString(),
        }),
      unsubscribe: async () => {
        disposed = true;
        isSubscribed = false;
        const ch = activeChannel;
        activeChannel = null;
        if (ch) {
          await client.removeChannel(ch);
        }
      },
    };
  };
}
