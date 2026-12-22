import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Product, Seller } from '../types/marketplace';
import {
  clearAppwriteSession,
  ensureAppwriteSession,
  type AppwriteMessagingIdentity,
} from '../lib/appwrite/auth';
import { isAppwriteConfigured } from '../lib/appwrite/client';
import {
  getServiceWorkerDiagnosticState,
  logMessagingDiagnostic,
  maskAppwriteUserId,
  nextMessagingRequestId,
} from '../lib/appwrite/diagnostics';
import {
  buildDeliveryAckSignature,
  computeGlobalUnreadCount,
  disconnectAppwriteRealtime,
  fetchPublicListingsByIds,
  fetchPublicSellerProfilesByUids,
  generateClientTempId,
  getAppwriteMessagingService,
  getLatestReadWatermark,
  getUnreadCountForViewer,
  hydrateConversationListingSnapshot,
  mergeAppwriteMessages,
  mergeConversationEventRecord,
  MessagingClientError,
  parseTimestampMs,
  prunePendingUnreadForConversation,
  reconcileConversationsSnapshot,
  reconcilePendingUnreadMessages,
  recordPendingUnreadMessage,
  resolveConversationListingContext,
  selectConversationsNeedingDeliveryAck,
  sortConversationsDesc,
  subscribeToAppwriteMessaging,
  upsertAppwriteMessage,
  upsertConversationRecord,
  type ClientMessageItem,
  type ConversationRecord,
  type PendingUnreadMessage,
  type ResolvedConversationListing,
} from '../lib/appwrite/messaging';
import { useFirebaseAuth } from './FirebaseAuthContext';
import { useMarketplace } from './MarketplaceContext';

export type MessagingSessionStatus = 'idle' | 'authenticating' | 'ready' | 'error';

interface MessagingContextValue {
  appwriteEnabled: boolean;
  identity: AppwriteMessagingIdentity | null;
  sessionStatus: MessagingSessionStatus;
  sessionError: string | null;
  retrySession: () => void;
  conversations: ConversationRecord[];
  conversationsLoading: boolean;
  conversationsError: string | null;
  inboxHydrated: boolean;
  refreshInbox: () => Promise<void>;
  messagesByConversationId: Record<string, ClientMessageItem[]>;
  messagesLoadingByConversationId: Record<string, boolean>;
  messagesErrorByConversationId: Record<string, string | null>;
  loadConversationMessages: (conversationId: string) => Promise<void>;
  visibleConversationId: string | null;
  setVisibleConversationId: (conversationId: string | null) => void;
  openConversationForListing: (params: {
    sellerUid: string;
    listingId: string;
    listingTitle?: string;
  }) => Promise<ConversationRecord>;
  sendConversationMessage: (
    conversationId: string,
    text: string,
    options?: { retryClientTempId?: string }
  ) => Promise<boolean>;
  markConversationAsRead: (conversationId: string) => Promise<void>;
  markAllConversationsRead: () => Promise<void>;
  unreadMessagesCount: number;
  getSellerMetadata: (sellerUid: string) => Seller | undefined;
  resolveConversationListing: (conversation: ConversationRecord) => ResolvedConversationListing;
}

const MessagingContext = createContext<MessagingContextValue | null>(null);

function formatMessagingError(err: unknown, fallback: string): string {
  if (err instanceof MessagingClientError) {
    return err.message;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim();
  }
  return fallback;
}

export function MessagingProvider({ children }: { children: React.ReactNode }) {
  const { user: firebaseUser, loading: authLoading } = useFirebaseAuth();
  const {
    sellerOwnListings,
    getProductById,
    getSellerById,
    showToast,
    unreadMessagesCount: demoUnreadMessagesCount,
  } = useMarketplace();

  const appwriteEnabled = useMemo(() => isAppwriteConfigured(), []);

  const [identity, setIdentity] = useState<AppwriteMessagingIdentity | null>(null);
  const [sessionStatus, setSessionStatus] = useState<MessagingSessionStatus>('idle');
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionAttempt, setSessionAttempt] = useState(0);

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [conversationsError, setConversationsError] = useState<string | null>(null);
  const [inboxHydrated, setInboxHydrated] = useState(false);

  const [messagesByConversationId, setMessagesByConversationId] = useState<
    Record<string, ClientMessageItem[]>
  >({});
  const [messagesLoadingByConversationId, setMessagesLoadingByConversationId] = useState<
    Record<string, boolean>
  >({});
  const [messagesErrorByConversationId, setMessagesErrorByConversationId] = useState<
    Record<string, string | null>
  >({});

  const [visibleConversationId, setVisibleConversationIdState] = useState<string | null>(null);
  const [extraSellersByUid, setExtraSellersByUid] = useState<Record<string, Seller>>({});
  const [extraListingsById, setExtraListingsById] = useState<Record<string, Product>>({});
  const [pendingUnreadMessages, setPendingUnreadMessages] = useState<PendingUnreadMessage[]>([]);

  const identityRef = useRef<AppwriteMessagingIdentity | null>(null);
  identityRef.current = identity;

  const conversationsRef = useRef<ConversationRecord[]>([]);
  conversationsRef.current = conversations;

  const messagesRef = useRef<Record<string, ClientMessageItem[]>>({});
  messagesRef.current = messagesByConversationId;

  const visibleConversationIdRef = useRef<string | null>(null);
  visibleConversationIdRef.current = visibleConversationId;

  const pendingUnreadRef = useRef<PendingUnreadMessage[]>([]);
  pendingUnreadRef.current = pendingUnreadMessages;

  const extraSellersRef = useRef<Record<string, Seller>>({});
  extraSellersRef.current = extraSellersByUid;

  const extraListingsRef = useRef<Record<string, Product>>({});
  extraListingsRef.current = extraListingsById;

  const attemptedListingIdsRef = useRef<Set<string>>(new Set());
  const hintTitlesByListingIdRef = useRef<Record<string, string>>({});

  const markingReadRef = useRef<Set<string>>(new Set());
  const ackingIdsRef = useRef<Set<string>>(new Set());

  const authGenerationRef = useRef(0);
  const activeFirebaseUidRef = useRef<string | null>(null);
  const inboxHydratedRef = useRef(false);
  inboxHydratedRef.current = inboxHydrated;
  const realtimeTouchedAtRef = useRef<Map<string, number>>(new Map());
  const checkedDeliveryAckSignaturesRef = useRef<Set<string>>(new Set());
  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);
  const refreshTimerRef = useRef<number | null>(null);
  const initialHydrateAttemptsRef = useRef(0);
  const initialHydrateTimerRef = useRef<number | null>(null);
  const authRecoveryAttemptsRef = useRef(0);
  const authRecoveryTimerRef = useRef<number | null>(null);
  const lastFetchedAccountTagRef = useRef<string | null>(null);

  useEffect(() => {
    logMessagingDiagnostic('provider.init', {
      appwriteEnabled,
      sw: JSON.stringify(getServiceWorkerDiagnosticState()),
    });
  }, [appwriteEnabled]);

  const clearScheduledTimers = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
    if (initialHydrateTimerRef.current !== null) {
      window.clearTimeout(initialHydrateTimerRef.current);
      initialHydrateTimerRef.current = null;
    }
    if (authRecoveryTimerRef.current !== null) {
      window.clearTimeout(authRecoveryTimerRef.current);
      authRecoveryTimerRef.current = null;
    }
    refreshQueuedRef.current = false;
  }, []);

  const retrySession = useCallback(() => {
    authRecoveryAttemptsRef.current = 0;
    setSessionAttempt((n) => n + 1);
  }, []);

  const getSellerMetadata = useCallback(
    (sellerUid: string): Seller | undefined => {
      return getSellerById(sellerUid) ?? extraSellersByUid[sellerUid];
    },
    [getSellerById, extraSellersByUid]
  );

  const resolveConversationListing = useCallback(
    (conversation: ConversationRecord): ResolvedConversationListing =>
      resolveConversationListingContext({
        conversation,
        catalogProduct: getProductById(conversation.listingId) ?? null,
        sellerOwnProduct:
          sellerOwnListings.find((p) => p.id === conversation.listingId) ?? null,
        fetchedProduct: extraListingsById[conversation.listingId] ?? null,
        hintTitle: hintTitlesByListingIdRef.current[conversation.listingId] ?? null,
      }),
    [getProductById, sellerOwnListings, extraListingsById]
  );

  // Hydrate missing public seller profiles from Supabase whenever Appwrite conversations load.
  useEffect(() => {
    if (!appwriteEnabled || conversations.length === 0) return;

    const missingSellerUids = Array.from(
      new Set(
        conversations
          .map((c) => c.sellerUid)
          .filter((uid) => Boolean(uid) && !getSellerById(uid) && !extraSellersRef.current[uid])
      )
    );

    if (missingSellerUids.length === 0) return;

    let active = true;
    void fetchPublicSellerProfilesByUids(missingSellerUids).then((resolved) => {
      if (!active || resolved.size === 0) return;
      setExtraSellersByUid((prev) => {
        const next = { ...prev };
        resolved.forEach((seller, uid) => {
          next[uid] = seller;
        });
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [appwriteEnabled, conversations, getSellerById]);

  // Hydrate missing listing details & thumbnails from Supabase whenever Appwrite conversations load.
  useEffect(() => {
    if (!appwriteEnabled || conversations.length === 0) return;

    const missingListingIds = Array.from(
      new Set(
        conversations
          .map((c) => c.listingId)
          .filter(
            (id) =>
              Boolean(id) &&
              !getProductById(id) &&
              !sellerOwnListings.some((p) => p.id === id) &&
              !extraListingsRef.current[id] &&
              !attemptedListingIdsRef.current.has(id)
          )
      )
    );

    if (missingListingIds.length === 0) return;
    missingListingIds.forEach((id) => attemptedListingIdsRef.current.add(id));

    let active = true;
    void fetchPublicListingsByIds(missingListingIds).then((resolved) => {
      if (!active || resolved.size === 0) return;
      setExtraListingsById((prev) => {
        const next = { ...prev };
        resolved.forEach((product, id) => {
          next[id] = product;
        });
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [appwriteEnabled, conversations, getProductById, sellerOwnListings]);

  const ackIncomingSentMessages = useCallback(
    async (
      conversationId: string,
      messages: readonly ClientMessageItem[],
      currentAppwriteId: string,
      generation: number = authGenerationRef.current
    ): Promise<boolean> => {
      if (authGenerationRef.current !== generation) return false;
      const toAck = messages
        .filter(
          (m) =>
            !m.optimistic &&
            m.recipientAppwriteId === currentAppwriteId &&
            m.deliveryState === 'sent' &&
            !ackingIdsRef.current.has(m.$id)
        )
        .map((m) => m.$id);

      if (toAck.length === 0) return true;

      toAck.forEach((id) => ackingIdsRef.current.add(id));
      try {
        const service = getAppwriteMessagingService();
        const result = await service.ackDelivered({ conversationId, messageIds: toAck });
        if (authGenerationRef.current !== generation) return false;
        if (result.updatedCount > 0) {
          const nowIso = new Date().toISOString();
          const ackSet = new Set(toAck);
          setMessagesByConversationId((prev) => {
            const list = prev[conversationId];
            if (!list) return prev;
            return {
              ...prev,
              [conversationId]: list.map((m) =>
                ackSet.has(m.$id) && m.deliveryState === 'sent'
                  ? { ...m, deliveryState: 'delivered', deliveredAt: m.deliveredAt ?? nowIso }
                  : m
              ),
            };
          });
        }
        return true;
      } catch {
        // Non-fatal background delivery receipt; will retry on next sync
        return false;
      } finally {
        toAck.forEach((id) => ackingIdsRef.current.delete(id));
      }
    },
    []
  );

  const ackUnreadConversationsDelivery = useCallback(
    async (
      conversationList: readonly ConversationRecord[],
      activeIdentity: AppwriteMessagingIdentity,
      generation: number
    ) => {
      if (authGenerationRef.current !== generation) return;
      const candidates = selectConversationsNeedingDeliveryAck(
        conversationList,
        activeIdentity.appwriteUserId,
        activeIdentity.firebaseUid,
        checkedDeliveryAckSignaturesRef.current,
        {
          maxConversations: 10,
          visibleConversationId: visibleConversationIdRef.current,
        }
      );
      if (candidates.length === 0) return;

      await Promise.allSettled(
        candidates.map(async (conv) => {
          if (authGenerationRef.current !== generation) return;
          const signature = buildDeliveryAckSignature(conv, activeIdentity.appwriteUserId);
          checkedDeliveryAckSignaturesRef.current.add(signature);
          try {
            const service = getAppwriteMessagingService();
            const rows = await service.fetchConversationMessages(conv.$id, 100);
            if (authGenerationRef.current !== generation) return;
            const sentIncoming: ClientMessageItem[] = rows
              .filter(
                (msg) =>
                  msg.recipientAppwriteId === activeIdentity.appwriteUserId &&
                  msg.deliveryState === 'sent'
              )
              .map((msg) => ({ ...msg, optimistic: false }));
            if (sentIncoming.length === 0) return;
            const ok = await ackIncomingSentMessages(
              conv.$id,
              sentIncoming,
              activeIdentity.appwriteUserId,
              generation
            );
            if (!ok && authGenerationRef.current === generation) {
              checkedDeliveryAckSignaturesRef.current.delete(signature);
            }
          } catch {
            if (authGenerationRef.current === generation) {
              checkedDeliveryAckSignaturesRef.current.delete(signature);
            }
          }
        })
      );
    },
    [ackIncomingSentMessages]
  );

  const markConversationAsRead = useCallback(async (conversationId: string) => {
    const activeIdentity = identityRef.current;
    if (!activeIdentity) return;
    if (markingReadRef.current.has(conversationId)) return;

    const generation = authGenerationRef.current;
    const conv = conversationsRef.current.find((c) => c.$id === conversationId);
    const loadedMsgs = messagesRef.current[conversationId] ?? [];
    const unreadForViewer = conv
      ? getUnreadCountForViewer(conv, activeIdentity.appwriteUserId)
      : 0;
    const hasUnreadIncoming = loadedMsgs.some(
      (m) =>
        !m.optimistic &&
        m.recipientAppwriteId === activeIdentity.appwriteUserId &&
        m.deliveryState !== 'read'
    );
    const hasPendingUnread = pendingUnreadRef.current.some(
      (entry) => entry.conversationId === conversationId
    );

    if (unreadForViewer === 0 && !hasUnreadIncoming && !hasPendingUnread) return;

    const watermark = getLatestReadWatermark(
      conv,
      loadedMsgs,
      activeIdentity.appwriteUserId
    );
    const watermarkMs = parseTimestampMs(watermark);

    markingReadRef.current.add(conversationId);
    try {
      const service = getAppwriteMessagingService();
      const result = await service.markConversationRead({
        conversationId,
        readUpToCreatedAt: watermark,
      });
      if (authGenerationRef.current !== generation) return;

      const readAtIso = new Date().toISOString();

      setPendingUnreadMessages((prev) =>
        prunePendingUnreadForConversation(
          prev,
          conversationId,
          Number.isFinite(watermarkMs) && watermarkMs > 0 ? watermarkMs : undefined
        )
      );

      setMessagesByConversationId((prev) => {
        const currentList = prev[conversationId];
        if (!currentList) return prev;
        return {
          ...prev,
          [conversationId]: currentList.map((msg) => {
            if (
              !msg.optimistic &&
              msg.recipientAppwriteId === activeIdentity.appwriteUserId &&
              msg.deliveryState !== 'read'
            ) {
              const msgMs = msg.$createdAt ? Date.parse(msg.$createdAt) : 0;
              if (!Number.isFinite(watermarkMs) || msgMs <= watermarkMs) {
                return {
                  ...msg,
                  deliveryState: 'read',
                  deliveredAt: msg.deliveredAt ?? readAtIso,
                  readAt: msg.readAt ?? readAtIso,
                };
              }
            }
            return msg;
          }),
        };
      });

      setConversations((prev) =>
        prev.map((item) => {
          if (item.$id !== conversationId) return item;
          if (item.buyerAppwriteId === activeIdentity.appwriteUserId) {
            return {
              ...item,
              buyerUnreadCount: result.unreadCount,
              buyerLastReadAt: readAtIso,
            };
          }
          if (item.sellerAppwriteId === activeIdentity.appwriteUserId) {
            return {
              ...item,
              sellerUnreadCount: result.unreadCount,
              sellerLastReadAt: readAtIso,
            };
          }
          return item;
        })
      );
    } catch {
      // Allow subsequent focus/view attempts to retry read receipt cleanly
    } finally {
      markingReadRef.current.delete(conversationId);
    }
  }, []);

  const refreshInbox = useCallback(async () => {
    const activeIdentity = identityRef.current;
    if (!appwriteEnabled || !activeIdentity) {
      logMessagingDiagnostic('inbox.refresh_skipped', {
        appwriteEnabled,
        hasIdentity: Boolean(activeIdentity),
        generation: authGenerationRef.current,
      });
      return;
    }

    if (refreshInFlightRef.current) {
      refreshQueuedRef.current = true;
      logMessagingDiagnostic('inbox.refresh_queued', {
        generation: authGenerationRef.current,
        accountTag: maskAppwriteUserId(activeIdentity.appwriteUserId),
      });
      return;
    }

    const reqId = nextMessagingRequestId('inbox');
    const accountTag = maskAppwriteUserId(activeIdentity.appwriteUserId);
    const sameSessionTag =
      lastFetchedAccountTagRef.current === null
        ? null
        : lastFetchedAccountTagRef.current === accountTag;
    const generation = authGenerationRef.current;
    const fetchStartedAtMs = Date.now();
    refreshInFlightRef.current = true;
    setConversationsLoading(true);
    setConversationsError(null);
    logMessagingDiagnostic('inbox.refresh_start', {
      reqId,
      generation,
      accountTag,
      sameSessionTag,
      inboxHydrated: inboxHydratedRef.current,
      existingCount: conversationsRef.current.length,
    });
    try {
      const service = getAppwriteMessagingService();
      const rows = await service.fetchConversations(activeIdentity.appwriteUserId);
      if (authGenerationRef.current !== generation) {
        logMessagingDiagnostic('inbox.refresh_stale_dropped', {
          reqId,
          startedGeneration: generation,
          currentGeneration: authGenerationRef.current,
          fetchedCount: rows.length,
        });
        return;
      }
      lastFetchedAccountTagRef.current = accountTag;
      const hydrated = rows.map((row) =>
        hydrateConversationListingSnapshot(row, hintTitlesByListingIdRef.current[row.listingId])
      );
      const reconciled = reconcileConversationsSnapshot(conversationsRef.current, hydrated, {
        touchedAtById: realtimeTouchedAtRef.current,
        fetchStartedAtMs,
      });
      conversationsRef.current = reconciled;
      setConversations(reconciled);
      const nextPending = reconcilePendingUnreadMessages(
        pendingUnreadRef.current,
        reconciled,
        activeIdentity.appwriteUserId
      );
      pendingUnreadRef.current = nextPending;
      setPendingUnreadMessages(nextPending);
      const wasHydrated = inboxHydratedRef.current;
      inboxHydratedRef.current = true;
      initialHydrateAttemptsRef.current = 0;
      setInboxHydrated(true);
      logMessagingDiagnostic('inbox.refresh_reconciled', {
        reqId,
        generation,
        accountTag,
        sameSessionTag,
        fetchedCount: rows.length,
        reconciledCount: reconciled.length,
        pendingCount: nextPending.length,
        wasHydrated,
        nowHydrated: true,
        durationMs: Date.now() - fetchStartedAtMs,
      });
      void ackUnreadConversationsDelivery(reconciled, activeIdentity, generation);
    } catch (err) {
      if (authGenerationRef.current !== generation) return;
      logMessagingDiagnostic('inbox.refresh_error', {
        reqId,
        generation,
        accountTag,
        inboxHydrated: inboxHydratedRef.current,
        status: err instanceof MessagingClientError ? err.status : null,
        code: err instanceof MessagingClientError ? err.code : null,
      });
      setConversationsError(
        formatMessagingError(err, 'Unable to load your conversations right now.')
      );
      if (
        !inboxHydratedRef.current &&
        initialHydrateAttemptsRef.current < 3 &&
        initialHydrateTimerRef.current === null
      ) {
        const attempt = initialHydrateAttemptsRef.current++;
        const delayMs = 1000 * Math.pow(2, attempt);
        logMessagingDiagnostic('inbox.refresh_retry_scheduled', {
          reqId,
          generation,
          attempt: attempt + 1,
          delayMs,
        });
        initialHydrateTimerRef.current = window.setTimeout(() => {
          initialHydrateTimerRef.current = null;
          if (authGenerationRef.current === generation) {
            void refreshInbox();
          }
        }, delayMs);
      }
    } finally {
      refreshInFlightRef.current = false;
      if (authGenerationRef.current === generation) {
        setConversationsLoading(false);
        if (refreshQueuedRef.current) {
          refreshQueuedRef.current = false;
          void refreshInbox();
        }
      } else {
        refreshQueuedRef.current = false;
      }
    }
  }, [appwriteEnabled, ackUnreadConversationsDelivery]);

  const scheduleInboxRefresh = useCallback(
    (delayMs = 150) => {
      if (!appwriteEnabled || !identityRef.current) return;
      if (refreshTimerRef.current !== null) return;
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null;
        void refreshInbox();
      }, delayMs);
    },
    [appwriteEnabled, refreshInbox]
  );

  const loadConversationMessages = useCallback(
    async (conversationId: string) => {
      const activeIdentity = identityRef.current;
      if (!appwriteEnabled || !activeIdentity || !conversationId) return;

      setMessagesLoadingByConversationId((prev) => ({ ...prev, [conversationId]: true }));
      setMessagesErrorByConversationId((prev) => ({ ...prev, [conversationId]: null }));

      try {
        const service = getAppwriteMessagingService();
        const rows = await service.fetchConversationMessages(conversationId, 100);
        const merged = mergeAppwriteMessages(messagesRef.current[conversationId] ?? [], rows);
        setMessagesByConversationId((prev) => ({
          ...prev,
          [conversationId]: merged,
        }));

        if (visibleConversationIdRef.current === conversationId) {
          void markConversationAsRead(conversationId);
        } else {
          void ackIncomingSentMessages(conversationId, merged, activeIdentity.appwriteUserId);
        }
      } catch (err) {
        setMessagesErrorByConversationId((prev) => ({
          ...prev,
          [conversationId]: formatMessagingError(
            err,
            'Unable to load messages for this conversation.'
          ),
        }));
      } finally {
        setMessagesLoadingByConversationId((prev) => ({ ...prev, [conversationId]: false }));
      }
    },
    [appwriteEnabled, markConversationAsRead, ackIncomingSentMessages]
  );

  // Synchronize Appwrite session & WebSocket lifecycle with Firebase Auth state.
  useEffect(() => {
    if (!appwriteEnabled) return;
    if (authLoading) return;

    const nextUid = firebaseUser?.uid ?? null;
    const prevUid = activeFirebaseUidRef.current;
    const isAccountSwitch = prevUid !== null && nextUid !== null && prevUid !== nextUid;
    activeFirebaseUidRef.current = nextUid;

    if (!firebaseUser) {
      authGenerationRef.current += 1;
      authRecoveryAttemptsRef.current = 0;
      initialHydrateAttemptsRef.current = 0;
      realtimeTouchedAtRef.current.clear();
      checkedDeliveryAckSignaturesRef.current.clear();
      inboxHydratedRef.current = false;
      clearScheduledTimers();
      setIdentity(null);
      setSessionStatus('idle');
      setSessionError(null);
      conversationsRef.current = [];
      setConversations([]);
      setConversationsError(null);
      setConversationsLoading(false);
      setInboxHydrated(false);
      pendingUnreadRef.current = [];
      setPendingUnreadMessages([]);
      setMessagesByConversationId({});
      setMessagesLoadingByConversationId({});
      setMessagesErrorByConversationId({});
      setVisibleConversationIdState(null);
      setExtraListingsById({});
      setExtraSellersByUid({});
      attemptedListingIdsRef.current.clear();
      hintTitlesByListingIdRef.current = {};
      void disconnectAppwriteRealtime().finally(() => {
        void clearAppwriteSession();
      });
      return;
    }

    const generation = ++authGenerationRef.current;
    clearScheduledTimers();

    if (isAccountSwitch) {
      authRecoveryAttemptsRef.current = 0;
      initialHydrateAttemptsRef.current = 0;
      realtimeTouchedAtRef.current.clear();
      checkedDeliveryAckSignaturesRef.current.clear();
      inboxHydratedRef.current = false;
      setIdentity(null);
      conversationsRef.current = [];
      setConversations([]);
      setConversationsError(null);
      setInboxHydrated(false);
      pendingUnreadRef.current = [];
      setPendingUnreadMessages([]);
      setMessagesByConversationId({});
      setMessagesLoadingByConversationId({});
      setMessagesErrorByConversationId({});
      setVisibleConversationIdState(null);
      setExtraListingsById({});
      setExtraSellersByUid({});
      attemptedListingIdsRef.current.clear();
      hintTitlesByListingIdRef.current = {};
    }

    let cancelled = false;
    logMessagingDiagnostic('provider.auth_effect.start', {
      generation,
      isAccountSwitch,
      hadPrevUid: prevUid !== null,
      sessionAttempt,
    });
    setSessionStatus('authenticating');
    setSessionError(null);

    const tearDownBeforeAuth = isAccountSwitch
      ? disconnectAppwriteRealtime()
      : Promise.resolve();

    void tearDownBeforeAuth
      .then(() => {
        if (cancelled || authGenerationRef.current !== generation) return null;
        return ensureAppwriteSession(firebaseUser);
      })
      .then((nextIdentity) => {
        if (cancelled || !nextIdentity || authGenerationRef.current !== generation) {
          logMessagingDiagnostic('provider.auth_effect.stale_dropped', {
            generation,
            currentGeneration: authGenerationRef.current,
            cancelled,
            hasIdentity: Boolean(nextIdentity),
          });
          return;
        }
        logMessagingDiagnostic('provider.auth_effect.ready', {
          generation,
          accountTag: maskAppwriteUserId(nextIdentity.appwriteUserId),
        });
        setIdentity(nextIdentity);
        setSessionStatus('ready');
      })
      .catch((err) => {
        if (cancelled || authGenerationRef.current !== generation) return;
        logMessagingDiagnostic('provider.auth_effect.error', {
          generation,
          errorName: err instanceof Error ? err.name : 'unknown',
        });
        setIdentity(null);
        setSessionStatus('error');
        setSessionError(
          formatMessagingError(err, 'Could not connect to messaging right now. Please try again.')
        );
      });

    return () => {
      cancelled = true;
    };
  }, [appwriteEnabled, authLoading, firebaseUser, sessionAttempt, clearScheduledTimers]);

  // Keep Appwrite Realtime active across ALL authenticated routes, handle first-message
  // arrival before/without conversation updates, and recover cleanly on reconnect or auth errors.
  useEffect(() => {
    if (!appwriteEnabled || sessionStatus !== 'ready' || !identity) return;

    const generation = authGenerationRef.current;
    void refreshInbox();

    const unsubscribe = subscribeToAppwriteMessaging({
      onConversationChange: (eventType, row) => {
        if (authGenerationRef.current !== generation) return;
        if (
          row.buyerAppwriteId !== identity.appwriteUserId &&
          row.sellerAppwriteId !== identity.appwriteUserId
        ) {
          return;
        }
        if (eventType === 'delete') {
          realtimeTouchedAtRef.current.delete(row.$id);
          const nextList = conversationsRef.current.filter((item) => item.$id !== row.$id);
          conversationsRef.current = nextList;
          setConversations(nextList);
          const nextPending = prunePendingUnreadForConversation(pendingUnreadRef.current, row.$id);
          pendingUnreadRef.current = nextPending;
          setPendingUnreadMessages(nextPending);
          return;
        }
        const normalized = hydrateConversationListingSnapshot(
          row,
          hintTitlesByListingIdRef.current[row.listingId]
        );
        realtimeTouchedAtRef.current.set(normalized.$id, Date.now());
        const existing = conversationsRef.current.find((item) => item.$id === normalized.$id);
        const merged = mergeConversationEventRecord(existing, normalized);
        const nextList = upsertConversationRecord(conversationsRef.current, merged);
        conversationsRef.current = nextList;
        setConversations(nextList);
        const nextPending = reconcilePendingUnreadMessages(
          pendingUnreadRef.current,
          nextList,
          identity.appwriteUserId
        );
        pendingUnreadRef.current = nextPending;
        setPendingUnreadMessages(nextPending);
      },
      onMessageChange: (eventType, row) => {
        if (authGenerationRef.current !== generation) return;
        if (eventType === 'delete') return;
        const isParticipant =
          row.senderAppwriteId === identity.appwriteUserId ||
          row.recipientAppwriteId === identity.appwriteUserId;
        if (!isParticipant) return;

        setMessagesByConversationId((prev) => {
          const existing = prev[row.conversationId];
          if (!existing && visibleConversationIdRef.current !== row.conversationId) {
            return prev;
          }
          return {
            ...prev,
            [row.conversationId]: upsertAppwriteMessage(existing ?? [], row),
          };
        });

        const isIncoming = row.recipientAppwriteId === identity.appwriteUserId;
        if (isIncoming) {
          const isVisible = visibleConversationIdRef.current === row.conversationId;
          if (isVisible) {
            void markConversationAsRead(row.conversationId);
          } else {
            const hasConversation = conversationsRef.current.some(
              (c) => c.$id === row.conversationId
            );
            if (eventType === 'create' && row.deliveryState !== 'read') {
              const nextPending = recordPendingUnreadMessage(pendingUnreadRef.current, {
                message: row,
                viewerAppwriteId: identity.appwriteUserId,
                conversations: conversationsRef.current,
                visibleConversationId: visibleConversationIdRef.current,
              });
              pendingUnreadRef.current = nextPending;
              setPendingUnreadMessages(nextPending);
              scheduleInboxRefresh(120);
            } else if (!hasConversation) {
              scheduleInboxRefresh(120);
            }

            if (row.deliveryState === 'sent') {
              void ackIncomingSentMessages(
                row.conversationId,
                [{ ...row, optimistic: false }],
                identity.appwriteUserId,
                generation
              );
            }
          }
        }
      },
      onSubscribed: () => {
        if (authGenerationRef.current !== generation) return;
        logMessagingDiagnostic('provider.realtime.on_subscribed', {
          generation,
          accountTag: maskAppwriteUserId(identity.appwriteUserId),
          inboxHydrated: inboxHydratedRef.current,
        });
        // Reconcile once initial subscription is established to catch any message
        // sent between the parallel initial inbox fetch and WebSocket readiness.
        void refreshInbox();
        if (visibleConversationIdRef.current) {
          void loadConversationMessages(visibleConversationIdRef.current);
        }
      },
      onReconnect: () => {
        if (authGenerationRef.current !== generation) return;
        logMessagingDiagnostic('provider.realtime.on_reconnect', {
          generation,
          accountTag: maskAppwriteUserId(identity.appwriteUserId),
        });
        authRecoveryAttemptsRef.current = 0;
        void refreshInbox();
        if (visibleConversationIdRef.current) {
          void loadConversationMessages(visibleConversationIdRef.current);
        }
      },
      onError: (_error, statusCode) => {
        if (authGenerationRef.current !== generation) return;
        logMessagingDiagnostic('provider.realtime.on_error', {
          generation,
          statusCode: statusCode ?? null,
          recoveryAttempt: authRecoveryAttemptsRef.current,
        });
        if (statusCode === 401 || statusCode === 403) {
          if (authRecoveryAttemptsRef.current >= 3) return;
          if (authRecoveryTimerRef.current !== null) return;
          const attempt = authRecoveryAttemptsRef.current++;
          const delayMs = 1500 * Math.pow(2, attempt);
          authRecoveryTimerRef.current = window.setTimeout(() => {
            authRecoveryTimerRef.current = null;
            if (authGenerationRef.current !== generation) return;
            void disconnectAppwriteRealtime().finally(() => {
              if (authGenerationRef.current !== generation) return;
              setSessionAttempt((n) => n + 1);
            });
          }, delayMs);
          return;
        }
        scheduleInboxRefresh(400);
      },
    });

    const handleVisibilityOrFocus = () => {
      if (authGenerationRef.current !== generation) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void refreshInbox();
      if (visibleConversationIdRef.current) {
        void loadConversationMessages(visibleConversationIdRef.current);
      }
    };

    const intervalMs = 15000;
    const pollTimer = window.setInterval(handleVisibilityOrFocus, intervalMs);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      void unsubscribe();
    };
  }, [
    appwriteEnabled,
    sessionStatus,
    identity,
    refreshInbox,
    scheduleInboxRefresh,
    loadConversationMessages,
    markConversationAsRead,
    ackIncomingSentMessages,
  ]);

  useEffect(() => clearScheduledTimers, [clearScheduledTimers]);

  const setVisibleConversationId = useCallback(
    (conversationId: string | null) => {
      setVisibleConversationIdState(conversationId);
      visibleConversationIdRef.current = conversationId;
      if (conversationId && identityRef.current) {
        void loadConversationMessages(conversationId);
      }
    },
    [loadConversationMessages]
  );

  const openConversationForListing = useCallback(
    async ({
      sellerUid,
      listingId,
      listingTitle,
    }: {
      sellerUid: string;
      listingId: string;
      listingTitle?: string;
    }): Promise<ConversationRecord> => {
      if (!firebaseUser) {
        throw new MessagingClientError(401, 'unauthenticated', 'Please sign in to message sellers.');
      }
      const cleanHintTitle = listingTitle?.trim();
      if (cleanHintTitle && listingId) {
        hintTitlesByListingIdRef.current[listingId] = cleanHintTitle;
      }

      const verifiedIdentity = identityRef.current ?? (await ensureAppwriteSession(firebaseUser));
      if (!identityRef.current) {
        identityRef.current = verifiedIdentity;
        setIdentity(verifiedIdentity);
        setSessionStatus('ready');
      }

      const service = getAppwriteMessagingService();
      const result = await service.openOrGetConversation({ sellerUid, listingId });
      const normalized = hydrateConversationListingSnapshot(
        result.conversation,
        cleanHintTitle ?? hintTitlesByListingIdRef.current[result.conversation.listingId]
      );
      attemptedListingIdsRef.current.delete(normalized.listingId);
      realtimeTouchedAtRef.current.set(normalized.$id, Date.now());
      const nextList = upsertConversationRecord(conversationsRef.current, normalized);
      conversationsRef.current = nextList;
      setConversations(nextList);
      return normalized;
    },
    [firebaseUser]
  );

  const sendConversationMessage = useCallback(
    async (
      conversationId: string,
      text: string,
      options?: { retryClientTempId?: string }
    ): Promise<boolean> => {
      const trimmed = text.trim();
      if (!trimmed || !firebaseUser) return false;

      const activeIdentity = identityRef.current ?? (await ensureAppwriteSession(firebaseUser));
      const conv = conversationsRef.current.find((c) => c.$id === conversationId);
      if (!conv) return false;

      const isCallerBuyer = conv.buyerAppwriteId === activeIdentity.appwriteUserId;
      const recipientUid = isCallerBuyer ? conv.sellerUid : conv.buyerUid;
      const recipientAppwriteId = isCallerBuyer ? conv.sellerAppwriteId : conv.buyerAppwriteId;
      const clientTempId = options?.retryClientTempId ?? generateClientTempId();
      const nowIso = new Date().toISOString();

      const optimisticMessage: ClientMessageItem = {
        $id: `temp_${clientTempId}`,
        $createdAt: nowIso,
        conversationId,
        senderUid: activeIdentity.firebaseUid,
        senderAppwriteId: activeIdentity.appwriteUserId,
        recipientUid,
        recipientAppwriteId,
        body: trimmed,
        attachmentFileId: null,
        attachmentMime: null,
        attachmentOwnerAppwriteId: null,
        clientTempId,
        deliveryState: 'sending',
        deliveredAt: null,
        readAt: null,
        optimistic: true,
      };

      setMessagesByConversationId((prev) => ({
        ...prev,
        [conversationId]: upsertAppwriteMessage(prev[conversationId] ?? [], optimisticMessage),
      }));

      try {
        const service = getAppwriteMessagingService();
        const result = await service.sendMessage({
          conversationId,
          body: trimmed,
          clientTempId,
        });

        setMessagesByConversationId((prev) => ({
          ...prev,
          [conversationId]: upsertAppwriteMessage(prev[conversationId] ?? [], result.message),
        }));
        const normalizedConv = hydrateConversationListingSnapshot(
          result.conversation,
          hintTitlesByListingIdRef.current[result.conversation.listingId]
        );
        realtimeTouchedAtRef.current.set(normalizedConv.$id, Date.now());
        const nextList = upsertConversationRecord(conversationsRef.current, normalizedConv);
        conversationsRef.current = nextList;
        setConversations(nextList);
        return true;
      } catch (err) {
        setMessagesByConversationId((prev) => ({
          ...prev,
          [conversationId]: (prev[conversationId] ?? []).map((msg) =>
            msg.clientTempId === clientTempId
              ? { ...msg, deliveryState: 'failed', optimistic: true }
              : msg
          ),
        }));
        showToast(formatMessagingError(err, 'Message failed to send. Tap Retry to try again.'), 'error');
        return false;
      }
    },
    [firebaseUser, showToast]
  );

  const markAllConversationsRead = useCallback(async () => {
    const activeIdentity = identityRef.current;
    if (!activeIdentity) return;

    const unreadConvs = conversationsRef.current.filter(
      (c) => getUnreadCountForViewer(c, activeIdentity.appwriteUserId) > 0
    );
    await Promise.allSettled(unreadConvs.map((c) => markConversationAsRead(c.$id)));
  }, [markConversationAsRead]);

  const unreadMessagesCount = useMemo(() => {
    if (!appwriteEnabled) return demoUnreadMessagesCount;
    if (!identity) return 0;
    return computeGlobalUnreadCount(conversations, identity.appwriteUserId, pendingUnreadMessages);
  }, [appwriteEnabled, demoUnreadMessagesCount, identity, conversations, pendingUnreadMessages]);

  const sortedConversations = useMemo(
    () => sortConversationsDesc(conversations),
    [conversations]
  );

  const value = useMemo<MessagingContextValue>(
    () => ({
      appwriteEnabled,
      identity,
      sessionStatus,
      sessionError,
      retrySession,
      conversations: sortedConversations,
      conversationsLoading,
      conversationsError,
      inboxHydrated,
      refreshInbox,
      messagesByConversationId,
      messagesLoadingByConversationId,
      messagesErrorByConversationId,
      loadConversationMessages,
      visibleConversationId,
      setVisibleConversationId,
      openConversationForListing,
      sendConversationMessage,
      markConversationAsRead,
      markAllConversationsRead,
      unreadMessagesCount,
      getSellerMetadata,
      resolveConversationListing,
    }),
    [
      appwriteEnabled,
      identity,
      sessionStatus,
      sessionError,
      retrySession,
      sortedConversations,
      conversationsLoading,
      conversationsError,
      inboxHydrated,
      refreshInbox,
      messagesByConversationId,
      messagesLoadingByConversationId,
      messagesErrorByConversationId,
      loadConversationMessages,
      visibleConversationId,
      setVisibleConversationId,
      openConversationForListing,
      sendConversationMessage,
      markConversationAsRead,
      markAllConversationsRead,
      unreadMessagesCount,
      getSellerMetadata,
      resolveConversationListing,
    ]
  );

  return <MessagingContext.Provider value={value}>{children}</MessagingContext.Provider>;
}

export function useMessaging() {
  const ctx = useContext(MessagingContext);
  if (!ctx) {
    throw new Error('useMessaging must be used inside MessagingProvider');
  }
  return ctx;
}
