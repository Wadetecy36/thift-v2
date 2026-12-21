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
  applyConversationRealtimeEvent,
  applyLocalMarkConversationRead,
  applyMessageRealtimeEvent,
  computeGlobalUnreadMessagesCount,
  createEmptyMessagingUnreadSyncState,
  fetchPublicListingsByIds,
  fetchPublicSellerProfilesByUids,
  generateClientTempId,
  getAppwriteMessagingService,
  getLatestReadWatermark,
  getUnreadCountForViewer,
  hydrateConversationListingSnapshot,
  mergeAppwriteMessages,
  MessagingClientError,
  reconcileFetchedConversation,
  reconcileFetchedConversationsList,
  resolveConversationListingContext,
  sortConversationsDesc,
  subscribeToAppwriteMessaging,
  upsertAppwriteMessage,
  type ClientMessageItem,
  type ConversationRecord,
  type MessagingUnreadSyncState,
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

  const [syncState, setSyncState] = useState<MessagingUnreadSyncState>(() =>
    createEmptyMessagingUnreadSyncState()
  );
  const conversations = syncState.conversations;
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [conversationsError, setConversationsError] = useState<string | null>(null);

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

  const identityRef = useRef<AppwriteMessagingIdentity | null>(null);
  identityRef.current = identity;

  const conversationsRef = useRef<ConversationRecord[]>([]);
  conversationsRef.current = conversations;

  const messagesRef = useRef<Record<string, ClientMessageItem[]>>({});
  messagesRef.current = messagesByConversationId;

  const visibleConversationIdRef = useRef<string | null>(null);
  visibleConversationIdRef.current = visibleConversationId;

  const extraSellersRef = useRef<Record<string, Seller>>({});
  extraSellersRef.current = extraSellersByUid;

  const extraListingsRef = useRef<Record<string, Product>>({});
  extraListingsRef.current = extraListingsById;

  const attemptedListingIdsRef = useRef<Set<string>>(new Set());
  const hintTitlesByListingIdRef = useRef<Record<string, string>>({});

  const markingReadRef = useRef<Set<string>>(new Set());
  const ackingIdsRef = useRef<Set<string>>(new Set());
  const inFlightConvFetchesRef = useRef<Set<string>>(new Set());

  const retrySession = useCallback(() => {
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
    async (conversationId: string, messages: readonly ClientMessageItem[], currentAppwriteId: string) => {
      const toAck = messages
        .filter(
          (m) =>
            !m.optimistic &&
            m.recipientAppwriteId === currentAppwriteId &&
            m.deliveryState === 'sent' &&
            !ackingIdsRef.current.has(m.$id)
        )
        .map((m) => m.$id);

      if (toAck.length === 0) return;

      toAck.forEach((id) => ackingIdsRef.current.add(id));
      try {
        const service = getAppwriteMessagingService();
        const result = await service.ackDelivered({ conversationId, messageIds: toAck });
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
      } catch {
        // Non-fatal background delivery receipt; will retry on next sync
      } finally {
        toAck.forEach((id) => ackingIdsRef.current.delete(id));
      }
    },
    []
  );

  const markConversationAsRead = useCallback(async (conversationId: string) => {
    const activeIdentity = identityRef.current;
    if (!activeIdentity) return;
    if (markingReadRef.current.has(conversationId)) return;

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

    if (unreadForViewer === 0 && !hasUnreadIncoming) return;

    const watermark = getLatestReadWatermark(
      conv,
      loadedMsgs,
      activeIdentity.appwriteUserId
    );

    markingReadRef.current.add(conversationId);
    try {
      const service = getAppwriteMessagingService();
      const result = await service.markConversationRead({
        conversationId,
        readUpToCreatedAt: watermark,
      });

      const readAtIso = new Date().toISOString();
      const watermarkMs = Date.parse(watermark);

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

      setSyncState((prev) =>
        applyLocalMarkConversationRead(prev, {
          conversationId,
          viewerAppwriteId: activeIdentity.appwriteUserId,
          unreadCount: result.unreadCount,
          readAtIso,
        })
      );
    } catch {
      // Allow subsequent focus/view attempts to retry read receipt cleanly
    } finally {
      markingReadRef.current.delete(conversationId);
    }
  }, []);

  const syncConversationById = useCallback(
    async (conversationId: string) => {
      const activeIdentity = identityRef.current;
      if (!appwriteEnabled || !activeIdentity || !conversationId) return;
      if (inFlightConvFetchesRef.current.has(conversationId)) return;

      inFlightConvFetchesRef.current.add(conversationId);
      const requestStartedAtMs = Date.now();
      try {
        const service = getAppwriteMessagingService();
        const row = await service.fetchConversationById(conversationId);
        if (!row) return;
        const hydrated = hydrateConversationListingSnapshot(
          row,
          hintTitlesByListingIdRef.current[row.listingId]
        );
        setSyncState((prev) =>
          reconcileFetchedConversation(prev, hydrated, {
            viewerAppwriteId: activeIdentity.appwriteUserId,
            requestStartedAtMs,
          })
        );
      } catch {
        // Non-fatal: pending unread count remains preserved until next refreshInbox sync
      } finally {
        inFlightConvFetchesRef.current.delete(conversationId);
      }
    },
    [appwriteEnabled]
  );

  const refreshInbox = useCallback(
    async (options?: { silent?: boolean }) => {
      const activeIdentity = identityRef.current;
      if (!appwriteEnabled || !activeIdentity) return;

      if (!options?.silent) {
        setConversationsLoading(true);
      }
      setConversationsError(null);
      const requestStartedAtMs = Date.now();
      try {
        const service = getAppwriteMessagingService();
        const rows = await service.fetchConversations(activeIdentity.appwriteUserId);
        const hydratedRows = rows.map((row) =>
          hydrateConversationListingSnapshot(row, hintTitlesByListingIdRef.current[row.listingId])
        );
        setSyncState((prev) =>
          reconcileFetchedConversationsList(prev, hydratedRows, {
            viewerAppwriteId: activeIdentity.appwriteUserId,
            requestStartedAtMs,
          })
        );
      } catch (err) {
        setConversationsError(
          formatMessagingError(err, 'Unable to load your conversations right now.')
        );
      } finally {
        if (!options?.silent) {
          setConversationsLoading(false);
        }
      }
    },
    [appwriteEnabled]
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

  // Synchronize Appwrite session with Firebase Auth state.
  useEffect(() => {
    if (!appwriteEnabled) return;
    if (authLoading) return;

    const resetSessionLocalState = () => {
      setIdentity(null);
      setSessionError(null);
      setSyncState(createEmptyMessagingUnreadSyncState());
      setConversationsError(null);
      setConversationsLoading(false);
      setMessagesByConversationId({});
      setMessagesLoadingByConversationId({});
      setMessagesErrorByConversationId({});
      setVisibleConversationIdState(null);
      setExtraListingsById({});
      attemptedListingIdsRef.current.clear();
      hintTitlesByListingIdRef.current = {};
      markingReadRef.current.clear();
      ackingIdsRef.current.clear();
      inFlightConvFetchesRef.current.clear();
    };

    if (!firebaseUser) {
      resetSessionLocalState();
      setSessionStatus('idle');
      void clearAppwriteSession();
      return;
    }

    let cancelled = false;
    if (identityRef.current && identityRef.current.firebaseUid !== firebaseUser.uid) {
      resetSessionLocalState();
    }
    setSessionStatus('authenticating');
    setSessionError(null);

    void ensureAppwriteSession(firebaseUser)
      .then((nextIdentity) => {
        if (cancelled) return;
        setIdentity(nextIdentity);
        setSessionStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setIdentity(null);
        setSessionStatus('error');
        setSessionError(
          formatMessagingError(err, 'Could not connect to messaging right now. Please try again.')
        );
      });

    return () => {
      cancelled = true;
    };
  }, [appwriteEnabled, authLoading, firebaseUser, sessionAttempt]);

  // Load inbox, subscribe to realtime updates, and maintain foreground sync when Appwrite session is ready.
  useEffect(() => {
    if (!appwriteEnabled || sessionStatus !== 'ready' || !identity) return;

    void refreshInbox();

    const unsubscribe = subscribeToAppwriteMessaging({
      onConversationChange: (eventType, row) => {
        if (
          eventType !== 'delete' &&
          row.buyerAppwriteId !== identity.appwriteUserId &&
          row.sellerAppwriteId !== identity.appwriteUserId
        ) {
          return;
        }
        const normalized = hydrateConversationListingSnapshot(
          row,
          hintTitlesByListingIdRef.current[row.listingId]
        );
        setSyncState((prev) =>
          applyConversationRealtimeEvent(prev, eventType, normalized, identity.appwriteUserId)
        );
      },
      onMessageChange: (eventType, row) => {
        if (eventType === 'delete') return;
        const isParticipant =
          row.senderAppwriteId === identity.appwriteUserId ||
          row.recipientAppwriteId === identity.appwriteUserId;
        if (!isParticipant) return;

        const recordedAtMs = Date.now();
        setSyncState((prev) =>
          applyMessageRealtimeEvent(prev, eventType, row, {
            viewerAppwriteId: identity.appwriteUserId,
            visibleConversationId: visibleConversationIdRef.current,
            recordedAtMs,
          })
        );

        const knownConversation = conversationsRef.current.find((c) => c.$id === row.conversationId);
        if (!knownConversation || !knownConversation.lastMessageAt) {
          void syncConversationById(row.conversationId);
        }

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
          if (visibleConversationIdRef.current === row.conversationId) {
            void markConversationAsRead(row.conversationId);
          } else if (row.deliveryState === 'sent') {
            void ackIncomingSentMessages(
              row.conversationId,
              [{ ...row, optimistic: false }],
              identity.appwriteUserId
            );
          }
        }
      },
      onSocketOpen: () => {
        void refreshInbox({ silent: true });
        if (visibleConversationIdRef.current) {
          void loadConversationMessages(visibleConversationIdRef.current);
        }
      },
    });

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void refreshInbox({ silent: true });
      if (visibleConversationIdRef.current) {
        void loadConversationMessages(visibleConversationIdRef.current);
      }
    };

    const intervalMs = 60000;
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
    syncConversationById,
    loadConversationMessages,
    markConversationAsRead,
    ackIncomingSentMessages,
  ]);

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
        setIdentity(verifiedIdentity);
        setSessionStatus('ready');
      }

      const service = getAppwriteMessagingService();
      const requestStartedAtMs = Date.now();
      const result = await service.openOrGetConversation({ sellerUid, listingId });
      const normalized = hydrateConversationListingSnapshot(
        result.conversation,
        cleanHintTitle ?? hintTitlesByListingIdRef.current[result.conversation.listingId]
      );
      attemptedListingIdsRef.current.delete(normalized.listingId);
      setSyncState((prev) =>
        reconcileFetchedConversation(prev, normalized, {
          viewerAppwriteId: verifiedIdentity.appwriteUserId,
          requestStartedAtMs,
        })
      );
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
        const requestStartedAtMs = Date.now();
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
        setSyncState((prev) =>
          reconcileFetchedConversation(prev, normalizedConv, {
            viewerAppwriteId: activeIdentity.appwriteUserId,
            requestStartedAtMs,
          })
        );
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
    return computeGlobalUnreadMessagesCount(syncState, identity.appwriteUserId);
  }, [appwriteEnabled, demoUnreadMessagesCount, identity, syncState]);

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
