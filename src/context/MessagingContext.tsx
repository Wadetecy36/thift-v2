import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onIdTokenChanged } from 'firebase/auth';
import { getFirebaseAuth } from '../lib/firebase/client';
import {
  logMessagingDiagnostic,
  maskUserId,
  nextMessagingRequestId,
} from '../lib/diagnostics/messaging';
import {
  getMediaClient,
  isValidR2MediaKey,
  validateMediaFile,
  type MediaImageMimeType,
} from '../lib/media/client';
import { createRealtimePollingController } from '../lib/realtime/backoff';
import { isSupabaseConfigured } from '../lib/supabase/client';
import {
  buildDeliveryAckSignature,
  computeGlobalUnreadCount,
  createConversationMessageLoadRunner,
  fetchPublicListingsByIds,
  fetchPublicSellerProfilesByUids,
  generateClientMessageId,
  getLatestReadWatermark,
  getSupabaseMessagingService,
  getUnreadCountForViewer,
  hydrateConversationListingSnapshot,
  isConversationParticipantOrStoreOwner,
  isMessagingAuthError,
  isStoreSideViewer,
  isValidConversationUuid,
  mergeMarketplaceMessages,
  parseTimestampMs,
  prunePendingUnreadForConversation,
  reconcileConversationsSnapshot,
  reconcilePendingUnreadMessages,
  recordPendingUnreadMessage,
  resolveConversationListingContext,
  selectConversationsNeedingDeliveryAck,
  subscribeToSupabaseMessaging,
  upsertConversationRecord,
  upsertMarketplaceMessage,
  type ClientMarketplaceMessage,
  type MarketplaceConversation,
  type MessageHistoryCursor,
  type MessagingIdentity,
  type PendingUnreadMessage,
  type ResolvedConversationListing,
  type SupabaseMessagingSubscriptionHandle,
} from '../lib/supabase/messaging';
import { checkCurrentSellerAuthorization } from '../lib/supabase/seller';
import type { Product, Seller } from '../types/marketplace';
import { useFirebaseAuth } from './FirebaseAuthContext';
import { useMarketplace } from './MarketplaceContext';

export type MessagingSessionStatus = 'idle' | 'ready' | 'error';

export interface MessagingContextValue {
  messagingEnabled: boolean;
  identity: MessagingIdentity | null;
  sessionStatus: MessagingSessionStatus;
  sessionError: string | null;
  retrySession: () => void;
  conversations: MarketplaceConversation[];
  conversationsLoading: boolean;
  conversationsError: string | null;
  inboxHydrated: boolean;
  refreshInbox: () => Promise<void>;
  messagesByConversationId: Record<string, ClientMarketplaceMessage[]>;
  messagesLoadingByConversationId: Record<string, boolean>;
  messagesLoadedByConversationId: Record<string, boolean>;
  messagesLoadingOlderByConversationId: Record<string, boolean>;
  hasMoreMessagesByConversationId: Record<string, boolean>;
  messagesErrorByConversationId: Record<string, string | null>;
  loadConversationMessages: (
    conversationId: string,
    options?: { force?: boolean }
  ) => Promise<void>;
  loadOlderConversationMessages: (conversationId: string) => Promise<void>;
  setVisibleConversationId: (conversationId: string | null) => void;
  openConversationForListing: (params: {
    sellerUid: string;
    listingId: string;
    listingTitle?: string;
  }) => Promise<MarketplaceConversation>;
  sendConversationMessage: (
    conversationId: string,
    body: string,
    options?: { retryClientMessageId?: string; attachmentFile?: File | null }
  ) => Promise<boolean>;
  discardFailedMessage: (conversationId: string, clientMessageId: string) => Promise<void>;
  markConversationAsRead: (conversationId: string) => Promise<void>;
  markAllConversationsRead: () => Promise<void>;
  unreadMessagesCount: number;
  getSellerMetadata: (sellerUid: string) => Seller | undefined;
  resolveConversationListing: (
    conversation: MarketplaceConversation,
    hintTitle?: string | null
  ) => ResolvedConversationListing;
}

const MessagingContext = createContext<MessagingContextValue | null>(null);

const MAX_INBOX_HYDRATION_RETRIES = 3;
const INITIAL_INBOX_RETRY_MS = 1800;

export function MessagingProvider({ children }: { children: React.ReactNode }) {
  const { user: firebaseUser, loading: authLoading } = useFirebaseAuth();
  const {
    unreadMessagesCount: localUnreadMessagesCount,
    getSellerById,
    getProductById,
    sellerOwnListings,
  } = useMarketplace();

  const messagingEnabled = useMemo(() => isSupabaseConfigured(), []);
  const firebaseUid = firebaseUser?.uid ?? null;

  const [sessionStatus, setSessionStatus] = useState<MessagingSessionStatus>('idle');
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionAttempt, setSessionAttempt] = useState(0);

  const [conversations, setConversations] = useState<MarketplaceConversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [conversationsError, setConversationsError] = useState<string | null>(null);
  const [inboxHydrated, setInboxHydrated] = useState(false);

  const [messagesByConversationId, setMessagesByConversationId] = useState<
    Record<string, ClientMarketplaceMessage[]>
  >({});
  const [messagesLoadingByConversationId, setMessagesLoadingByConversationId] = useState<
    Record<string, boolean>
  >({});
  const [messagesLoadedByConversationId, setMessagesLoadedByConversationId] = useState<
    Record<string, boolean>
  >({});
  const [messagesLoadingOlderByConversationId, setMessagesLoadingOlderByConversationId] =
    useState<Record<string, boolean>>({});
  const [hasMoreMessagesByConversationId, setHasMoreMessagesByConversationId] = useState<
    Record<string, boolean>
  >({});
  const [messagesErrorByConversationId, setMessagesErrorByConversationId] = useState<
    Record<string, string | null>
  >({});
  const [pendingUnreadMessages, setPendingUnreadMessages] = useState<PendingUnreadMessage[]>(
    []
  );

  const [extraSellersByUid, setExtraSellersByUid] = useState<Record<string, Seller>>({});
  const [extraListingsById, setExtraListingsById] = useState<Record<string, Product>>({});

  const [storeOwnerAuthState, setStoreOwnerAuthState] = useState<{
    uid: string | null;
    authorized: boolean;
    resolved: boolean;
  }>({ uid: null, authorized: false, resolved: false });

  const isAuthorizedStoreOwner = Boolean(
    messagingEnabled &&
      firebaseUid &&
      storeOwnerAuthState.uid === firebaseUid &&
      storeOwnerAuthState.authorized
  );
  const isStoreOwnerAuthResolved =
    !messagingEnabled ||
    !firebaseUid ||
    (storeOwnerAuthState.uid === firebaseUid && storeOwnerAuthState.resolved);

  const identity = useMemo<MessagingIdentity | null>(
    () => (messagingEnabled && firebaseUid ? { firebaseUid } : null),
    [messagingEnabled, firebaseUid]
  );

  const identityRef = useRef<MessagingIdentity | null>(identity);
  const isAuthorizedStoreOwnerRef = useRef(isAuthorizedStoreOwner);
  const authGenerationRef = useRef(0);
  const visibleConversationIdRef = useRef<string | null>(null);
  const conversationsRef = useRef<MarketplaceConversation[]>([]);
  const messagesRef = useRef<Record<string, ClientMarketplaceMessage[]>>({});
  const messagesLoadedRef = useRef<Record<string, boolean>>({});
  const oldestCursorByConvIdRef = useRef<Record<string, MessageHistoryCursor | null>>({});
  const hasMoreByConvIdRef = useRef<Record<string, boolean>>({});
  const loadingOlderInFlightRef = useRef<Set<string>>(new Set());
  const convTouchedAtRef = useRef<Map<string, number>>(new Map());
  const readInFlightRef = useRef<Set<string>>(new Set());
  const ackInFlightRef = useRef<Set<string>>(new Set());
  const ackCheckedSignaturesRef = useRef<Set<string>>(new Set());
  const fetchedSellersRef = useRef<Set<string>>(new Set());
  const fetchedListingsRef = useRef<Set<string>>(new Set());
  const subscriptionRef = useRef<SupabaseMessagingSubscriptionHandle | null>(null);
  const inboxRetryTimerRef = useRef<number | null>(null);
  const inboxRetryAttemptRef = useRef(0);
  const inboxRefreshInFlightRef = useRef<Promise<void> | null>(null);
  const initialInboxDoneRef = useRef(false);
  const messageLoadRunnerRef = useRef<ReturnType<typeof createConversationMessageLoadRunner> | null>(
    null
  );
  const localPreviewUrlsRef = useRef<Map<string, string>>(new Map());
  const pendingAttachmentFilesRef = useRef<Map<string, File>>(new Map());

  const revokeLocalPreviewUrl = useCallback((clientMessageId: string) => {
    const existingUrl = localPreviewUrlsRef.current.get(clientMessageId);
    if (existingUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(existingUrl);
    }
    localPreviewUrlsRef.current.delete(clientMessageId);
  }, []);

  const revokeAllLocalPreviews = useCallback(() => {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      localPreviewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    }
    localPreviewUrlsRef.current.clear();
    pendingAttachmentFilesRef.current.clear();
  }, []);

  identityRef.current = identity;
  isAuthorizedStoreOwnerRef.current = isAuthorizedStoreOwner;
  conversationsRef.current = conversations;
  messagesRef.current = messagesByConversationId;
  messagesLoadedRef.current = messagesLoadedByConversationId;

  const clearScheduledTimers = useCallback(() => {
    if (inboxRetryTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(inboxRetryTimerRef.current);
      inboxRetryTimerRef.current = null;
    }
  }, []);

  const resetMessagingState = useCallback(() => {
    clearScheduledTimers();
    revokeAllLocalPreviews();
    messageLoadRunnerRef.current?.reset();
    visibleConversationIdRef.current = null;
    messagesLoadedRef.current = {};
    oldestCursorByConvIdRef.current = {};
    hasMoreByConvIdRef.current = {};
    loadingOlderInFlightRef.current.clear();
    convTouchedAtRef.current.clear();
    readInFlightRef.current.clear();
    ackInFlightRef.current.clear();
    ackCheckedSignaturesRef.current.clear();
    fetchedSellersRef.current.clear();
    fetchedListingsRef.current.clear();
    inboxRefreshInFlightRef.current = null;
    inboxRetryAttemptRef.current = 0;
    initialInboxDoneRef.current = false;

    setConversations([]);
    setConversationsLoading(false);
    setConversationsError(null);
    setInboxHydrated(false);
    setMessagesByConversationId({});
    setMessagesLoadingByConversationId({});
    setMessagesLoadedByConversationId({});
    setMessagesLoadingOlderByConversationId({});
    setHasMoreMessagesByConversationId({});
    setMessagesErrorByConversationId({});
    setPendingUnreadMessages([]);
    setExtraSellersByUid({});
    setExtraListingsById({});
  }, [clearScheduledTimers, revokeAllLocalPreviews]);

  const handleAuthRecovery = useCallback(
    async (reason: string): Promise<boolean> => {
      if (!firebaseUser) return false;
      logMessagingDiagnostic('messaging.auth.recovery_attempt', {
        reason,
        accountTag: maskUserId(firebaseUser.uid),
      });
      try {
        const freshToken = await firebaseUser.getIdToken(true);
        await subscriptionRef.current?.updateAuthToken(freshToken);
        setSessionStatus('ready');
        setSessionError(null);
        return true;
      } catch (err) {
        setSessionStatus('error');
        setSessionError(
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Your messaging session expired. Please retry or sign in again.'
        );
        return false;
      }
    },
    [firebaseUser]
  );

  // Hydrate public seller metadata for conversations missing from local catalog state.
  useEffect(() => {
    if (!messagingEnabled || conversations.length === 0) return;

    const missingSellerUids = conversations
      .map((c) => c.sellerUid)
      .filter((uid) => !getSellerById(uid) && !fetchedSellersRef.current.has(uid));

    if (missingSellerUids.length === 0) return;
    missingSellerUids.forEach((uid) => fetchedSellersRef.current.add(uid));

    let active = true;
    void fetchPublicSellerProfilesByUids(missingSellerUids).then((map) => {
      if (!active || map.size === 0) return;
      setExtraSellersByUid((prev) => {
        const next = { ...prev };
        map.forEach((seller, uid) => {
          next[uid] = seller;
        });
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [messagingEnabled, conversations, getSellerById]);

  // Hydrate public listing details & thumbnails for conversations outside active catalog.
  useEffect(() => {
    if (!messagingEnabled || conversations.length === 0) return;

    const missingListingIds = conversations
      .map((c) => c.listingId)
      .filter((id) => {
        if (fetchedListingsRef.current.has(id)) return false;
        if (getProductById(id)) return false;
        if (sellerOwnListings.some((item) => item.id === id)) return false;
        return true;
      });

    if (missingListingIds.length === 0) return;
    missingListingIds.forEach((id) => fetchedListingsRef.current.add(id));

    let active = true;
    void fetchPublicListingsByIds(missingListingIds).then((map) => {
      if (!active || map.size === 0) return;
      setExtraListingsById((prev) => {
        const next = { ...prev };
        map.forEach((product, id) => {
          next[id] = product;
        });
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [messagingEnabled, conversations, getProductById, sellerOwnListings]);

  const ackConversationDelivery = useCallback(
    async (conversationId: string, uid: string, gen: number) => {
      if (ackInFlightRef.current.has(conversationId)) return;
      ackInFlightRef.current.add(conversationId);
      try {
        const service = getSupabaseMessagingService();
        const result = await service.ackDelivered(conversationId);
        if (authGenerationRef.current !== gen || identityRef.current?.firebaseUid !== uid) {
          return;
        }
        if (result.updatedCount > 0) {
          const nowIso = new Date().toISOString();
          const conv = conversationsRef.current.find((c) => c.id === conversationId);
          const isStoreSide = conv
            ? isStoreSideViewer(conv, uid, isAuthorizedStoreOwnerRef.current)
            : false;
          setMessagesByConversationId((prev) => {
            const list = prev[conversationId];
            if (!list) return prev;
            return {
              ...prev,
              [conversationId]: list.map((msg) => {
                const isIncoming =
                  msg.recipientUid === uid ||
                  (isStoreSide && Boolean(conv) && msg.senderUid === conv!.buyerUid);
                return isIncoming && msg.deliveryState === 'sent'
                  ? {
                      ...msg,
                      deliveryState: 'delivered',
                      deliveredAt: msg.deliveredAt ?? nowIso,
                    }
                  : msg;
              }),
            };
          });
        }
      } catch {
        // Non-fatal; Realtime and next inbox refresh reconcile delivery receipts.
      } finally {
        ackInFlightRef.current.delete(conversationId);
      }
    },
    []
  );

  const ackUnreadConversationsDelivery = useCallback(
    async (rows: readonly MarketplaceConversation[], uid: string, gen: number) => {
      const storeOwner = isAuthorizedStoreOwnerRef.current;
      const candidates = selectConversationsNeedingDeliveryAck(
        rows,
        uid,
        ackCheckedSignaturesRef.current,
        {
          maxConversations: 10,
          visibleConversationId: visibleConversationIdRef.current,
          isAuthorizedStoreOwner: storeOwner,
        }
      );

      for (const conv of candidates) {
        if (authGenerationRef.current !== gen || identityRef.current?.firebaseUid !== uid) {
          return;
        }
        const signature = buildDeliveryAckSignature(conv, uid, storeOwner);
        ackCheckedSignaturesRef.current.add(signature);
        await ackConversationDelivery(conv.id, uid, gen);
      }
    },
    [ackConversationDelivery]
  );

  const markConversationAsRead = useCallback(
    async (conversationId: string) => {
      const activeIdentity = identityRef.current;
      const gen = authGenerationRef.current;
      if (!messagingEnabled || !activeIdentity || !conversationId) return;

      const uid = activeIdentity.firebaseUid;
      const storeOwner = isAuthorizedStoreOwnerRef.current;
      const conv = conversationsRef.current.find((c) => c.id === conversationId);
      const isStoreSide = conv ? isStoreSideViewer(conv, uid, storeOwner) : false;
      const isIncomingMessage = (m: ClientMarketplaceMessage) =>
        m.recipientUid === uid ||
        (isStoreSide && Boolean(conv) && m.senderUid === conv!.buyerUid);
      const hasUnreadSummary = conv ? getUnreadCountForViewer(conv, uid, storeOwner) > 0 : true;
      const loadedMsgs = messagesRef.current[conversationId] ?? [];
      const hasUnreadLoaded = loadedMsgs.some(
        (m) => isIncomingMessage(m) && m.deliveryState !== 'read' && !m.optimistic
      );
      if (!hasUnreadSummary && !hasUnreadLoaded) return;
      if (readInFlightRef.current.has(conversationId)) return;

      readInFlightRef.current.add(conversationId);
      const readAtIso = new Date().toISOString();
      const watermark = getLatestReadWatermark(conv, loadedMsgs, uid, storeOwner);
      const watermarkMs = parseTimestampMs(watermark) || Date.now();

      try {
        const service = getSupabaseMessagingService();
        await service.markConversationRead(conversationId);

        if (authGenerationRef.current !== gen || identityRef.current?.firebaseUid !== uid) {
          return;
        }

        convTouchedAtRef.current.set(conversationId, Date.now());
        setPendingUnreadMessages((prev) =>
          prunePendingUnreadForConversation(prev, conversationId, watermarkMs)
        );

        setMessagesByConversationId((prev) => {
          const list = prev[conversationId];
          if (!list) return prev;
          return {
            ...prev,
            [conversationId]: list.map((msg) =>
              isIncomingMessage(msg) && msg.deliveryState !== 'read' && !msg.optimistic
                ? {
                    ...msg,
                    deliveryState: 'read',
                    deliveredAt: msg.deliveredAt ?? readAtIso,
                    readAt: msg.readAt ?? readAtIso,
                  }
                : msg
            ),
          };
        });

        setConversations((prev) =>
          prev.map((item) => {
            if (item.id !== conversationId) return item;
            if (item.buyerUid === uid) {
              return {
                ...item,
                buyerUnreadCount: 0,
                buyerLastReadAt: watermark,
              };
            }
            if (isStoreSideViewer(item, uid, storeOwner)) {
              return {
                ...item,
                sellerUnreadCount: 0,
                sellerLastReadAt: watermark,
              };
            }
            return item;
          })
        );
      } catch (err) {
        if (isMessagingAuthError(err)) {
          void handleAuthRecovery('mark_read_unauthorized');
        }
      } finally {
        readInFlightRef.current.delete(conversationId);
      }
    },
    [messagingEnabled, handleAuthRecovery]
  );

  const runInboxFetch = useCallback(
    async (reason: string, activeIdentity: MessagingIdentity, gen: number): Promise<void> => {
      if (authGenerationRef.current !== gen || identityRef.current?.firebaseUid !== activeIdentity.firebaseUid) {
        return;
      }

      if (inboxRefreshInFlightRef.current) {
        return inboxRefreshInFlightRef.current;
      }

      const fetchStartedAtMs = Date.now();
      const reqId = nextMessagingRequestId();
      const accountTag = maskUserId(activeIdentity.firebaseUid);

      setConversationsLoading(true);
      setConversationsError(null);

      const promise = (async () => {
        try {
          const service = getSupabaseMessagingService();
          const storeOwner = isAuthorizedStoreOwnerRef.current;
          const rows = storeOwner
            ? await service.fetchConversations(100, { isAuthorizedStoreOwner: true })
            : await service.fetchConversations(100);
          if (
            authGenerationRef.current !== gen ||
            identityRef.current?.firebaseUid !== activeIdentity.firebaseUid
          ) {
            return;
          }

          let nextSnapshot: MarketplaceConversation[] = [];
          setConversations((prev) => {
            nextSnapshot = reconcileConversationsSnapshot(prev, rows, {
              touchedAtById: convTouchedAtRef.current,
              fetchStartedAtMs,
            });
            return nextSnapshot;
          });
          setPendingUnreadMessages((prev) =>
            reconcilePendingUnreadMessages(
              prev,
              nextSnapshot,
              activeIdentity.firebaseUid,
              storeOwner
            )
          );
          setInboxHydrated(true);
          initialInboxDoneRef.current = true;
          inboxRetryAttemptRef.current = 0;

          void ackUnreadConversationsDelivery(nextSnapshot, activeIdentity.firebaseUid, gen);

          if (visibleConversationIdRef.current) {
            void markConversationAsRead(visibleConversationIdRef.current);
          }

          logMessagingDiagnostic('inbox.hydrate.success', {
            reqId,
            reason,
            accountTag,
            count: rows.length,
          });
        } catch (err) {
          if (
            authGenerationRef.current !== gen ||
            identityRef.current?.firebaseUid !== activeIdentity.firebaseUid
          ) {
            return;
          }

          if (isMessagingAuthError(err)) {
            const recovered = await handleAuthRecovery('inbox_fetch_auth_error');
            if (recovered) {
              inboxRefreshInFlightRef.current = null;
              return await runInboxFetch(`${reason}_retry`, activeIdentity, gen);
            }
          }

          const message =
            err instanceof Error && err.message.trim()
              ? err.message.trim()
              : 'Unable to load your conversations right now.';
          setConversationsError(message);

          if (!initialInboxDoneRef.current && inboxRetryAttemptRef.current < MAX_INBOX_HYDRATION_RETRIES) {
            const attempt = inboxRetryAttemptRef.current;
            inboxRetryAttemptRef.current += 1;
            const delayMs = INITIAL_INBOX_RETRY_MS * Math.pow(2, attempt);
            clearScheduledTimers();
            if (typeof window !== 'undefined') {
              inboxRetryTimerRef.current = window.setTimeout(() => {
                inboxRetryTimerRef.current = null;
                if (
                  authGenerationRef.current === gen &&
                  identityRef.current?.firebaseUid === activeIdentity.firebaseUid
                ) {
                  void runInboxFetch('auto_retry', activeIdentity, gen);
                }
              }, delayMs);
            }
          }
        } finally {
          if (authGenerationRef.current === gen) {
            setConversationsLoading(false);
          }
          inboxRefreshInFlightRef.current = null;
        }
      })();

      inboxRefreshInFlightRef.current = promise;
      return promise;
    },
    [ackUnreadConversationsDelivery, clearScheduledTimers, handleAuthRecovery, markConversationAsRead]
  );

  const refreshInbox = useCallback(async () => {
    const activeIdentity = identityRef.current;
    if (!messagingEnabled || !activeIdentity) return;
    await runInboxFetch('manual', activeIdentity, authGenerationRef.current);
  }, [messagingEnabled, runInboxFetch]);

  const handleAuthRecoveryRef = useRef(handleAuthRecovery);
  const markConversationAsReadRef = useRef(markConversationAsRead);
  const ackConversationDeliveryRef = useRef(ackConversationDelivery);

  handleAuthRecoveryRef.current = handleAuthRecovery;
  markConversationAsReadRef.current = markConversationAsRead;
  ackConversationDeliveryRef.current = ackConversationDelivery;

  if (!messageLoadRunnerRef.current) {
    messageLoadRunnerRef.current = createConversationMessageLoadRunner({
      getIdentityUid: () => identityRef.current?.firebaseUid ?? null,
      getAuthGeneration: () => authGenerationRef.current,
      isLoaded: (convId) => Boolean(messagesLoadedRef.current[convId]),
      fetchPage: async (convId) => {
        const service = getSupabaseMessagingService();
        return service.fetchMessagesPage(convId, { limit: 40 });
      },
      recoverAuth: (reason) => handleAuthRecoveryRef.current(reason),
      onStart: (convId) => {
        setMessagesLoadingByConversationId((prev) =>
          prev[convId] ? prev : { ...prev, [convId]: true }
        );
        setMessagesErrorByConversationId((prev) =>
          prev[convId] === null ? prev : { ...prev, [convId]: null }
        );
      },
      onSuccess: (convId, page, forced) => {
        oldestCursorByConvIdRef.current[convId] = page.oldestCursor;
        hasMoreByConvIdRef.current[convId] = page.hasMore;
        messagesLoadedRef.current = { ...messagesLoadedRef.current, [convId]: true };
        setHasMoreMessagesByConversationId((prev) => ({
          ...prev,
          [convId]: page.hasMore,
        }));
        setMessagesLoadedByConversationId((prev) =>
          prev[convId] ? prev : { ...prev, [convId]: true }
        );
        setMessagesErrorByConversationId((prev) =>
          prev[convId] === null ? prev : { ...prev, [convId]: null }
        );

        const merged = mergeMarketplaceMessages(
          messagesRef.current[convId] ?? [],
          page.messages,
          { preserveCommittedOutsidePage: forced }
        );
        setMessagesByConversationId((prev) => ({
          ...prev,
          [convId]: merged,
        }));

        const uid = identityRef.current?.firebaseUid;
        const gen = authGenerationRef.current;
        if (visibleConversationIdRef.current === convId) {
          void markConversationAsReadRef.current(convId);
        } else if (uid) {
          const conv = conversationsRef.current.find((c) => c.id === convId);
          const isStoreSide = conv
            ? isStoreSideViewer(conv, uid, isAuthorizedStoreOwnerRef.current)
            : false;
          if (
            merged.some((m) => {
              const isIncoming =
                m.recipientUid === uid ||
                (isStoreSide && Boolean(conv) && m.senderUid === conv!.buyerUid);
              return isIncoming && m.deliveryState === 'sent' && !m.optimistic;
            })
          ) {
            void ackConversationDeliveryRef.current(convId, uid, gen);
          }
        }
      },
      onError: (convId, message) => {
        if (!(messagesRef.current[convId]?.length)) {
          messagesLoadedRef.current = { ...messagesLoadedRef.current, [convId]: false };
          setMessagesLoadedByConversationId((prev) =>
            prev[convId] ? { ...prev, [convId]: false } : prev
          );
        }
        setMessagesErrorByConversationId((prev) => ({ ...prev, [convId]: message }));
      },
      onClearLoading: (convId) => {
        setMessagesLoadingByConversationId((prev) =>
          prev[convId] ? { ...prev, [convId]: false } : prev
        );
      },
    });
  }

  const loadConversationMessages = useCallback(
    async (conversationId: string, options?: { force?: boolean }) => {
      if (!messagingEnabled || !identityRef.current || !conversationId) return;
      await messageLoadRunnerRef.current?.load(conversationId, options);
    },
    [messagingEnabled]
  );

  const loadOlderConversationMessages = useCallback(
    async (conversationId: string) => {
      const activeIdentity = identityRef.current;
      const gen = authGenerationRef.current;
      if (!messagingEnabled || !activeIdentity || !conversationId) return;

      const cursor = oldestCursorByConvIdRef.current[conversationId];
      const hasMore = hasMoreByConvIdRef.current[conversationId];
      if (!cursor || !hasMore || loadingOlderInFlightRef.current.has(conversationId)) return;

      const uid = activeIdentity.firebaseUid;
      loadingOlderInFlightRef.current.add(conversationId);
      setMessagesLoadingOlderByConversationId((prev) => ({ ...prev, [conversationId]: true }));

      try {
        const service = getSupabaseMessagingService();
        const page = await service.fetchMessagesPage(conversationId, {
          limit: 40,
          before: cursor,
        });
        if (authGenerationRef.current !== gen || identityRef.current?.firebaseUid !== uid) {
          return;
        }

        oldestCursorByConvIdRef.current[conversationId] = page.oldestCursor ?? cursor;
        hasMoreByConvIdRef.current[conversationId] = page.hasMore;
        setHasMoreMessagesByConversationId((prev) => ({
          ...prev,
          [conversationId]: page.hasMore,
        }));

        setMessagesByConversationId((prev) => ({
          ...prev,
          [conversationId]: mergeMarketplaceMessages(
            prev[conversationId] ?? [],
            page.messages,
            { preserveCommittedOutsidePage: true }
          ),
        }));
      } catch (err) {
        if (isMessagingAuthError(err)) {
          void handleAuthRecovery('load_older_messages_auth_error');
        }
      } finally {
        loadingOlderInFlightRef.current.delete(conversationId);
        if (authGenerationRef.current === gen) {
          setMessagesLoadingOlderByConversationId((prev) => ({
            ...prev,
            [conversationId]: false,
          }));
        }
      }
    },
    [messagingEnabled, handleAuthRecovery]
  );

  const setVisibleConversationId = useCallback(
    (conversationId: string | null) => {
      const cleanId = conversationId?.trim() || null;
      visibleConversationIdRef.current = cleanId;
      if (cleanId && identityRef.current && isValidConversationUuid(cleanId)) {
        const alreadyLoaded = Boolean(messagesLoadedRef.current[cleanId]);
        void loadConversationMessages(cleanId, { force: alreadyLoaded });
        void markConversationAsRead(cleanId);
      }
    },
    [loadConversationMessages, markConversationAsRead]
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
    }): Promise<MarketplaceConversation> => {
      const activeIdentity = identityRef.current;
      const gen = authGenerationRef.current;
      if (!messagingEnabled || !activeIdentity) {
        throw new Error('Sign in to start a conversation.');
      }
      if (sellerUid === activeIdentity.firebaseUid) {
        throw new Error('You cannot start a conversation with yourself on your own listing.');
      }

      try {
        const service = getSupabaseMessagingService();
        const conv = await service.openOrGetConversation({
          listingId,
          listingTitleHint: listingTitle,
        });

        if (
          authGenerationRef.current !== gen ||
          identityRef.current?.firebaseUid !== activeIdentity.firebaseUid
        ) {
          return conv;
        }

        convTouchedAtRef.current.set(conv.id, Date.now());
        setConversations((prev) => upsertConversationRecord(prev, conv));
        void loadConversationMessages(conv.id);
        return conv;
      } catch (err) {
        if (isMessagingAuthError(err)) {
          await handleAuthRecovery('open_conversation_auth_error');
        }
        throw err;
      }
    },
    [messagingEnabled, loadConversationMessages, handleAuthRecovery]
  );

  const sendConversationMessage = useCallback(
    async (
      conversationId: string,
      body: string,
      options?: { retryClientMessageId?: string; attachmentFile?: File | null }
    ): Promise<boolean> => {
      const activeIdentity = identityRef.current;
      const gen = authGenerationRef.current;
      if (!messagingEnabled || !activeIdentity) {
        throw new Error('Sign in to send a message.');
      }

      const trimmed = body.trim();
      const clientMessageId = options?.retryClientMessageId || generateClientMessageId();
      const existingFailed = options?.retryClientMessageId
        ? (messagesRef.current[conversationId] ?? []).find(
            (m) =>
              m.clientMessageId === options.retryClientMessageId ||
              m.id === options.retryClientMessageId
          )
        : undefined;

      const existingUploadedAttachment =
        existingFailed?.attachmentKey &&
        existingFailed.attachmentMime &&
        existingFailed.attachmentSizeBytes
          ? {
              key: existingFailed.attachmentKey,
              mime: existingFailed.attachmentMime as MediaImageMimeType,
              sizeBytes: existingFailed.attachmentSizeBytes,
            }
          : null;

      const attachmentFile =
        options?.attachmentFile ??
        (options?.retryClientMessageId
          ? pendingAttachmentFilesRef.current.get(options.retryClientMessageId) ?? null
          : null);

      if (attachmentFile && !existingUploadedAttachment) {
        const validationErr = validateMediaFile(attachmentFile);
        if (validationErr) {
          throw new Error(validationErr);
        }
      }

      if (!trimmed && !attachmentFile && !existingUploadedAttachment) {
        return false;
      }

      let previewUrl =
        localPreviewUrlsRef.current.get(clientMessageId) ??
        existingFailed?.localPreviewUrl ??
        null;
      if (!previewUrl && attachmentFile && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        previewUrl = URL.createObjectURL(attachmentFile);
        localPreviewUrlsRef.current.set(clientMessageId, previewUrl);
      }
      if (attachmentFile && !existingUploadedAttachment) {
        pendingAttachmentFilesRef.current.set(clientMessageId, attachmentFile);
      }

      const conv = conversationsRef.current.find((c) => c.id === conversationId);
      const uid = activeIdentity.firebaseUid;
      const recipientUid = conv
        ? conv.buyerUid === uid
          ? conv.sellerUid
          : conv.buyerUid
        : '';
      const nowIso = existingFailed?.createdAt ?? new Date().toISOString();

      const optimisticMsg: ClientMarketplaceMessage = {
        id: existingFailed?.id ?? clientMessageId,
        conversationId,
        senderUid: uid,
        recipientUid,
        body: trimmed,
        clientMessageId,
        attachmentKey: existingUploadedAttachment?.key ?? null,
        attachmentUrl: null,
        attachmentMime: existingUploadedAttachment?.mime ?? (attachmentFile?.type || null),
        attachmentSizeBytes:
          existingUploadedAttachment?.sizeBytes ?? (attachmentFile?.size || null),
        createdAt: nowIso,
        deliveredAt: null,
        readAt: null,
        deliveryState: 'sending',
        optimistic: true,
        sendError: null,
        localPreviewUrl: previewUrl,
      };

      setMessagesByConversationId((prev) => ({
        ...prev,
        [conversationId]: upsertMarketplaceMessage(prev[conversationId] ?? [], optimisticMsg),
      }));

      let uploadedAttachment = existingUploadedAttachment;
      try {
        if (!uploadedAttachment && attachmentFile) {
          const uploaded = await getMediaClient().uploadMessageAttachment(
            attachmentFile,
            conversationId
          );
          if (authGenerationRef.current !== gen || identityRef.current?.firebaseUid !== uid) {
            return false;
          }
          uploadedAttachment = {
            key: uploaded.key,
            mime: uploaded.contentType,
            sizeBytes: uploaded.sizeBytes,
          };
          pendingAttachmentFilesRef.current.delete(clientMessageId);
        }

        const service = getSupabaseMessagingService();
        const result = await service.sendMessage({
          conversationId,
          body: trimmed,
          clientMessageId,
          attachment: uploadedAttachment,
        });

        if (authGenerationRef.current !== gen || identityRef.current?.firebaseUid !== uid) {
          return false;
        }

        pendingAttachmentFilesRef.current.delete(clientMessageId);
        revokeLocalPreviewUrl(clientMessageId);
        convTouchedAtRef.current.set(conversationId, Date.now());
        setMessagesByConversationId((prev) => ({
          ...prev,
          [conversationId]: upsertMarketplaceMessage(prev[conversationId] ?? [], {
            ...result.message,
            optimistic: false,
            sendError: null,
            localPreviewUrl: null,
          }),
        }));

        const previewLabel = trimmed ? trimmed.slice(0, 160) : '[Photo attachment]';
        setConversations((prev) => {
          const existing = prev.find((item) => item.id === conversationId);
          if (!existing) return prev;
          return upsertConversationRecord(prev, {
            ...existing,
            lastMessageAt:
              parseTimestampMs(existing.lastMessageAt) > parseTimestampMs(result.message.createdAt)
                ? existing.lastMessageAt
                : result.message.createdAt,
            lastMessagePreview: previewLabel,
            lastMessageSenderUid: uid,
          });
        });
        return true;
      } catch (err) {
        if (authGenerationRef.current !== gen || identityRef.current?.firebaseUid !== uid) {
          return false;
        }

        if (isMessagingAuthError(err)) {
          void handleAuthRecovery('send_message_auth_error');
        }

        const errorText =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : 'Message could not be sent.';

        setMessagesByConversationId((prev) => {
          const list = prev[conversationId] ?? [];
          return {
            ...prev,
            [conversationId]: list.map((msg) =>
              msg.clientMessageId === clientMessageId || msg.id === clientMessageId
                ? {
                    ...msg,
                    attachmentKey: uploadedAttachment?.key ?? msg.attachmentKey,
                    attachmentMime: uploadedAttachment?.mime ?? msg.attachmentMime,
                    attachmentSizeBytes:
                      uploadedAttachment?.sizeBytes ?? msg.attachmentSizeBytes,
                    deliveryState: 'failed',
                    optimistic: true,
                    sendError: errorText,
                  }
                : msg
            ),
          };
        });
        return false;
      }
    },
    [messagingEnabled, handleAuthRecovery, revokeLocalPreviewUrl]
  );

  const discardFailedMessage = useCallback(
    async (conversationId: string, clientMessageId: string): Promise<void> => {
      const uid = identityRef.current?.firebaseUid;
      const list = messagesRef.current[conversationId] ?? [];
      const target = list.find(
        (m) =>
          (m.clientMessageId === clientMessageId || m.id === clientMessageId) &&
          m.deliveryState === 'failed'
      );

      pendingAttachmentFilesRef.current.delete(clientMessageId);
      revokeLocalPreviewUrl(clientMessageId);

      setMessagesByConversationId((prev) => ({
        ...prev,
        [conversationId]: (prev[conversationId] ?? []).filter(
          (m) => m.clientMessageId !== clientMessageId && m.id !== clientMessageId
        ),
      }));

      if (
        target?.attachmentKey &&
        uid &&
        isValidR2MediaKey(target.attachmentKey, 'messages', uid)
      ) {
        try {
          await getMediaClient().deleteMedia(target.attachmentKey, {
            ignoreNotFound: true,
          });
        } catch {
          // Best-effort cleanup of orphaned R2 chat attachment
        }
      }
    },
    [revokeLocalPreviewUrl]
  );

  const markAllConversationsRead = useCallback(async () => {
    const activeIdentity = identityRef.current;
    if (!messagingEnabled || !activeIdentity) return;

    const storeOwner = isAuthorizedStoreOwnerRef.current;
    const unreadConvs = conversationsRef.current.filter(
      (c) => getUnreadCountForViewer(c, activeIdentity.firebaseUid, storeOwner) > 0
    );
    await Promise.allSettled(unreadConvs.map((c) => markConversationAsRead(c.id)));
  }, [messagingEnabled, markConversationAsRead]);

  // Resolve single-store owner authorization from the database (never by email).
  useEffect(() => {
    if (!messagingEnabled || authLoading || !firebaseUid) {
      setStoreOwnerAuthState({ uid: null, authorized: false, resolved: true });
      return;
    }

    let active = true;
    setStoreOwnerAuthState((prev) =>
      prev.uid === firebaseUid && prev.resolved
        ? prev
        : { uid: firebaseUid, authorized: false, resolved: false }
    );

    void checkCurrentSellerAuthorization()
      .then((result) => {
        if (!active) return;
        setStoreOwnerAuthState({
          uid: firebaseUid,
          authorized: result.status === 'authorized' && result.isAuthorizedSeller === true,
          resolved: true,
        });
      })
      .catch(() => {
        if (!active) return;
        // Fail closed: customer messaging remains available, store escalation stays off.
        setStoreOwnerAuthState({
          uid: firebaseUid,
          authorized: false,
          resolved: true,
        });
      });

    return () => {
      active = false;
    };
  }, [messagingEnabled, authLoading, firebaseUid, sessionAttempt]);

  // Reset & initialize messaging lifecycle strictly tied to Firebase Auth user.
  useEffect(() => {
    authGenerationRef.current += 1;
    const gen = authGenerationRef.current;

    if (subscriptionRef.current) {
      const prevSub = subscriptionRef.current;
      subscriptionRef.current = null;
      void prevSub.unsubscribe();
    }

    resetMessagingState();

    if (!messagingEnabled || authLoading || !firebaseUser) {
      setSessionStatus('idle');
      setSessionError(null);
      return;
    }

    if (!isStoreOwnerAuthResolved) {
      setSessionStatus('idle');
      setSessionError(null);
      return;
    }

    const activeIdentity: MessagingIdentity = { firebaseUid: firebaseUser.uid };
    setSessionStatus('ready');
    setSessionError(null);

    logMessagingDiagnostic('messaging.session.ready', {
      accountTag: maskUserId(firebaseUser.uid),
      attempt: sessionAttempt,
    });

    void runInboxFetch('session_ready', activeIdentity, gen);

    let fallbackController: ReturnType<typeof createRealtimePollingController> | null = null;

    const subscription = subscribeToSupabaseMessaging({
      uid: firebaseUser.uid,
      isAuthorizedStoreOwner,
      getIdToken: () => firebaseUser.getIdToken(false),
      onConversationChange: (_eventType, row) => {
        if (
          authGenerationRef.current !== gen ||
          identityRef.current?.firebaseUid !== firebaseUser.uid
        ) {
          return;
        }
        if (
          !isConversationParticipantOrStoreOwner(
            row,
            firebaseUser.uid,
            isAuthorizedStoreOwner
          )
        ) {
          return;
        }

        convTouchedAtRef.current.set(row.id, Date.now());
        let nextConversations: MarketplaceConversation[] = [];
        setConversations((prev) => {
          nextConversations = upsertConversationRecord(prev, row);
          return nextConversations;
        });
        setPendingUnreadMessages((prev) =>
          reconcilePendingUnreadMessages(
            prev,
            nextConversations,
            firebaseUser.uid,
            isAuthorizedStoreOwner
          )
        );

        const isVisible = visibleConversationIdRef.current === row.id;
        const viewerUnread = getUnreadCountForViewer(
          row,
          firebaseUser.uid,
          isAuthorizedStoreOwner
        );
        if (isVisible && viewerUnread > 0) {
          void markConversationAsRead(row.id);
        } else if (
          !isVisible &&
          viewerUnread > 0 &&
          row.lastMessageSenderUid !== firebaseUser.uid
        ) {
          const signature = buildDeliveryAckSignature(
            row,
            firebaseUser.uid,
            isAuthorizedStoreOwner
          );
          if (!ackCheckedSignaturesRef.current.has(signature)) {
            ackCheckedSignaturesRef.current.add(signature);
            void ackConversationDelivery(row.id, firebaseUser.uid, gen);
          }
        }
      },
      onMessageChange: (_eventType, row) => {
        if (
          authGenerationRef.current !== gen ||
          identityRef.current?.firebaseUid !== firebaseUser.uid
        ) {
          return;
        }
        if (
          !isAuthorizedStoreOwner &&
          row.senderUid !== firebaseUser.uid &&
          row.recipientUid !== firebaseUser.uid
        ) {
          return;
        }

        convTouchedAtRef.current.set(row.conversationId, Date.now());
        setMessagesByConversationId((prev) => {
          const existing = prev[row.conversationId];
          const shouldSeed =
            Boolean(existing) || visibleConversationIdRef.current === row.conversationId;
          if (!shouldSeed) return prev;
          return {
            ...prev,
            [row.conversationId]: upsertMarketplaceMessage(existing ?? [], row),
          };
        });

        const conv = conversationsRef.current.find((c) => c.id === row.conversationId);
        const isIncoming =
          row.recipientUid === firebaseUser.uid ||
          (isAuthorizedStoreOwner &&
            (conv
              ? conv.buyerUid !== firebaseUser.uid && row.senderUid === conv.buyerUid
              : row.senderUid !== firebaseUser.uid));
        const isVisible = visibleConversationIdRef.current === row.conversationId;

        if (isIncoming && row.deliveryState !== 'read') {
          if (isVisible) {
            void markConversationAsRead(row.conversationId);
          } else {
            setPendingUnreadMessages((prev) =>
              recordPendingUnreadMessage(prev, {
                message: row,
                viewerUid: firebaseUser.uid,
                conversations: conversationsRef.current,
                visibleConversationId: visibleConversationIdRef.current,
                isAuthorizedStoreOwner,
              })
            );
            if (row.deliveryState === 'sent') {
              void ackConversationDelivery(row.conversationId, firebaseUser.uid, gen);
            }
          }
        }

        // Refresh inbox if a brand-new conversation's first message arrived before the conversation row.
        const conversationKnown = Boolean(conv);
        if (!conversationKnown) {
          void runInboxFetch('new_conversation_message', activeIdentity, gen);
        }
      },
      onStatusChange: (status) => {
        if (authGenerationRef.current !== gen) return;
        if (status === 'SUBSCRIBED') {
          fallbackController?.setHealthy(true);
          if (initialInboxDoneRef.current) {
            void runInboxFetch('realtime_reconcile', activeIdentity, gen);
            if (visibleConversationIdRef.current) {
              void loadConversationMessages(visibleConversationIdRef.current, { force: true });
            }
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          fallbackController?.setHealthy(false);
        }
      },
      onError: () => {
        if (authGenerationRef.current !== gen) return;
        fallbackController?.setHealthy(false);
      },
    });

    subscriptionRef.current = subscription;

    fallbackController = createRealtimePollingController({
      baseDelayMs: 3000,
      maxDelayMs: 30000,
      onPoll: async () => {
        if (
          authGenerationRef.current !== gen ||
          identityRef.current?.firebaseUid !== firebaseUser.uid
        ) {
          return;
        }
        await runInboxFetch('degraded_backoff_poll', activeIdentity, gen);
        if (visibleConversationIdRef.current) {
          await loadConversationMessages(visibleConversationIdRef.current, { force: true });
        }
      },
    });

    // Keep Supabase Realtime WebSocket auth synchronized with Firebase ID token refreshes.
    let detachTokenListener: (() => void) | undefined;
    try {
      detachTokenListener = onIdTokenChanged(getFirebaseAuth(), (tokenUser) => {
        if (!tokenUser || tokenUser.uid !== firebaseUser.uid) return;
        void tokenUser.getIdToken(false).then((freshToken) => {
          if (authGenerationRef.current === gen) {
            void subscription.updateAuthToken(freshToken);
          }
        });
      });
    } catch {
      // Ignore in test environments where Firebase client is not initialized
    }

    const handleVisibilityOrOnline = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void runInboxFetch('visibility_or_online', activeIdentity, gen);
      if (visibleConversationIdRef.current) {
        void loadConversationMessages(visibleConversationIdRef.current, { force: true });
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleVisibilityOrOnline);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrOnline);
    }

    return () => {
      detachTokenListener?.();
      fallbackController?.stop();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleVisibilityOrOnline);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      }
      if (subscriptionRef.current === subscription) {
        subscriptionRef.current = null;
      }
      void subscription.unsubscribe();
    };
  }, [
    messagingEnabled,
    authLoading,
    firebaseUser,
    isAuthorizedStoreOwner,
    isStoreOwnerAuthResolved,
    sessionAttempt,
    resetMessagingState,
    runInboxFetch,
    loadConversationMessages,
    markConversationAsRead,
    ackConversationDelivery,
  ]);

  const retrySession = useCallback(() => {
    setSessionError(null);
    setSessionStatus('idle');
    setSessionAttempt((n) => n + 1);
  }, []);

  const unreadMessagesCount = useMemo(() => {
    if (!messagingEnabled) return localUnreadMessagesCount;
    if (!identity) return 0;
    return computeGlobalUnreadCount(
      conversations,
      identity.firebaseUid,
      pendingUnreadMessages,
      isAuthorizedStoreOwner
    );
  }, [
    messagingEnabled,
    localUnreadMessagesCount,
    identity,
    conversations,
    pendingUnreadMessages,
    isAuthorizedStoreOwner,
  ]);

  const getSellerMetadata = useCallback(
    (sellerUid: string): Seller | undefined =>
      getSellerById(sellerUid) ?? extraSellersByUid[sellerUid],
    [getSellerById, extraSellersByUid]
  );

  const resolveConversationListing = useCallback(
    (conversation: MarketplaceConversation, hintTitle?: string | null) =>
      resolveConversationListingContext({
        conversation,
        catalogProduct: getProductById(conversation.listingId),
        sellerOwnProduct:
          sellerOwnListings.find((item) => item.id === conversation.listingId) ?? null,
        fetchedProduct: extraListingsById[conversation.listingId] ?? null,
        hintTitle,
      }),
    [getProductById, sellerOwnListings, extraListingsById]
  );

  const value = useMemo<MessagingContextValue>(
    () => ({
      messagingEnabled,
      identity,
      sessionStatus,
      sessionError,
      retrySession,
      conversations,
      conversationsLoading,
      conversationsError,
      inboxHydrated,
      refreshInbox,
      messagesByConversationId,
      messagesLoadingByConversationId,
      messagesLoadedByConversationId,
      messagesLoadingOlderByConversationId,
      hasMoreMessagesByConversationId,
      messagesErrorByConversationId,
      loadConversationMessages,
      loadOlderConversationMessages,
      setVisibleConversationId,
      openConversationForListing,
      sendConversationMessage,
      discardFailedMessage,
      markConversationAsRead,
      markAllConversationsRead,
      unreadMessagesCount,
      getSellerMetadata,
      resolveConversationListing,
    }),
    [
      messagingEnabled,
      identity,
      sessionStatus,
      sessionError,
      retrySession,
      conversations,
      conversationsLoading,
      conversationsError,
      inboxHydrated,
      refreshInbox,
      messagesByConversationId,
      messagesLoadingByConversationId,
      messagesLoadedByConversationId,
      messagesLoadingOlderByConversationId,
      hasMoreMessagesByConversationId,
      messagesErrorByConversationId,
      loadConversationMessages,
      loadOlderConversationMessages,
      setVisibleConversationId,
      openConversationForListing,
      sendConversationMessage,
      discardFailedMessage,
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
