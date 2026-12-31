import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onIdTokenChanged } from 'firebase/auth';
import {
  INITIAL_MESSAGES,
  INITIAL_OFFERS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_REVIEWS,
  INITIAL_SELLERS,
} from '../data/mockData';
import { formatCedi, generateOrderReference } from '../lib/format';
import { getFirebaseAuth } from '../lib/firebase/client';
import {
  acceptOfferDecision,
  createOfferDecision,
  DEFAULT_NOTIFICATION_PREFERENCES,
  getActiveAcceptedOfferForBuyer,
  isProductReservedForAnotherBuyer as checkReservedForAnotherBuyer,
  normalizeCondition,
  normalizeNotificationPreferences,
  validateCartBeforeCheckout,
} from '../lib/marketplaceRules';
import { mergeToastQueue, NotificationToastTracker } from '../lib/notificationToasts';
import { createRealtimePollingController } from '../lib/realtime/backoff';
import { realtimeDiagnostics } from '../lib/realtime/diagnostics';
import { upsertChatMessage } from '../lib/realtime/messaging';
import { clearRecentSearches } from '../lib/recommendations';
import { useRouter } from '../lib/router';
import { readSupabaseConfig, type SupabaseEnvironment } from '../lib/supabase/client';
import {
  fetchPublicListingById,
  fetchPublicStorefrontCatalog,
  removePublicProduct,
  subscribeToPublicListings,
  upsertPublicProduct,
  upsertPublicSeller,
  type InventoryImageMutation,
} from '../lib/supabase/inventory';
import {
  applyMarkAllNotificationsRead,
  applyMarkNotificationRead,
  clearRealtimeAuth,
  clearUserNotifications,
  countUnreadNotifications,
  deleteUserNotification,
  fetchUserNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  refreshRealtimeAuth,
  removeNotificationItem,
  subscribeToUserNotifications,
  upsertNotificationItem,
  type RealtimeSubscriptionStatus,
} from '../lib/supabase/notifications';
import {
  acceptListingOffer,
  applyOptimisticOfferTransition,
  buildOptimisticOffer,
  closeListingOffer,
  counterListingOffer,
  createListingOffer,
  fetchOfferById,
  fetchReservedListingIds,
  fetchUserOffers,
  removeOfferItem,
  replaceOptimisticOffer,
  rollbackOptimisticOffer,
  subscribeToUserOffers,
  upsertOfferItem,
} from '../lib/supabase/offers';
import {
  deleteSellerListing,
  fetchSellerOwnListings,
  ghsAmountToPesewas,
  publishSellerListing,
  toggleSellerListingAvailability,
  updateSellerListing,
  type SellerListingImage,
  type SellerListingRecord,
} from '../lib/supabase/sellerListings';
import { useFirebaseAuth } from './FirebaseAuthContext';
import {
  AppNotification,
  CartItem,
  Category,
  Condition,
  DeliveryOption,
  DemoUser,
  FitFeedback,
  GarmentArtSpec,
  Gender,
  GhanaLocation,
  NotificationPreferences,
  Offer,
  OfferEvent,
  Order,
  PaymentMethod,
  Product,
  ReportReason,
  Review,
  SafetyReport,
  SavedAddress,
  Seller,
  SellerChatMessage,
} from '../types/marketplace';
import { COOKIE_CONSENT_STORAGE_KEY, useConsent } from './ConsentContext';

const STORAGE_KEYS = {
  products: 'thrifted_v2_products',
  cart: 'thrifted_v2_cart',
  wishlist: 'thrifted_v2_wishlist',
  recentlyViewed: 'thrifted_v2_recent',
  orders: 'thrifted_v2_orders',
  offers: 'thrifted_v2_offers',
  notifications: 'thrifted_v2_notifications',
  messages: 'thrifted_v2_messages',
  reviews: 'thrifted_v2_reviews',
  user: 'thrifted_v2_user',
  addresses: 'thrifted_v2_addresses',
  location: 'thrifted_v2_location',
  reports: 'thrifted_v2_reports',
  notificationPrefs: 'thrifted_v2_notification_prefs',
};

const INITIAL_DEMO_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'demo-notif-offer-countered',
    recipientUid: 'buyer-demo',
    recipientRole: 'buyer',
    type: 'offer_countered',
    title: 'Seller sent a counteroffer',
    message: 'Kofi countered with GH₵ 160 for "Vintage Levi Denim Jacket". Review and respond.',
    entityType: 'offer',
    entityId: 'offer-seed-1',
    isRead: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
  },
  {
    id: 'demo-notif-order-confirmed',
    recipientUid: 'buyer-demo',
    recipientRole: 'buyer',
    type: 'order_confirmed',
    title: 'Order confirmed',
    message: 'Demo order THR-88412 is confirmed and ready for rider dispatch.',
    entityType: 'order',
    entityId: 'demo-order-88412',
    entityRef: 'THR-88412',
    isRead: true,
    readAt: new Date(Date.now() - 1000 * 60 * 20).toISOString(),
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
  },
];

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveToStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private browsing write restrictions
  }
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'info' | 'error';
}

export interface NewListingInput {
  title: string;
  description: string;
  defects?: string;
  category: Category;
  gender: Gender;
  brand: string;
  price: number;
  previousPrice?: number;
  condition: Condition;
  size: string;
  location: GhanaLocation;
  stock: number;
  negotiable: boolean;
  deliveryOption: DeliveryOption;
  imageUrl?: string;
  images?: string[];
  imageMutation?: InventoryImageMutation<File>;
  garmentArt: GarmentArtSpec;
}

export interface CheckoutInput {
  customerName: string;
  phone: string;
  deliveryLocation: GhanaLocation;
  deliveryAddress: string;
  deliveryInstructions?: string;
  paymentMethod: PaymentMethod;
  fulfillmentMode: 'delivery' | 'pickup';
}

interface MarketplaceContextValue {
  products: Product[];
  sellers: Seller[];
  catalogLoading: boolean;
  catalogError: string | null;
  catalogSource: 'supabase' | 'local';
  refreshStorefrontCatalog: () => Promise<void>;
  sellerOwnListings: Product[];
  sellerListingsLoading: boolean;
  sellerListingsError: string | null;
  refreshSellerListings: () => Promise<void>;
  getSellerListingImages: (productId: string) => SellerListingImage[];
  cart: CartItem[];
  wishlist: string[];
  recentlyViewed: string[];
  orders: Order[];
  offers: Offer[];
  offersLoading: boolean;
  offersError: string | null;
  offersRealtimeStatus: RealtimeSubscriptionStatus | 'idle' | 'local';
  listingsRealtimeStatus: RealtimeSubscriptionStatus | 'idle' | 'local';
  lastOrderSignal: { orderId: string; version: number } | null;
  refreshOffers: () => Promise<void>;
  messages: SellerChatMessage[];
  reviews: Review[];
  safetyReports: SafetyReport[];
  notificationPrefs: NotificationPreferences;
  user: DemoUser | null;
  savedAddresses: SavedAddress[];
  currentBuyerId: string;
  currentBuyerName: string;
  selectedLocation: GhanaLocation | 'All Ghana';
  toast: ToastMessage | null;
  notificationToasts: AppNotification[];
  dismissNotificationToast: (notificationId: string) => void;
  offerModalProductId: string | null;
  openOfferModal: (productId: string) => void;
  closeOfferModal: () => void;
  setSelectedLocation: (loc: GhanaLocation | 'All Ghana') => void;
  addToCart: (productId: string, qty?: number, selectedSize?: string, maxSizeStock?: number) => boolean;
  addOfferToCart: (offerId: string) => boolean;
  updateCartQty: (productId: string, qty: number, selectedSize?: string) => void;
  removeFromCart: (productId: string, selectedSize?: string) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string) => void;
  isInWishlist: (productId: string) => boolean;
  recordProductView: (productId: string) => void;
  clearRecentlyViewed: () => void;
  getSellerById: (sellerId: string) => Seller | undefined;
  getProductById: (productId: string) => Product | undefined;
  getBuyerOfferForProduct: (productId: string) => Offer | undefined;
  isProductReservedForAnotherBuyer: (productId: string) => boolean;
  createOffer: (productId: string, amount: number, message?: string) => Promise<Offer | null>;
  sellerAcceptOffer: (offerId: string, message?: string) => Promise<boolean>;
  sellerRejectOffer: (offerId: string, message?: string) => Promise<boolean>;
  sellerCounterOffer: (offerId: string, amount: number, message?: string) => Promise<boolean>;
  buyerAcceptCounterOffer: (offerId: string) => Promise<boolean>;
  buyerCounterOffer: (offerId: string, amount: number, message?: string) => Promise<boolean>;
  buyerRejectOrWithdrawOffer: (offerId: string, mode: 'reject' | 'withdraw') => Promise<boolean>;
  sendMessageToSeller: (sellerId: string, text: string, productId?: string) => void;
  markThreadRead: (sellerId: string) => void;
  markAllMessagesRead: () => void;
  getUnreadCountForSeller: (sellerId: string) => number;
  setActiveChatSeller: (sellerId: string | null) => void;
  placeDemoOrder: (input: CheckoutInput) => Order | null;
  advanceOrderStatus: (reference: string) => void;
  getReviewsForProduct: (productId: string) => Review[];
  getReviewsForSeller: (sellerId: string) => Review[];
  getReviewForOrderItem: (orderReference: string, productId: string) => Review | undefined;
  getSellerRatingSummary: (sellerId: string) => { average: number | null; count: number };
  submitOrderReview: (input: {
    orderReference: string;
    productId: string;
    rating: number;
    fitFeedback?: FitFeedback;
    comment: string;
  }) => Review | null;
  submitSafetyReport: (input: {
    targetType: 'listing' | 'seller' | 'message';
    targetId: string;
    targetLabel: string;
    reason: ReportReason;
    details: string;
  }) => SafetyReport;
  addSellerProduct: (input: NewListingInput) => Promise<Product>;
  updateSellerProduct: (productId: string, input: NewListingInput) => Promise<Product | null>;
  toggleProductAvailability: (productId: string) => Promise<void>;
  deleteSellerProduct: (productId: string) => Promise<void>;
  updateDemoProfile: (updates: Partial<Omit<DemoUser, 'id'>>) => void;
  updateNotificationPreferences: (updates: Partial<Omit<NotificationPreferences, 'essentialTransactions'>>) => void;
  exportPersonalData: () => Record<string, unknown>;
  deleteLocalProfileData: () => void;
  saveAddress: (input: Omit<SavedAddress, 'id'> & { id?: string }) => SavedAddress;
  deleteAddress: (addressId: string) => void;
  setDefaultAddress: (addressId: string) => void;
  resetDemoData: () => void;
  showToast: (text: string, tone?: 'success' | 'info' | 'error') => void;
  dismissToast: () => void;
  cartCount: number;
  cartSubtotal: number;
  illustrativeDeliveryFee: number;
  actionableBuyerOffersCount: number;
  pendingSellerOffersCount: number;
  unreadMessagesCount: number;
  notifications: AppNotification[];
  notificationsLoading: boolean;
  notificationsError: string | null;
  unreadNotificationsCount: number;
  notificationsRealtimeStatus: RealtimeSubscriptionStatus | 'idle' | 'local';
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearNotifications: (readOnly?: boolean) => Promise<void>;
  deleteNotification: (notificationId: string) => Promise<void>;
}

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null);

export const DEMO_SELLER_ID = 'seller-ama';

function isSupabaseConfigured(): boolean {
  try {
    readSupabaseConfig(import.meta.env as unknown as SupabaseEnvironment);
    return true;
  } catch {
    return false;
  }
}

export function MarketplaceProvider({ children }: { children: React.ReactNode }) {
  const { user: firebaseUser, profile: firebaseProfile } = useFirebaseAuth();
  const { pathname } = useRouter();
  const { consent, hasConsentFor } = useConsent();
  const functionalConsent = hasConsentFor('functional');
  const supabaseEnabled = useMemo(() => isSupabaseConfigured(), []);
  const catalogSource: 'supabase' | 'local' = supabaseEnabled ? 'supabase' : 'local';

  const [catalogLoading, setCatalogLoading] = useState<boolean>(supabaseEnabled);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [liveSellers, setLiveSellers] = useState<Seller[]>([]);
  const [sellerListingRecords, setSellerListingRecords] = useState<SellerListingRecord[]>([]);
  const [sellerListingsLoading, setSellerListingsLoading] = useState<boolean>(false);
  const [sellerListingsError, setSellerListingsError] = useState<string | null>(null);
  const [offersLoading, setOffersLoading] = useState<boolean>(false);
  const [offersError, setOffersError] = useState<string | null>(null);
  const [offersRealtimeStatus, setOffersRealtimeStatus] = useState<
    RealtimeSubscriptionStatus | 'idle' | 'local'
  >(supabaseEnabled ? 'idle' : 'local');
  const [listingsRealtimeStatus, setListingsRealtimeStatus] = useState<
    RealtimeSubscriptionStatus | 'idle' | 'local'
  >(supabaseEnabled ? 'idle' : 'local');
  const [lastOrderSignal, setLastOrderSignal] = useState<{ orderId: string; version: number } | null>(null);
  const [reservedListingIds, setReservedListingIds] = useState<Set<string>>(() => new Set());
  const authEpochRef = useRef(0);
  const activeUidRef = useRef<string | null>(firebaseUser?.uid ?? null);
  const inFlightOfferIdsRef = useRef<Set<string>>(new Set());
  const inFlightListingIdsRef = useRef<Set<string>>(new Set());
  const notificationsRef = useRef<AppNotification[]>([]);
  const offersRef = useRef<Offer[]>([]);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const toastTrackerRef = useRef<NotificationToastTracker>(new NotificationToastTracker());
  const [notificationToasts, setNotificationToasts] = useState<AppNotification[]>([]);

  const [products, setProducts] = useState<Product[]>(() => {
    if (supabaseEnabled) {
      return [];
    }
    const stored = loadFromStorage<Product[]>(STORAGE_KEYS.products, INITIAL_PRODUCTS);
    const seedPhotoMap = new Map(INITIAL_PRODUCTS.map((p) => [p.id, p.imageUrl]));
    return stored.map((item) => {
      const seedPhoto = seedPhotoMap.get(item.id);
      const normalizedCond = normalizeCondition((item as { condition?: string }).condition);
      if (
        seedPhoto &&
        (!item.imageUrl || item.imageUrl.startsWith('/src/assets/images/'))
      ) {
        return { ...item, condition: normalizedCond, imageUrl: seedPhoto };
      }
      return { ...item, condition: normalizedCond };
    });
  });
  const [cart, setCart] = useState<CartItem[]>(() => loadFromStorage<CartItem[]>(STORAGE_KEYS.cart, []));
  const [wishlist, setWishlist] = useState<string[]>(() =>
    loadFromStorage<string[]>(STORAGE_KEYS.wishlist, supabaseEnabled ? [] : ['prod-01', 'prod-04'])
  );
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(() =>
    functionalConsent ? loadFromStorage<string[]>(STORAGE_KEYS.recentlyViewed, []) : []
  );
  const [orders, setOrders] = useState<Order[]>(() => {
    if (supabaseEnabled) {
      return loadFromStorage<Order[]>(STORAGE_KEYS.orders, []);
    }
    const stored = loadFromStorage<Order[]>(STORAGE_KEYS.orders, INITIAL_ORDERS);
    const seedPhotoMap = new Map(INITIAL_PRODUCTS.map((p) => [p.id, p.imageUrl]));
    return stored.map((order) => ({
      ...order,
      items: order.items.map((item) => {
        const seedPhoto = seedPhotoMap.get(item.productId);
        if (
          seedPhoto &&
          (!item.imageUrl || item.imageUrl.startsWith('/src/assets/images/'))
        ) {
          return { ...item, imageUrl: seedPhoto };
        }
        return item;
      }),
    }));
  });
  const [offers, setOffers] = useState<Offer[]>(() =>
    supabaseEnabled ? [] : loadFromStorage<Offer[]>(STORAGE_KEYS.offers, INITIAL_OFFERS)
  );
  const [messages, setMessages] = useState<SellerChatMessage[]>(() => {
    if (supabaseEnabled) {
      return loadFromStorage<SellerChatMessage[]>(STORAGE_KEYS.messages, []);
    }
    const stored = loadFromStorage<SellerChatMessage[]>(STORAGE_KEYS.messages, INITIAL_MESSAGES);
    if (
      stored.length === 2 &&
      stored[0]?.id === 'msg-seed-1' &&
      stored[1]?.id === 'msg-seed-2' &&
      stored[1]?.read === undefined
    ) {
      return INITIAL_MESSAGES;
    }
    return stored;
  });
  const [reviews, setReviews] = useState<Review[]>(() =>
    loadFromStorage<Review[]>(STORAGE_KEYS.reviews, supabaseEnabled ? [] : INITIAL_REVIEWS)
  );
  const [safetyReports, setSafetyReports] = useState<SafetyReport[]>(() =>
    loadFromStorage<SafetyReport[]>(STORAGE_KEYS.reports, [])
  );
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() =>
    normalizeNotificationPreferences(
      loadFromStorage<unknown>(STORAGE_KEYS.notificationPrefs, DEFAULT_NOTIFICATION_PREFERENCES)
    )
  );
  const [user, setUser] = useState<DemoUser | null>(() =>
    loadFromStorage<DemoUser | null>(STORAGE_KEYS.user, null)
  );
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(() =>
    loadFromStorage<SavedAddress[]>(STORAGE_KEYS.addresses, [])
  );
  const [selectedLocation, setSelectedLocationState] = useState<GhanaLocation | 'All Ghana'>(() =>
    loadFromStorage<GhanaLocation | 'All Ghana'>(STORAGE_KEYS.location, 'All Ghana')
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [offerModalProductId, setOfferModalProductId] = useState<string | null>(null);
  const activeChatSellerIdRef = useRef<string | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    supabaseEnabled
      ? []
      : loadFromStorage<AppNotification[]>(STORAGE_KEYS.notifications, INITIAL_DEMO_NOTIFICATIONS)
  );
  const [notificationsLoading, setNotificationsLoading] = useState<boolean>(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const [notificationsRealtimeStatus, setNotificationsRealtimeStatus] = useState<
    RealtimeSubscriptionStatus | 'idle' | 'local'
  >(supabaseEnabled ? 'idle' : 'local');
  const notificationPrefsRef = useRef(notificationPrefs);
  notificationPrefsRef.current = notificationPrefs;

  const refreshReservedListings = useCallback(async () => {
    if (!supabaseEnabled) return;
    try {
      const ids = await fetchReservedListingIds();
      setReservedListingIds(new Set(ids));
    } catch {
      // Non-fatal: reserved indicators rely on live RPC when available
    }
  }, [supabaseEnabled]);

  const refreshStorefrontCatalog = useCallback(async () => {
    if (!supabaseEnabled) return;
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const catalog = await fetchPublicStorefrontCatalog();
      setProducts(catalog.products);
      setLiveSellers(catalog.sellers);
      await refreshReservedListings();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'object' &&
              err !== null &&
              'message' in err &&
              typeof (err as { message?: unknown }).message === 'string' &&
              (err as { message: string }).message.trim()
            ? (err as { message: string }).message
            : 'Could not load published products from Supabase.';
      setCatalogError(message);
      setProducts([]);
    } finally {
      setCatalogLoading(false);
    }
  }, [supabaseEnabled, refreshReservedListings]);

  const refreshListingById = useCallback(
    async (
      listingId: string,
      eventType: 'INSERT' | 'UPDATE' | 'DELETE',
      meta?: { status?: string; stock?: number }
    ) => {
      if (!supabaseEnabled) return;
      if (
        eventType === 'DELETE' ||
        (meta?.status !== undefined && meta.status !== 'published') ||
        (meta?.stock !== undefined && meta.stock <= 0)
      ) {
        setProducts((prev) => removePublicProduct(prev, listingId));
        return;
      }
      if (inFlightListingIdsRef.current.has(listingId)) {
        realtimeDiagnostics.recordDuplicateEventDropped('listings');
        return;
      }
      inFlightListingIdsRef.current.add(listingId);
      try {
        const result = await fetchPublicListingById(listingId);
        if (!result) {
          setProducts((prev) => removePublicProduct(prev, listingId));
          return;
        }
        setProducts((prev) => upsertPublicProduct(prev, result.product));
        if (result.seller) {
          setLiveSellers((prev) => upsertPublicSeller(prev, result.seller!));
        }
      } catch {
        // Non-fatal: next reconnect/catalog refresh reconciles full catalog
      } finally {
        inFlightListingIdsRef.current.delete(listingId);
      }
    },
    [supabaseEnabled]
  );

  useEffect(() => {
    if (!supabaseEnabled) {
      setListingsRealtimeStatus('local');
      return;
    }
    void refreshStorefrontCatalog();

    const unsubscribeListings = subscribeToPublicListings({
      onListingChange: (listingId, eventType, meta) => {
        void refreshListingById(listingId, eventType, meta);
      },
      onStatusChange: (status) => {
        setListingsRealtimeStatus(status);
        if (status === 'SUBSCRIBED') {
          void refreshReservedListings();
        }
      },
    });

    return () => {
      void unsubscribeListings();
    };
  }, [supabaseEnabled, refreshStorefrontCatalog, refreshListingById, refreshReservedListings]);

  const refreshOffers = useCallback(async () => {
    if (!supabaseEnabled) return;
    const requestUid = firebaseUser?.uid ?? null;
    if (!requestUid) {
      setOffers([]);
      setOffersError(null);
      setOffersLoading(false);
      return;
    }

    const requestEpoch = authEpochRef.current;
    setOffersLoading(true);
    setOffersError(null);
    try {
      const liveOffers = await fetchUserOffers();
      if (authEpochRef.current !== requestEpoch || activeUidRef.current !== requestUid) {
        return;
      }
      setOffers(liveOffers);
    } catch (err) {
      if (authEpochRef.current !== requestEpoch || activeUidRef.current !== requestUid) {
        return;
      }
      setOffersError(
        err instanceof Error ? err.message : 'Could not load your offers from Supabase.'
      );
    } finally {
      if (authEpochRef.current === requestEpoch && activeUidRef.current === requestUid) {
        setOffersLoading(false);
      }
    }
  }, [supabaseEnabled, firebaseUser?.uid]);

  const refreshOfferById = useCallback(
    async (offerId: string) => {
      if (!supabaseEnabled) return;
      const requestUid = firebaseUser?.uid ?? null;
      if (!requestUid) return;
      if (inFlightOfferIdsRef.current.has(offerId)) {
        realtimeDiagnostics.recordDuplicateEventDropped('offers');
        return;
      }

      const requestEpoch = authEpochRef.current;
      inFlightOfferIdsRef.current.add(offerId);
      try {
        const freshOffer = await fetchOfferById(offerId);
        if (authEpochRef.current !== requestEpoch || activeUidRef.current !== requestUid) {
          return;
        }
        if (freshOffer) {
          setOffers((prev) => upsertOfferItem(prev, freshOffer));
          if (freshOffer.status === 'Accepted' || freshOffer.status === 'Expired') {
            void refreshReservedListings();
          }
        }
      } catch {
        // Fallback reconciliation on next focus/poll handles transient errors
      } finally {
        inFlightOfferIdsRef.current.delete(offerId);
      }
    },
    [supabaseEnabled, firebaseUser?.uid, refreshReservedListings]
  );

  const enqueueNotificationToasts = useCallback((fresh: AppNotification[]) => {
    if (fresh.length === 0) return;
    setNotificationToasts((prev) => mergeToastQueue(prev, fresh));
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!supabaseEnabled) return;
    const requestUid = firebaseUser?.uid ?? null;
    if (!requestUid) {
      setNotifications([]);
      setNotificationsError(null);
      setNotificationsLoading(false);
      setNotificationToasts([]);
      return;
    }

    const requestEpoch = authEpochRef.current;
    setNotificationsLoading(true);
    setNotificationsError(null);
    try {
      const liveNotifications = await fetchUserNotifications(60);
      if (authEpochRef.current !== requestEpoch || activeUidRef.current !== requestUid) {
        return;
      }

      if (!toastTrackerRef.current.isBaselineSeeded()) {
        toastTrackerRef.current.seedBaseline(requestUid, liveNotifications);
      } else {
        const freshToasts = toastTrackerRef.current.collectNewToasts(requestUid, liveNotifications, {
          enforceRecipientUid: true,
          prefs: notificationPrefsRef.current,
          pathname: pathnameRef.current,
        });
        enqueueNotificationToasts(freshToasts);
        const offerIdsToSync = Array.from(
          new Set(
            freshToasts
              .filter((item) => item.entityType === 'offer')
              .map((item) => item.entityId)
          )
        );
        offerIdsToSync.forEach((offerId) => {
          void refreshOfferById(offerId);
        });
        const latestOrderNotif = freshToasts.find((item) => item.entityType === 'order');
        if (latestOrderNotif) {
          setLastOrderSignal((prev) => ({
            orderId: latestOrderNotif.entityId,
            version: (prev?.version ?? 0) + 1,
          }));
        }
      }

      setNotifications(liveNotifications);
    } catch (err) {
      if (authEpochRef.current !== requestEpoch || activeUidRef.current !== requestUid) {
        return;
      }
      setNotificationsError(
        err instanceof Error
          ? err.message
          : 'Could not load notifications from Supabase.'
      );
    } finally {
      if (authEpochRef.current === requestEpoch && activeUidRef.current === requestUid) {
        setNotificationsLoading(false);
      }
    }
  }, [
    supabaseEnabled,
    firebaseUser?.uid,
    enqueueNotificationToasts,
    refreshOfferById,
  ]);

  useEffect(() => {
    if (supabaseEnabled) return;
    toastTrackerRef.current.seedBaseline(user?.id || 'buyer-demo', notifications);
  }, [supabaseEnabled]); // Seed initial demo notifications once without emitting startup toasts

  useEffect(() => {
    if (!supabaseEnabled) {
      setNotificationsRealtimeStatus('local');
      setOffersRealtimeStatus('local');
      return;
    }

    const nextUid = firebaseUser?.uid ?? null;
    authEpochRef.current += 1;
    const effectEpoch = authEpochRef.current;
    activeUidRef.current = nextUid;

    setOffers([]);
    setOffersError(null);
    setNotifications([]);
    setNotificationsError(null);
    setNotificationToasts([]);
    toastTrackerRef.current.reset(nextUid);

    if (!nextUid) {
      setOffersLoading(false);
      setNotificationsLoading(false);
      setNotificationsRealtimeStatus('idle');
      setOffersRealtimeStatus('idle');
      void clearRealtimeAuth();
      return;
    }

    let disposed = false;
    void refreshNotifications();
    void refreshOffers();
    void refreshReservedListings();

    const getScopedIdToken = async () => {
      const current = getFirebaseAuth().currentUser;
      if (!current || current.uid !== nextUid) return null;
      return current.getIdToken(false);
    };

    const unsubscribeNotificationsRealtime = subscribeToUserNotifications({
      uid: nextUid,
      getIdToken: getScopedIdToken,
      onInsert: (incoming) => {
        if (disposed || authEpochRef.current !== effectEpoch || activeUidRef.current !== nextUid) {
          return;
        }
        setNotifications((prev) => upsertNotificationItem(prev, incoming));

        const freshToast = toastTrackerRef.current.collectRealtimeInsertToast(nextUid, incoming, {
          enforceRecipientUid: true,
          prefs: notificationPrefsRef.current,
          pathname: pathnameRef.current,
        });
        if (freshToast) {
          enqueueNotificationToasts([freshToast]);
        }

        if (incoming.entityType === 'offer') {
          void refreshOfferById(incoming.entityId);
          if (incoming.type === 'offer_accepted' || incoming.type === 'offer_expired') {
            void refreshReservedListings();
          }
        } else if (incoming.entityType === 'order') {
          setLastOrderSignal((prev) => ({
            orderId: incoming.entityId,
            version: (prev?.version ?? 0) + 1,
          }));
        } else if (incoming.entityType === 'listing') {
          void refreshListingById(incoming.entityId, 'UPDATE');
        }
      },
      onUpdate: (updated) => {
        if (disposed || authEpochRef.current !== effectEpoch || activeUidRef.current !== nextUid) {
          return;
        }
        setNotifications((prev) => upsertNotificationItem(prev, updated));
        if (updated.isRead) {
          setNotificationToasts((prev) => prev.filter((item) => item.id !== updated.id));
        }
      },
      onDelete: (deletedId) => {
        if (disposed || authEpochRef.current !== effectEpoch || activeUidRef.current !== nextUid) {
          return;
        }
        setNotifications((prev) => removeNotificationItem(prev, deletedId));
        setNotificationToasts((prev) => prev.filter((item) => item.id !== deletedId));
      },
      onStatusChange: (status) => {
        if (disposed || authEpochRef.current !== effectEpoch || activeUidRef.current !== nextUid) {
          return;
        }
        setNotificationsRealtimeStatus(status);
        if (status === 'SUBSCRIBED') {
          void refreshNotifications();
        }
      },
    });

    const unsubscribeOffersRealtime = subscribeToUserOffers({
      uid: nextUid,
      getIdToken: getScopedIdToken,
      onOfferChange: (offerId, eventType) => {
        if (disposed || authEpochRef.current !== effectEpoch || activeUidRef.current !== nextUid) {
          return;
        }
        if (eventType === 'DELETE') {
          setOffers((prev) => removeOfferItem(prev, offerId));
          void refreshReservedListings();
          return;
        }
        void refreshOfferById(offerId);
        void refreshReservedListings();
      },
      onOfferEventInsert: (offerId) => {
        if (disposed || authEpochRef.current !== effectEpoch || activeUidRef.current !== nextUid) {
          return;
        }
        void refreshOfferById(offerId);
        void refreshReservedListings();
      },
      onStatusChange: (status) => {
        if (disposed || authEpochRef.current !== effectEpoch || activeUidRef.current !== nextUid) {
          return;
        }
        setOffersRealtimeStatus(status);
        if (status === 'SUBSCRIBED') {
          void refreshOffers();
          void refreshReservedListings();
        }
      },
    });

    let unsubscribeToken: (() => void) | undefined;
    try {
      unsubscribeToken = onIdTokenChanged(getFirebaseAuth(), (nextUser) => {
        if (!nextUser) {
          void clearRealtimeAuth();
          return;
        }
        void nextUser
          .getIdToken(false)
          .then((token) => refreshRealtimeAuth(token))
          .catch(() => {
            // Token refresh failure handled by fallback polling
          });
      });
    } catch {
      // Ignore if Firebase auth is not initialized in test environments
    }

    const handleReconnectRefresh = () => {
      if (disposed || authEpochRef.current !== effectEpoch || activeUidRef.current !== nextUid) {
        return;
      }
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        void refreshNotifications();
        void refreshOffers();
        void refreshReservedListings();
      }
    };

    window.addEventListener('online', handleReconnectRefresh);
    document.addEventListener('visibilitychange', handleReconnectRefresh);

    return () => {
      disposed = true;
      window.removeEventListener('online', handleReconnectRefresh);
      document.removeEventListener('visibilitychange', handleReconnectRefresh);
      unsubscribeToken?.();
      void unsubscribeNotificationsRealtime();
      void unsubscribeOffersRealtime();
    };
  }, [
    supabaseEnabled,
    firebaseUser?.uid,
    enqueueNotificationToasts,
    refreshNotifications,
    refreshOfferById,
    refreshOffers,
    refreshReservedListings,
    refreshListingById,
  ]);

  // Exponential-backoff fallback polling: performs ZERO polls while all channels are SUBSCRIBED.
  useEffect(() => {
    if (!supabaseEnabled || !firebaseUser?.uid) return;
    const notificationsNeedPoll = notificationsRealtimeStatus !== 'SUBSCRIBED';
    const offersNeedPoll = offersRealtimeStatus !== 'SUBSCRIBED';
    const isHealthy = !notificationsNeedPoll && !offersNeedPoll;

    const controller = createRealtimePollingController({
      baseDelayMs: 4000,
      maxDelayMs: 60_000,
      factor: 2,
      jitterRatio: 0.2,
      onPoll: async () => {
        realtimeDiagnostics.recordPollingFallbackTick();
        const tasks: Promise<unknown>[] = [];
        if (notificationsNeedPoll) {
          tasks.push(refreshNotifications());
        }
        if (offersNeedPoll) {
          tasks.push(refreshOffers(), refreshReservedListings());
        }
        await Promise.allSettled(tasks);
      },
    });

    controller.setHealthy(isHealthy);

    const handleOnlineRecovery = () => {
      if (navigator.onLine !== false) {
        controller.resetBackoff();
      }
    };
    window.addEventListener('online', handleOnlineRecovery);

    return () => {
      window.removeEventListener('online', handleOnlineRecovery);
      controller.stop();
    };
  }, [
    supabaseEnabled,
    firebaseUser?.uid,
    notificationsRealtimeStatus,
    offersRealtimeStatus,
    refreshNotifications,
    refreshOffers,
    refreshReservedListings,
  ]);

  notificationsRef.current = notifications;
  offersRef.current = offers;

  const refreshSellerListings = useCallback(async () => {
    if (!supabaseEnabled || !firebaseUser?.uid) {
      setSellerListingRecords([]);
      setSellerListingsError(null);
      setSellerListingsLoading(false);
      return;
    }

    setSellerListingsLoading(true);
    setSellerListingsError(null);
    try {
      const records = await fetchSellerOwnListings();
      setSellerListingRecords(records);
    } catch (err) {
      setSellerListingsError(
        err instanceof Error
          ? err.message
          : 'Could not load your seller listings from Supabase.'
      );
      setSellerListingRecords([]);
    } finally {
      setSellerListingsLoading(false);
    }
  }, [supabaseEnabled, firebaseUser?.uid]);

  useEffect(() => {
    void refreshSellerListings();
  }, [refreshSellerListings]);

  const sellerOwnListings = useMemo<Product[]>(() => {
    if (supabaseEnabled) {
      return sellerListingRecords.map((record) => record.product);
    }
    return products.filter((p) => p.isUserListing || p.sellerId === DEMO_SELLER_ID);
  }, [supabaseEnabled, sellerListingRecords, products]);

  const getSellerListingImages = useCallback(
    (productId: string): SellerListingImage[] =>
      sellerListingRecords.find((record) => record.product.id === productId)?.images ?? [],
    [sellerListingRecords]
  );

  const sellers = useMemo<Seller[]>(() => {
    if (supabaseEnabled) {
      return liveSellers;
    }
    return INITIAL_SELLERS.map((s) =>
      s.id === DEMO_SELLER_ID && user?.id === 'user-demo-ama'
        ? {
            ...s,
            name: user.name || s.name,
            shopName: user.shopName || s.shopName,
            location: user.location || s.location,
            bio: user.bio || s.bio,
          }
        : s
    );
  }, [supabaseEnabled, liveSellers, user]);

  const currentBuyerId = supabaseEnabled ? firebaseUser?.uid || '' : user?.id || 'buyer-demo';
  const currentBuyerName = supabaseEnabled
    ? firebaseProfile?.full_name || firebaseUser?.displayName || 'THRIFTED Shopper'
    : user?.name || 'Demo Shopper';

  useEffect(() => {
    if (supabaseEnabled) return;
    try {
      localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(products));
    } catch {
      // Ignore quota errors
    }
  }, [products, supabaseEnabled]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.cart, cart);
  }, [cart]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.wishlist, wishlist);
  }, [wishlist]);

  useEffect(() => {
    if (!functionalConsent) {
      if (recentlyViewed.length > 0) setRecentlyViewed([]);
      try {
        localStorage.removeItem(STORAGE_KEYS.recentlyViewed);
      } catch {
        // Ignore
      }
      return;
    }
    saveToStorage(STORAGE_KEYS.recentlyViewed, recentlyViewed);
  }, [recentlyViewed, functionalConsent]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.orders, orders);
  }, [orders]);

  useEffect(() => {
    if (supabaseEnabled) return;
    saveToStorage(STORAGE_KEYS.offers, offers);
  }, [offers, supabaseEnabled]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.messages, messages);
  }, [messages]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.reviews, reviews);
  }, [reviews]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.reports, safetyReports);
  }, [safetyReports]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.notificationPrefs, notificationPrefs);
  }, [notificationPrefs]);

  useEffect(() => {
    if (supabaseEnabled) return;
    saveToStorage(STORAGE_KEYS.notifications, notifications);
  }, [notifications, supabaseEnabled]);

  useEffect(() => {
    if (user) {
      saveToStorage(STORAGE_KEYS.user, user);
    } else {
      try {
        localStorage.removeItem(STORAGE_KEYS.user);
      } catch {
        // Ignore
      }
    }
  }, [user]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.addresses, savedAddresses);
  }, [savedAddresses]);

  useEffect(() => {
    saveToStorage(STORAGE_KEYS.location, selectedLocation);
  }, [selectedLocation]);

  const showToast = useCallback((text: string, tone: 'success' | 'info' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);
  const dismissNotificationToast = useCallback((notificationId: string) => {
    setNotificationToasts((prev) => prev.filter((item) => item.id !== notificationId));
  }, []);
  const openOfferModal = useCallback((productId: string) => setOfferModalProductId(productId), []);
  const closeOfferModal = useCallback(() => setOfferModalProductId(null), []);

  const appendDemoNotification = useCallback(
    (entry: Omit<AppNotification, 'id' | 'recipientUid' | 'isRead' | 'createdAt'> & { id?: string }) => {
      if (supabaseEnabled) return;
      const demoUid = currentBuyerId || 'buyer-demo';
      const item: AppNotification = {
        id: entry.id || `demo-notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        recipientUid: demoUid,
        recipientRole: entry.recipientRole,
        type: entry.type,
        title: entry.title,
        message: entry.message,
        entityType: entry.entityType,
        entityId: entry.entityId,
        entityRef: entry.entityRef,
        isRead: false,
        createdAt: new Date().toISOString(),
      };
      setNotifications((prev) => upsertNotificationItem(prev, item));
      const freshToast = toastTrackerRef.current.collectRealtimeInsertToast(demoUid, item, {
        enforceRecipientUid: false,
        prefs: notificationPrefsRef.current,
        pathname: pathnameRef.current,
      });
      if (freshToast) {
        enqueueNotificationToasts([freshToast]);
      }
    },
    [supabaseEnabled, currentBuyerId, enqueueNotificationToasts]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      setNotificationToasts((prev) => prev.filter((item) => item.id !== notificationId));
      if (!supabaseEnabled) {
        setNotifications((prev) => applyMarkNotificationRead(prev, notificationId));
        return;
      }
      if (!firebaseUser?.uid) return;
      const previousSnapshot = notificationsRef.current;
      setNotifications((prev) => applyMarkNotificationRead(prev, notificationId));
      try {
        const updated = await markNotificationAsRead(notificationId);
        setNotifications((prev) => upsertNotificationItem(prev, updated));
      } catch (err) {
        setNotifications(previousSnapshot);
        showToast(
          err instanceof Error ? err.message : 'Unable to mark notification as read.',
          'error'
        );
      }
    },
    [supabaseEnabled, firebaseUser?.uid, showToast]
  );

  const markAllNotificationsRead = useCallback(async () => {
    setNotificationToasts([]);
    if (!supabaseEnabled) {
      setNotifications((prev) => applyMarkAllNotificationsRead(prev));
      showToast('All notifications marked as read.', 'info');
      return;
    }
    if (!firebaseUser?.uid) return;
    const previousSnapshot = notificationsRef.current;
    setNotifications((prev) => applyMarkAllNotificationsRead(prev));
    try {
      await markAllNotificationsAsRead();
      showToast('All notifications marked as read.', 'info');
    } catch (err) {
      setNotifications(previousSnapshot);
      showToast(
        err instanceof Error ? err.message : 'Unable to mark notifications as read.',
        'error'
      );
    }
  }, [supabaseEnabled, firebaseUser?.uid, showToast]);

  const clearNotifications = useCallback(
    async (readOnly = false) => {
      if (!readOnly) {
        setNotificationToasts([]);
      }
      if (!supabaseEnabled) {
        setNotifications((prev) => (readOnly ? prev.filter((item) => !item.isRead) : []));
        showToast(
          readOnly ? 'Cleared read notifications.' : 'All notifications cleared.',
          'info'
        );
        return;
      }
      if (!firebaseUser?.uid) return;
      const previousSnapshot = notificationsRef.current;
      setNotifications((prev) => (readOnly ? prev.filter((item) => !item.isRead) : []));
      try {
        await clearUserNotifications(readOnly);
        showToast(
          readOnly ? 'Cleared read notifications.' : 'All notifications cleared.',
          'info'
        );
      } catch (err) {
        setNotifications(previousSnapshot);
        showToast(
          err instanceof Error ? err.message : 'Unable to clear notifications.',
          'error'
        );
      }
    },
    [supabaseEnabled, firebaseUser?.uid, showToast]
  );

  const deleteNotification = useCallback(
    async (notificationId: string) => {
      setNotificationToasts((prev) => prev.filter((item) => item.id !== notificationId));
      if (!supabaseEnabled) {
        setNotifications((prev) => removeNotificationItem(prev, notificationId));
        return;
      }
      if (!firebaseUser?.uid) return;
      const previousSnapshot = notificationsRef.current;
      setNotifications((prev) => removeNotificationItem(prev, notificationId));
      try {
        await deleteUserNotification(notificationId);
      } catch (err) {
        setNotifications(previousSnapshot);
        showToast(
          err instanceof Error ? err.message : 'Unable to remove notification.',
          'error'
        );
      }
    },
    [supabaseEnabled, firebaseUser?.uid, showToast]
  );

  const setSelectedLocation = useCallback((loc: GhanaLocation | 'All Ghana') => {
    setSelectedLocationState(loc);
  }, []);

  const getProductById = useCallback(
    (productId: string) =>
      products.find((p) => p.id === productId) ??
      sellerListingRecords.find((r) => r.product.id === productId)?.product,
    [products, sellerListingRecords]
  );

  const getSellerById = useCallback(
    (sellerId: string) =>
      sellers.find((s) => s.id === sellerId) ??
      sellerListingRecords.find((r) => r.seller.id === sellerId)?.seller,
    [sellers, sellerListingRecords]
  );

  const getBuyerOfferForProduct = useCallback(
    (productId: string) => {
      const matching = offers
        .filter((o) => o.productId === productId && o.buyerId === currentBuyerId)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      return matching[0];
    },
    [offers, currentBuyerId]
  );

  const isProductReservedForAnotherBuyer = useCallback(
    (productId: string) =>
      supabaseEnabled
        ? reservedListingIds.has(productId)
        : checkReservedForAnotherBuyer(productId, currentBuyerId, products, offers),
    [supabaseEnabled, reservedListingIds, offers, products, currentBuyerId]
  );

  const addToCart = useCallback(
    (productId: string, qty = 1, selectedSize?: string, maxSizeStock?: number): boolean => {
      const product = products.find((p) => p.id === productId);
      if (!product || product.stock <= 0 || product.active === false) {
        showToast('This item is currently sold out.', 'error');
        return false;
      }

      if (isProductReservedForAnotherBuyer(productId)) {
        showToast('This single-piece listing already has an accepted offer.', 'error');
        return false;
      }

      const buyerAcceptedOffer = getActiveAcceptedOfferForBuyer(
        productId,
        currentBuyerId,
        offers
      );

      const normalizedSize = selectedSize?.trim() || undefined;
      const sizeKey = (normalizedSize ?? '').toLowerCase();
      const matchesLine = (item: CartItem) =>
        item.productId === productId && (item.selectedSize?.trim() || '').toLowerCase() === sizeKey;

      const existing = cart.find(matchesLine);
      const currentLineQty = existing ? existing.quantity : 0;
      const otherLinesQty = cart
        .filter((item) => item.productId === productId && !matchesLine(item))
        .reduce((sum, item) => sum + item.quantity, 0);

      if (buyerAcceptedOffer && (currentLineQty >= 1 || otherLinesQty >= 1 || qty > 1)) {
        showToast('Agreed offer pricing applies to 1 unit.', 'info');
        return false;
      }

      const nextLineQty = currentLineQty + qty;
      if (typeof maxSizeStock === 'number' && maxSizeStock >= 0 && nextLineQty > maxSizeStock) {
        showToast(`Only ${maxSizeStock} in stock for size ${normalizedSize ?? ''}.`.trim(), 'info');
        return false;
      }

      if (otherLinesQty + nextLineQty > product.stock) {
        showToast(`Only ${product.stock} in stock for this item.`, 'info');
        return false;
      }

      setCart((prev) => {
        if (prev.some(matchesLine)) {
          return prev.map((item) =>
            matchesLine(item)
              ? {
                  ...item,
                  quantity: nextLineQty,
                  selectedSize: normalizedSize ?? item.selectedSize,
                  agreedPrice: buyerAcceptedOffer?.agreedPrice ?? item.agreedPrice,
                  offerId: buyerAcceptedOffer?.id ?? item.offerId,
                }
              : item
          );
        }
        return [
          ...prev,
          {
            productId,
            quantity: qty,
            ...(normalizedSize ? { selectedSize: normalizedSize } : {}),
            agreedPrice: buyerAcceptedOffer?.agreedPrice,
            offerId: buyerAcceptedOffer?.id,
          },
        ];
      });

      if (buyerAcceptedOffer?.agreedPrice) {
        showToast(
          `Added "${product.title}" at your agreed price (${formatCedi(buyerAcceptedOffer.agreedPrice)}).`,
          'success'
        );
      } else {
        showToast(
          normalizedSize
            ? `Added "${product.title}" (${normalizedSize}) to cart.`
            : `Added "${product.title}" to cart.`,
          'success'
        );
      }
      return true;
    },
    [cart, products, offers, currentBuyerId, isProductReservedForAnotherBuyer, showToast]
  );

  const addOfferToCart = useCallback(
    (offerId: string): boolean => {
      const offer = offers.find((o) => o.id === offerId);
      if (
        !offer ||
        offer.status !== 'Accepted' ||
        offer.agreedPrice === undefined ||
        (supabaseEnabled && offer.buyerId !== currentBuyerId)
      ) {
        showToast('This offer is not ready for checkout.', 'error');
        return false;
      }
      if (offer.optimistic) {
        showToast('Confirming your accepted offer with the server… please try again in a moment.', 'info');
        return false;
      }
      if (offer.consumedByOrderRef) {
        showToast('This accepted offer has already been used in an order.', 'info');
        return false;
      }

      const product = products.find((p) => p.id === offer.productId);
      if (!product || product.stock <= 0 || product.active === false) {
        showToast('Sorry, this listing is no longer available in stock.', 'error');
        return false;
      }

      setCart((prev) => {
        const filtered = prev.filter((item) => item.productId !== product.id);
        return [
          ...filtered,
          {
            productId: product.id,
            quantity: 1,
            agreedPrice: offer.agreedPrice,
            offerId: offer.id,
          },
        ];
      });

      showToast(`Locked in ${formatCedi(offer.agreedPrice)} for "${product.title}".`, 'success');
      return true;
    },
    [offers, products, supabaseEnabled, currentBuyerId, showToast]
  );

  const updateCartQty = useCallback(
    (productId: string, qty: number, selectedSize?: string) => {
      const product = products.find((p) => p.id === productId);
      if (!product) return;
      const hasSizeFilter = selectedSize !== undefined;
      const targetSizeKey = (selectedSize?.trim() || '').toLowerCase();
      const matchesLine = (item: CartItem) =>
        item.productId === productId &&
        (!hasSizeFilter || (item.selectedSize?.trim() || '').toLowerCase() === targetSizeKey);

      if (qty <= 0) {
        setCart((prev) => prev.filter((item) => !matchesLine(item)));
        return;
      }
      const cartItem = cart.find(matchesLine);
      if (cartItem?.offerId && qty > 1) {
        showToast('Agreed offer pricing applies to 1 unit.', 'info');
        return;
      }
      const otherLinesQty = cart
        .filter((item) => item.productId === productId && !matchesLine(item))
        .reduce((sum, item) => sum + item.quantity, 0);
      const maxForLine = Math.max(1, product.stock - otherLinesQty);
      const clamped = Math.min(qty, maxForLine);
      if (qty > maxForLine) {
        showToast(`Maximum available stock is ${product.stock}.`, 'info');
      }
      setCart((prev) =>
        prev.map((item) => (matchesLine(item) ? { ...item, quantity: clamped } : item))
      );
    },
    [cart, products, showToast]
  );

  const removeFromCart = useCallback(
    (productId: string, selectedSize?: string) => {
      const hasSizeFilter = selectedSize !== undefined;
      const targetSizeKey = (selectedSize?.trim() || '').toLowerCase();
      setCart((prev) =>
        prev.filter(
          (item) =>
            !(
              item.productId === productId &&
              (!hasSizeFilter || (item.selectedSize?.trim() || '').toLowerCase() === targetSizeKey)
            )
        )
      );
      showToast('Item removed from cart.', 'info');
    },
    [showToast]
  );

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const upsertLiveOffer = useCallback((nextOffer: Offer) => {
    setOffers((prev) => upsertOfferItem(prev, nextOffer));
  }, []);

  const createOffer = useCallback(
    async (productId: string, amount: number, message?: string): Promise<Offer | null> => {
      if (supabaseEnabled) {
        if (!firebaseUser?.uid) {
          showToast('Sign in with your THRIFTED account to send an offer.', 'error');
          return null;
        }
        const product = products.find((p) => p.id === productId);
        const tempId = `optimistic-offer-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const optimisticOffer = product
          ? buildOptimisticOffer({
              tempId,
              productId,
              productTitle: product.title,
              buyerId: firebaseUser.uid,
              buyerName: currentBuyerName,
              sellerId: product.sellerId,
              askingPrice: product.price,
              amount,
              message,
            })
          : null;

        if (optimisticOffer) {
          setOffers((prev) => upsertOfferItem(prev, optimisticOffer));
        }

        try {
          const created = await createListingOffer(productId, amount, message);
          setOffers((prev) => replaceOptimisticOffer(prev, tempId, created));
          showToast(`Offer of ${formatCedi(created.currentProposedPrice)} sent.`, 'success');
          return created;
        } catch (err) {
          if (optimisticOffer) {
            setOffers((prev) => removeOfferItem(prev, tempId));
          }
          showToast(
            err instanceof Error ? err.message : 'Unable to send offer.',
            'error'
          );
          return null;
        }
      }

      const product = products.find((p) => p.id === productId);
      const decision = createOfferDecision({
        product,
        offers,
        buyerId: currentBuyerId,
        buyerName: currentBuyerName,
        amount,
        message,
      });

      if (!decision.ok || !decision.value) {
        showToast(decision.reason || 'Unable to send offer.', 'error');
        return null;
      }

      const newOffer = decision.value;
      setOffers((prev) => [newOffer, ...prev]);
      appendDemoNotification({
        id: `demo-notif-offer-new-${newOffer.id}`,
        recipientRole: 'seller',
        type: 'offer_received',
        title: 'New offer received',
        message: `${currentBuyerName} offered ${formatCedi(newOffer.currentProposedPrice)} for "${product?.title || 'listing'}".`,
        entityType: 'offer',
        entityId: newOffer.id,
      });
      showToast(`Offer of ${formatCedi(newOffer.currentProposedPrice)} sent.`, 'success');
      return newOffer;
    },
    [
      supabaseEnabled,
      firebaseUser?.uid,
      upsertLiveOffer,
      refreshOffers,
      refreshReservedListings,
      products,
      offers,
      currentBuyerId,
      currentBuyerName,
      appendDemoNotification,
      showToast,
    ]
  );

  const sellerAcceptOffer = useCallback(
    async (offerId: string, message?: string): Promise<boolean> => {
      if (supabaseEnabled) {
        if (!firebaseUser?.uid) {
          showToast('Sign in with your THRIFTED account to accept offers.', 'error');
          return false;
        }
        const { nextOffers, previousOffer } = applyOptimisticOfferTransition(
          offersRef.current,
          offerId,
          { kind: 'accept', actor: 'seller', message }
        );
        if (previousOffer) {
          setOffers(nextOffers);
        }
        try {
          const accepted = await acceptListingOffer(offerId, message);
          upsertLiveOffer({ ...accepted, optimistic: false });
          void refreshReservedListings();
          showToast(
            `Accepted offer at ${formatCedi(accepted.agreedPrice ?? accepted.currentProposedPrice)}.`,
            'success'
          );
          return true;
        } catch (err) {
          if (previousOffer) {
            setOffers((prev) => rollbackOptimisticOffer(prev, offerId, previousOffer));
          }
          showToast(
            err instanceof Error ? err.message : 'Unable to accept offer.',
            'error'
          );
          return false;
        }
      }

      const decision = acceptOfferDecision({
        offerId,
        actor: 'seller',
        offers,
        products,
        message,
      });

      if (!decision.ok || !decision.value) {
        if (decision.reason) showToast(decision.reason, 'error');
        return false;
      }

      const { offers: nextOffers, acceptedOffer } = decision.value;
      setOffers(nextOffers);
      appendDemoNotification({
        id: `demo-notif-offer-accepted-${acceptedOffer.id}`,
        recipientRole: 'buyer',
        type: 'offer_accepted',
        title: 'Offer accepted!',
        message: `Your ${formatCedi(acceptedOffer.agreedPrice ?? acceptedOffer.currentProposedPrice)} offer for "${acceptedOffer.productTitle || 'listing'}" was accepted.`,
        entityType: 'offer',
        entityId: acceptedOffer.id,
      });
      showToast(`Accepted offer at ${formatCedi(acceptedOffer.agreedPrice ?? acceptedOffer.currentProposedPrice)}.`, 'success');
      return true;
    },
    [
      supabaseEnabled,
      firebaseUser?.uid,
      upsertLiveOffer,
      refreshOffers,
      refreshReservedListings,
      offers,
      products,
      appendDemoNotification,
      showToast,
    ]
  );

  const sellerRejectOffer = useCallback(
    async (offerId: string, message?: string): Promise<boolean> => {
      if (supabaseEnabled) {
        if (!firebaseUser?.uid) {
          showToast('Sign in with your THRIFTED account to manage offers.', 'error');
          return false;
        }
        const { nextOffers, previousOffer } = applyOptimisticOfferTransition(
          offersRef.current,
          offerId,
          { kind: 'reject', actor: 'seller', message }
        );
        if (previousOffer) {
          setOffers(nextOffers);
        }
        try {
          const rejected = await closeListingOffer(offerId, 'reject', message);
          upsertLiveOffer({ ...rejected, optimistic: false });
          showToast('Offer declined.', 'info');
          return true;
        } catch (err) {
          if (previousOffer) {
            setOffers((prev) => rollbackOptimisticOffer(prev, offerId, previousOffer));
          }
          showToast(
            err instanceof Error ? err.message : 'Unable to decline offer.',
            'error'
          );
          return false;
        }
      }

      const target = offers.find((o) => o.id === offerId);
      if (!target || (target.status !== 'Pending' && target.status !== 'Countered')) return false;

      const now = new Date().toISOString();
      const ev: OfferEvent = {
        id: `ev-${Date.now()}`,
        actor: 'seller',
        action: 'rejected',
        amount: target.currentProposedPrice,
        message: message?.trim() || undefined,
        timestamp: now,
      };

      setOffers((prev) =>
        prev.map((o) =>
          o.id === offerId
            ? {
                ...o,
                status: 'Rejected',
                lastActionBy: 'seller',
                updatedAt: now,
                history: [...o.history, ev],
              }
            : o
        )
      );
      appendDemoNotification({
        id: `demo-notif-offer-rejected-${offerId}-${Date.now()}`,
        recipientRole: 'buyer',
        type: 'offer_rejected',
        title: 'Offer declined',
        message: `The seller declined your ${formatCedi(target.currentProposedPrice)} offer for "${target.productTitle || 'listing'}".`,
        entityType: 'offer',
        entityId: offerId,
      });
      showToast('Offer declined.', 'info');
      return true;
    },
    [supabaseEnabled, firebaseUser?.uid, upsertLiveOffer, refreshOffers, offers, appendDemoNotification, showToast]
  );

  const sellerCounterOffer = useCallback(
    async (offerId: string, amount: number, message?: string): Promise<boolean> => {
      if (supabaseEnabled) {
        if (!firebaseUser?.uid) {
          showToast('Sign in with your THRIFTED account to counter offers.', 'error');
          return false;
        }
        const { nextOffers, previousOffer } = applyOptimisticOfferTransition(
          offersRef.current,
          offerId,
          { kind: 'counter', actor: 'seller', amount, message }
        );
        if (previousOffer) {
          setOffers(nextOffers);
        }
        try {
          const countered = await counterListingOffer(offerId, amount, message);
          upsertLiveOffer({ ...countered, optimistic: false });
          showToast(
            `Counteroffer of ${formatCedi(countered.currentProposedPrice)} sent to buyer.`,
            'success'
          );
          return true;
        } catch (err) {
          if (previousOffer) {
            setOffers((prev) => rollbackOptimisticOffer(prev, offerId, previousOffer));
          }
          showToast(
            err instanceof Error ? err.message : 'Unable to send counteroffer.',
            'error'
          );
          return false;
        }
      }

      const target = offers.find((o) => o.id === offerId);
      if (!target || (target.status !== 'Pending' && target.status !== 'Countered')) return false;
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast('Enter a valid counteroffer amount.', 'error');
        return false;
      }

      const product = products.find((p) => p.id === target.productId);
      if (!product || product.stock <= 0 || product.active === false) {
        showToast('Cannot counter: item is no longer in stock.', 'error');
        return false;
      }

      const now = new Date().toISOString();
      const rounded = Math.round(amount);
      const ev: OfferEvent = {
        id: `ev-${Date.now()}`,
        actor: 'seller',
        action: 'countered',
        amount: rounded,
        message: message?.trim() || undefined,
        timestamp: now,
      };

      setOffers((prev) =>
        prev.map((o) =>
          o.id === offerId
            ? {
                ...o,
                status: 'Countered',
                currentProposedPrice: rounded,
                lastActionBy: 'seller',
                updatedAt: now,
                history: [...o.history, ev],
              }
            : o
        )
      );

      appendDemoNotification({
        id: `demo-notif-offer-counter-${offerId}-${Date.now()}`,
        recipientRole: 'buyer',
        type: 'offer_countered',
        title: 'Seller sent a counteroffer',
        message: `Seller countered with ${formatCedi(rounded)} for "${product.title}". Review and respond.`,
        entityType: 'offer',
        entityId: offerId,
      });
      showToast(`Counteroffer of ${formatCedi(rounded)} sent to buyer.`, 'success');
      return true;
    },
    [supabaseEnabled, firebaseUser?.uid, upsertLiveOffer, refreshOffers, offers, products, appendDemoNotification, showToast]
  );

  const buyerAcceptCounterOffer = useCallback(
    async (offerId: string): Promise<boolean> => {
      if (supabaseEnabled) {
        if (!firebaseUser?.uid) {
          showToast('Sign in with your THRIFTED account to accept counteroffers.', 'error');
          return false;
        }
        const { nextOffers, previousOffer } = applyOptimisticOfferTransition(
          offersRef.current,
          offerId,
          { kind: 'accept', actor: 'buyer' }
        );
        if (previousOffer) {
          setOffers(nextOffers);
        }
        try {
          const accepted = await acceptListingOffer(offerId);
          upsertLiveOffer({ ...accepted, optimistic: false });
          void refreshReservedListings();
          showToast(
            `Agreed price ${formatCedi(accepted.agreedPrice ?? accepted.currentProposedPrice)} locked in.`,
            'success'
          );
          return true;
        } catch (err) {
          if (previousOffer) {
            setOffers((prev) => rollbackOptimisticOffer(prev, offerId, previousOffer));
          }
          showToast(
            err instanceof Error ? err.message : 'Unable to accept counteroffer.',
            'error'
          );
          return false;
        }
      }

      const decision = acceptOfferDecision({
        offerId,
        actor: 'buyer',
        offers,
        products,
      });

      if (!decision.ok || !decision.value) {
        if (decision.reason) showToast(decision.reason, 'error');
        return false;
      }

      const { offers: nextOffers, acceptedOffer } = decision.value;
      setOffers(nextOffers);
      appendDemoNotification({
        id: `demo-notif-counter-accepted-${acceptedOffer.id}`,
        recipientRole: 'seller',
        type: 'offer_accepted',
        title: 'Counteroffer accepted',
        message: `${acceptedOffer.buyerName} accepted your ${formatCedi(acceptedOffer.agreedPrice ?? acceptedOffer.currentProposedPrice)} counteroffer.`,
        entityType: 'offer',
        entityId: acceptedOffer.id,
      });
      showToast(`Agreed price ${formatCedi(acceptedOffer.agreedPrice ?? acceptedOffer.currentProposedPrice)} locked in.`, 'success');
      return true;
    },
    [
      supabaseEnabled,
      firebaseUser?.uid,
      upsertLiveOffer,
      refreshOffers,
      refreshReservedListings,
      offers,
      products,
      appendDemoNotification,
      showToast,
    ]
  );

  const buyerCounterOffer = useCallback(
    async (offerId: string, amount: number, message?: string): Promise<boolean> => {
      if (supabaseEnabled) {
        if (!firebaseUser?.uid) {
          showToast('Sign in with your THRIFTED account to send counteroffers.', 'error');
          return false;
        }
        const { nextOffers, previousOffer } = applyOptimisticOfferTransition(
          offersRef.current,
          offerId,
          { kind: 'counter', actor: 'buyer', amount, message }
        );
        if (previousOffer) {
          setOffers(nextOffers);
        }
        try {
          const countered = await counterListingOffer(offerId, amount, message);
          upsertLiveOffer({ ...countered, optimistic: false });
          showToast(
            `New offer of ${formatCedi(countered.currentProposedPrice)} sent to seller.`,
            'success'
          );
          return true;
        } catch (err) {
          if (previousOffer) {
            setOffers((prev) => rollbackOptimisticOffer(prev, offerId, previousOffer));
          }
          showToast(
            err instanceof Error ? err.message : 'Unable to send counteroffer.',
            'error'
          );
          return false;
        }
      }

      const target = offers.find((o) => o.id === offerId);
      if (!target || target.status !== 'Countered' || target.lastActionBy !== 'seller') return false;
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast('Enter a valid counteroffer amount.', 'error');
        return false;
      }

      const now = new Date().toISOString();
      const rounded = Math.round(amount);
      const ev: OfferEvent = {
        id: `ev-${Date.now()}`,
        actor: 'buyer',
        action: 'countered',
        amount: rounded,
        message: message?.trim() || undefined,
        timestamp: now,
      };

      setOffers((prev) =>
        prev.map((o) =>
          o.id === offerId
            ? {
                ...o,
                status: 'Pending',
                currentProposedPrice: rounded,
                lastActionBy: 'buyer',
                updatedAt: now,
                history: [...o.history, ev],
              }
            : o
        )
      );

      appendDemoNotification({
        id: `demo-notif-buyer-counter-${offerId}-${Date.now()}`,
        recipientRole: 'seller',
        type: 'offer_received',
        title: 'Buyer countered your offer',
        message: `${target.buyerName} proposed ${formatCedi(rounded)} for "${target.productTitle || 'listing'}".`,
        entityType: 'offer',
        entityId: offerId,
      });
      showToast(`New offer of ${formatCedi(rounded)} sent to seller.`, 'success');
      return true;
    },
    [
      supabaseEnabled,
      firebaseUser?.uid,
      upsertLiveOffer,
      refreshOffers,
      offers,
      appendDemoNotification,
      showToast,
    ]
  );

  const buyerRejectOrWithdrawOffer = useCallback(
    async (offerId: string, mode: 'reject' | 'withdraw'): Promise<boolean> => {
      if (supabaseEnabled) {
        if (!firebaseUser?.uid) {
          showToast('Sign in with your THRIFTED account to update offers.', 'error');
          return false;
        }
        const { nextOffers, previousOffer } = applyOptimisticOfferTransition(
          offersRef.current,
          offerId,
          { kind: mode, actor: 'buyer' }
        );
        if (previousOffer) {
          setOffers(nextOffers);
        }
        try {
          const updated = await closeListingOffer(offerId, mode);
          upsertLiveOffer({ ...updated, optimistic: false });
          showToast(mode === 'reject' ? 'Counteroffer declined.' : 'Offer withdrawn.', 'info');
          return true;
        } catch (err) {
          if (previousOffer) {
            setOffers((prev) => rollbackOptimisticOffer(prev, offerId, previousOffer));
          }
          showToast(
            err instanceof Error ? err.message : 'Unable to update offer.',
            'error'
          );
          return false;
        }
      }

      const target = offers.find((o) => o.id === offerId);
      if (!target || (target.status !== 'Pending' && target.status !== 'Countered')) return false;

      const now = new Date().toISOString();
      const ev: OfferEvent = {
        id: `ev-${Date.now()}`,
        actor: 'buyer',
        action: mode === 'reject' ? 'rejected' : 'withdrawn',
        amount: target.currentProposedPrice,
        timestamp: now,
      };

      setOffers((prev) =>
        prev.map((o) =>
          o.id === offerId
            ? {
                ...o,
                status: mode === 'reject' ? 'Rejected' : 'Withdrawn',
                lastActionBy: 'buyer',
                updatedAt: now,
                history: [...o.history, ev],
              }
            : o
        )
      );
      appendDemoNotification({
        id: `demo-notif-offer-${mode}-${offerId}-${Date.now()}`,
        recipientRole: 'seller',
        type: mode === 'reject' ? 'offer_rejected' : 'offer_withdrawn',
        title: mode === 'reject' ? 'Counteroffer declined' : 'Offer withdrawn',
        message: `${target.buyerName} ${mode === 'reject' ? 'declined your counteroffer' : 'withdrew their offer'} for "${target.productTitle || 'listing'}".`,
        entityType: 'offer',
        entityId: offerId,
      });
      showToast(mode === 'reject' ? 'Counteroffer declined.' : 'Offer withdrawn.', 'info');
      return true;
    },
    [supabaseEnabled, firebaseUser?.uid, upsertLiveOffer, refreshOffers, offers, appendDemoNotification, showToast]
  );

  const setActiveChatSeller = useCallback((sellerId: string | null) => {
    activeChatSellerIdRef.current = sellerId;
  }, []);

  const markThreadRead = useCallback((sellerId: string) => {
    setMessages((prev) => {
      let changed = false;
      const next = prev.map((m) => {
        if (m.sellerId === sellerId && m.sender === 'seller' && m.read === false) {
          changed = true;
          return { ...m, read: true };
        }
        return m;
      });
      return changed ? next : prev;
    });
  }, []);

  const markAllMessagesRead = useCallback(() => {
    setMessages((prev) => {
      let changed = false;
      const next = prev.map((m) => {
        if (m.sender === 'seller' && m.read === false) {
          changed = true;
          return { ...m, read: true };
        }
        return m;
      });
      return changed ? next : prev;
    });
  }, []);

  const getUnreadCountForSeller = useCallback(
    (sellerId: string) =>
      messages.filter((m) => m.sellerId === sellerId && m.sender === 'seller' && m.read === false)
        .length,
    [messages]
  );

  const sendMessageToSeller = useCallback(
    (sellerId: string, text: string, productId?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const seller = sellers.find((s) => s.id === sellerId);
      const product = productId ? products.find((p) => p.id === productId) : undefined;
      const now = new Date().toISOString();

      const buyerMsg: SellerChatMessage = {
        id: `msg-${Date.now()}`,
        sellerId,
        productId,
        sender: 'buyer',
        senderName: currentBuyerName,
        text: trimmed,
        timestamp: now,
        read: true,
        deliveryState: 'sent',
      };

      setMessages((prev) => upsertChatMessage(prev, buyerMsg));

      const lower = trimmed.toLowerCase();
      let replyText = `Thanks for reaching out! ${seller?.location || 'Local'} meetup and rider delivery are both available.`;
      if (lower.includes('availab') || lower.includes('still')) {
        replyText = product
          ? `Yes, "${product.title}" is still available (${product.stock} left, ${product.condition}). Let me know if you'd like to lock it in!`
          : `Yes, it’s still available in my closet! Happy to arrange pickup in ${seller?.location || 'Accra'} or rider delivery.`;
      } else if (lower.includes('price') || lower.includes('offer') || lower.includes('discount') || lower.includes('last')) {
        replyText = product?.negotiable
          ? `This piece is open to reasonable offers—feel free to send one using Make an Offer on the listing!`
          : `This piece is priced fairly for its condition, though I can help combine rider delivery in ${seller?.location || 'Accra'}.`;
      } else if (lower.includes('size') || lower.includes('fit') || lower.includes('measur')) {
        replyText = product
          ? `It’s a ${product.size} (${product.condition}). Fits comfortably true to size—happy to hold it while you decide.`
          : `Fits true to the listed tag size. Let me know if you need any specific measurements.`;
      } else if (lower.includes('pickup') || lower.includes('deliver') || lower.includes('where') || lower.includes('meet')) {
        replyText = `We can meet around ${seller?.location || 'Accra'}, or I can dispatch a rider the same day once checkout is confirmed.`;
      }

      window.setTimeout(() => {
        const isViewingThread = activeChatSellerIdRef.current === sellerId;
        const autoReply: SellerChatMessage = {
          id: `msg-reply-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          sellerId,
          productId,
          sender: 'seller',
          senderName: seller?.name || 'Seller',
          text: replyText,
          timestamp: new Date().toISOString(),
          read: isViewingThread,
        };
        setMessages((prev) => upsertChatMessage(prev, autoReply));
        if (!isViewingThread) {
          showToast(`New message from ${seller?.name || 'Seller'}`, 'info');
        }
      }, 950);
    },
    [sellers, products, currentBuyerName, showToast]
  );

  const toggleWishlist = useCallback(
    (productId: string) => {
      setWishlist((prev) => {
        const exists = prev.includes(productId);
        const next = exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
        showToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.', 'info');
        return next;
      });
    },
    [showToast]
  );

  const isInWishlist = useCallback((productId: string) => wishlist.includes(productId), [wishlist]);

  const recordProductView = useCallback(
    (productId: string) => {
      if (!functionalConsent) return;
      setRecentlyViewed((prev) => [productId, ...prev.filter((id) => id !== productId)].slice(0, 6));
    },
    [functionalConsent]
  );

  const clearRecentlyViewed = useCallback(() => {
    setRecentlyViewed([]);
    try {
      localStorage.removeItem(STORAGE_KEYS.recentlyViewed);
    } catch {
      // Ignore
    }
  }, []);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);

  const cartSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return sum;
      const unitPrice = item.agreedPrice ?? product.price;
      return sum + unitPrice * item.quantity;
    }, 0);
  }, [cart, products]);

  const illustrativeDeliveryFee = useMemo(() => {
    if (cart.length === 0) return 0;
    return cartSubtotal >= 350 ? 0 : 25;
  }, [cart.length, cartSubtotal]);

  const actionableBuyerOffersCount = useMemo(
    () =>
      offers.filter(
        (o) =>
          o.buyerId === currentBuyerId &&
          !o.consumedByOrderRef &&
          ((o.status === 'Countered' && o.lastActionBy === 'seller') || o.status === 'Accepted')
      ).length,
    [offers, currentBuyerId]
  );

  const pendingSellerOffersCount = useMemo(
    () =>
      offers.filter(
        (o) =>
          o.status === 'Pending' &&
          o.lastActionBy === 'buyer' &&
          (!supabaseEnabled || o.sellerId === currentBuyerId)
      ).length,
    [offers, supabaseEnabled, currentBuyerId]
  );

  const unreadMessagesCount = useMemo(
    () => messages.filter((m) => m.sender === 'seller' && m.read === false).length,
    [messages]
  );

  const unreadNotificationsCount = useMemo(
    () => countUnreadNotifications(notifications),
    [notifications]
  );

  const placeDemoOrder = useCallback(
    (input: CheckoutInput): Order | null => {
      const cartCheck = validateCartBeforeCheckout({
        cart,
        products,
        offers,
        buyerId: currentBuyerId,
      });
      if (!cartCheck.ok) {
        if (cartCheck.reason) showToast(cartCheck.reason, 'error');
        return null;
      }

      const orderItems = cart
        .map((c) => {
          const p = products.find((prod) => prod.id === c.productId);
          if (!p) return null;
          const unitPrice = c.agreedPrice ?? p.price;
          return {
            productId: p.id,
            title: p.title,
            price: unitPrice,
            originalPrice: c.agreedPrice ? p.price : undefined,
            offerId: c.offerId,
            quantity: Math.min(c.quantity, Math.max(1, p.stock)),
            size: p.size,
            sellerId: p.sellerId,
            location: p.location,
            imageUrl: p.images?.[0] || p.imageUrl,
            garmentArt: p.garmentArt,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (orderItems.length === 0) return null;

      const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
      const deliveryFee = input.fulfillmentMode === 'pickup' ? 0 : subtotal >= 350 ? 0 : 25;
      const total = subtotal + deliveryFee;

      const newOrder: Order = {
        reference: generateOrderReference(),
        customerName: input.customerName.trim(),
        phone: input.phone.trim(),
        deliveryLocation: input.deliveryLocation,
        deliveryAddress: input.deliveryAddress.trim(),
        deliveryInstructions: input.deliveryInstructions?.trim() || undefined,
        paymentMethod: input.paymentMethod,
        items: orderItems,
        subtotal,
        deliveryFee,
        total,
        createdAt: new Date().toISOString(),
        status: 'Confirmed (Demo)',
      };

      setOrders((prev) => [newOrder, ...prev]);

      // Reduce mock stock and close offers if item becomes sold out
      const now = new Date().toISOString();
      const soldOutProductIds = new Set<string>();

      setProducts((prev) =>
        prev.map((prod) => {
          const ordered = orderItems.find((oi) => oi.productId === prod.id);
          if (!ordered) return prod;
          const remaining = Math.max(0, prod.stock - ordered.quantity);
          if (remaining === 0) soldOutProductIds.add(prod.id);
          return {
            ...prod,
            stock: remaining,
            active: remaining > 0,
          };
        })
      );

      setOffers((prev) =>
        prev.map((o) => {
          const matchedOrderItem = orderItems.find((oi) => oi.offerId === o.id);
          if (matchedOrderItem) {
            return { ...o, consumedByOrderRef: newOrder.reference, updatedAt: now };
          }
          if (
            soldOutProductIds.has(o.productId) &&
            (o.status === 'Pending' || o.status === 'Countered')
          ) {
            return {
              ...o,
              status: 'Expired',
              updatedAt: now,
              history: [
                ...o.history,
                {
                  id: `ev-sold-${Date.now()}`,
                  actor: 'seller',
                  action: 'expired',
                  amount: o.currentProposedPrice,
                  message: 'Listing sold out.',
                  timestamp: now,
                },
              ],
            };
          }
          return o;
        })
      );

      setCart([]);
      appendDemoNotification({
        id: `demo-notif-order-placed-${newOrder.reference}`,
        recipientRole: 'buyer',
        type: 'order_confirmed',
        title: 'Order confirmed',
        message: `Demo order ${newOrder.reference} (${formatCedi(newOrder.total)}) has been placed for ${newOrder.deliveryLocation}.`,
        entityType: 'order',
        entityId: newOrder.reference,
        entityRef: newOrder.reference,
      });
      showToast(`Order ${newOrder.reference} confirmed (Demo).`, 'success');
      return newOrder;
    },
    [cart, products, offers, appendDemoNotification, showToast]
  );

  const advanceOrderStatus = useCallback(
    (reference: string) => {
      let nextStatusLabel: Order['status'] | null = null;
      setOrders((prev) =>
        prev.map((order) => {
          if (order.reference !== reference) return order;
          const nextStatus: Order['status'] =
            order.status === 'Confirmed (Demo)'
              ? 'Preparing Rider (Demo)'
              : 'Delivered (Demo)';
          nextStatusLabel = nextStatus;
          return { ...order, status: nextStatus };
        })
      );
      if (nextStatusLabel === 'Preparing Rider (Demo)') {
        appendDemoNotification({
          id: `demo-notif-order-dispatched-${reference}`,
          recipientRole: 'buyer',
          type: 'order_dispatched',
          title: 'Rider preparing dispatch',
          message: `Demo order ${reference} is now preparing for rider delivery.`,
          entityType: 'order',
          entityId: reference,
          entityRef: reference,
        });
      } else if (nextStatusLabel === 'Delivered (Demo)') {
        appendDemoNotification({
          id: `demo-notif-order-delivered-${reference}`,
          recipientRole: 'buyer',
          type: 'order_delivered',
          title: 'Order delivered',
          message: `Demo order ${reference} has been delivered. You can leave a verified review now.`,
          entityType: 'order',
          entityId: reference,
          entityRef: reference,
        });
      }
      showToast(`Updated demo status for ${reference}.`, 'info');
    },
    [appendDemoNotification, showToast]
  );

  const getReviewsForProduct = useCallback(
    (productId: string) =>
      [...reviews]
        .filter((r) => r.productId === productId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [reviews]
  );

  const getReviewsForSeller = useCallback(
    (sellerId: string) =>
      [...reviews]
        .filter((r) => r.sellerId === sellerId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [reviews]
  );

  const getReviewForOrderItem = useCallback(
    (orderReference: string, productId: string) =>
      reviews.find((r) => r.orderReference === orderReference && r.productId === productId),
    [reviews]
  );

  const getSellerRatingSummary = useCallback(
    (sellerId: string) => {
      const sellerReviews = reviews.filter((r) => r.sellerId === sellerId);
      if (sellerReviews.length === 0) {
        return { average: null, count: 0 };
      }
      const sum = sellerReviews.reduce((acc, r) => acc + r.rating, 0);
      return {
        average: Number((sum / sellerReviews.length).toFixed(1)),
        count: sellerReviews.length,
      };
    },
    [reviews]
  );

  const submitOrderReview = useCallback(
    (input: {
      orderReference: string;
      productId: string;
      rating: number;
      fitFeedback?: FitFeedback;
      comment: string;
    }): Review | null => {
      const order = orders.find((o) => o.reference === input.orderReference);
      if (!order || order.status !== 'Delivered (Demo)') {
        showToast('Reviews can only be submitted after delivery.', 'error');
        return null;
      }

      const item = order.items.find((i) => i.productId === input.productId);
      if (!item) {
        showToast('Could not match that item to your delivered order.', 'error');
        return null;
      }

      const trimmedComment = input.comment.trim();
      if (trimmedComment.length < 5) {
        showToast('Please write at least a short comment about your item.', 'error');
        return null;
      }

      const safeRating = Math.min(5, Math.max(1, Math.round(input.rating)));
      const now = new Date().toISOString();
      const existing = reviews.find(
        (r) => r.orderReference === input.orderReference && r.productId === input.productId
      );

      const savedReview: Review = {
        id: existing?.id || `rev-${Date.now()}`,
        orderReference: order.reference,
        productId: item.productId,
        productTitle: item.title,
        sellerId: item.sellerId,
        buyerName: user?.name || order.customerName || 'Demo Shopper',
        buyerLocation: user?.location || order.deliveryLocation,
        rating: safeRating,
        fitFeedback: input.fitFeedback,
        comment: trimmedComment,
        createdAt: now,
      };

      setReviews((prev) => {
        if (existing) {
          return prev.map((r) => (r.id === existing.id ? savedReview : r));
        }
        return [savedReview, ...prev];
      });

      showToast(
        existing ? 'Your review was updated.' : 'Your review has been posted.',
        'success'
      );
      return savedReview;
    },
    [orders, reviews, user, showToast]
  );

  const submitSafetyReport = useCallback(
    (input: {
      targetType: 'listing' | 'seller' | 'message';
      targetId: string;
      targetLabel: string;
      reason: ReportReason;
      details: string;
    }): SafetyReport => {
      const record: SafetyReport = {
        id: `rep-${Date.now()}`,
        targetType: input.targetType,
        targetId: input.targetId,
        targetLabel: input.targetLabel,
        reason: input.reason,
        details: input.details.trim(),
        createdAt: new Date().toISOString(),
      };
      setSafetyReports((prev) => [record, ...prev]);
      showToast('Safety report recorded locally.', 'info');
      return record;
    },
    [showToast]
  );

  const addSellerProduct = useCallback(
    async (input: NewListingInput): Promise<Product> => {
      if (supabaseEnabled) {
        if (!firebaseUser) {
          const authErr = new Error('Sign in with your account to publish a listing.');
          showToast(authErr.message, 'error');
          throw authErr;
        }

        const pricePesewas = ghsAmountToPesewas(input.price);
        const previousPricePesewas =
          input.previousPrice !== undefined && Number.isFinite(input.previousPrice)
            ? ghsAmountToPesewas(input.previousPrice)
            : null;

        try {
          const saved = await publishSellerListing(
            {
              title: input.title,
              description: input.description,
              defects: input.defects?.trim() || null,
              category: input.category,
              gender: input.gender,
              brand: input.brand,
              pricePesewas,
              previousPricePesewas,
              condition: normalizeCondition(input.condition),
              size: input.size,
              location: input.location,
              stock: input.stock,
              negotiable: input.negotiable,
              deliveryOption: input.deliveryOption,
              garmentArt: input.garmentArt,
              status: input.stock > 0 ? 'published' : 'paused',
            },
            input.imageMutation
          );

          await Promise.all([refreshStorefrontCatalog(), refreshSellerListings()]);
          showToast(`"${saved.product.title}" is now live in the marketplace.`, 'success');
          return saved.product;
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Could not publish listing to Supabase.';
          showToast(message, 'error');
          throw err;
        }
      }

      const sellerId = DEMO_SELLER_ID;
      const newProduct: Product = {
        id: `prod-user-${Date.now()}`,
        title: input.title.trim(),
        description: input.description.trim(),
        defects: input.defects?.trim() || undefined,
        category: input.category,
        gender: input.gender,
        brand: input.brand.trim() || 'Local / Unbranded',
        price: input.price,
        previousPrice: input.previousPrice,
        condition: normalizeCondition(input.condition),
        size: input.size,
        location: input.location,
        sellerId,
        stock: input.stock,
        negotiable: input.negotiable,
        popularity: 75,
        createdAt: new Date().toISOString(),
        deliveryOption: input.deliveryOption,
        imageUrl: input.images?.[0] || input.imageUrl,
        images: input.images && input.images.length > 0 ? input.images : input.imageUrl ? [input.imageUrl] : undefined,
        garmentArt: input.garmentArt,
        isUserListing: true,
        active: input.stock > 0,
      };

      setProducts((prev) => [newProduct, ...prev]);
      showToast(`"${newProduct.title}" is now live in the marketplace.`, 'success');
      return newProduct;
    },
    [supabaseEnabled, firebaseUser, refreshStorefrontCatalog, refreshSellerListings, showToast]
  );

  const updateSellerProduct = useCallback(
    async (productId: string, input: NewListingInput): Promise<Product | null> => {
      if (supabaseEnabled) {
        if (!firebaseUser) {
          const authErr = new Error('Sign in with your account to update your listing.');
          showToast(authErr.message, 'error');
          throw authErr;
        }

        const pricePesewas = ghsAmountToPesewas(input.price);
        const previousPricePesewas =
          input.previousPrice !== undefined && Number.isFinite(input.previousPrice)
            ? ghsAmountToPesewas(input.previousPrice)
            : null;

        try {
          const saved = await updateSellerListing(
            productId,
            {
              title: input.title,
              description: input.description,
              defects: input.defects?.trim() || null,
              category: input.category,
              gender: input.gender,
              brand: input.brand,
              pricePesewas,
              previousPricePesewas,
              condition: normalizeCondition(input.condition),
              size: input.size,
              location: input.location,
              stock: input.stock,
              negotiable: input.negotiable,
              deliveryOption: input.deliveryOption,
              garmentArt: input.garmentArt,
              status: input.stock > 0 ? 'published' : 'paused',
            },
            input.imageMutation
          );

          await Promise.all([refreshStorefrontCatalog(), refreshSellerListings()]);
          showToast('Listing changes saved.', 'success');
          return saved.product;
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Could not save listing changes to Supabase.';
          showToast(message, 'error');
          throw err;
        }
      }

      let updatedRecord: Product | null = null;

      setProducts((prev) =>
        prev.map((prod) => {
          if (prod.id !== productId) return prod;
          const cleanImages =
            input.images && input.images.length > 0
              ? input.images
              : input.imageUrl
                ? [input.imageUrl]
                : undefined;

          updatedRecord = {
            ...prod,
            title: input.title.trim(),
            description: input.description.trim(),
            defects: input.defects?.trim() || undefined,
            category: input.category,
            gender: input.gender,
            brand: input.brand.trim() || 'Local / Unbranded',
            price: input.price,
            previousPrice: input.previousPrice,
            condition: normalizeCondition(input.condition),
            size: input.size,
            location: input.location,
            stock: input.stock,
            negotiable: input.negotiable,
            deliveryOption: input.deliveryOption,
            imageUrl: cleanImages?.[0],
            images: cleanImages,
            garmentArt: input.garmentArt,
            active: input.stock > 0,
          };
          return updatedRecord;
        })
      );

      if (updatedRecord) {
        showToast('Listing changes saved.', 'success');
      } else {
        showToast('Could not find that listing to update.', 'error');
      }
      return updatedRecord;
    },
    [supabaseEnabled, firebaseUser, refreshStorefrontCatalog, refreshSellerListings, showToast]
  );

  const toggleProductAvailability = useCallback(
    async (productId: string): Promise<void> => {
      if (supabaseEnabled) {
        if (!firebaseUser) {
          const authErr = new Error('Sign in with your account to update listing availability.');
          showToast(authErr.message, 'error');
          throw authErr;
        }
        try {
          await toggleSellerListingAvailability(productId);
          await Promise.all([refreshStorefrontCatalog(), refreshSellerListings()]);
          showToast('Listing availability updated.', 'info');
          return;
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Could not update listing availability.';
          showToast(message, 'error');
          throw err;
        }
      }

      setProducts((prev) =>
        prev.map((prod) => {
          if (prod.id !== productId) return prod;
          const currentlyActive = prod.active !== false && prod.stock > 0;
          return {
            ...prod,
            active: !currentlyActive,
            stock: !currentlyActive ? Math.max(1, prod.stock) : 0,
          };
        })
      );
      showToast('Listing availability updated.', 'info');
    },
    [supabaseEnabled, firebaseUser, refreshStorefrontCatalog, refreshSellerListings, showToast]
  );

  const deleteSellerProduct = useCallback(
    async (productId: string): Promise<void> => {
      if (supabaseEnabled) {
        if (!firebaseUser) {
          const authErr = new Error('Sign in with your account to remove a listing.');
          showToast(authErr.message, 'error');
          throw authErr;
        }
        try {
          await deleteSellerListing(productId);
          setCart((prev) => prev.filter((c) => c.productId !== productId));
          setWishlist((prev) => prev.filter((w) => w !== productId));
          await Promise.all([refreshStorefrontCatalog(), refreshSellerListings()]);
          showToast('Listing removed.', 'info');
          return;
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Could not remove listing from Supabase.';
          showToast(message, 'error');
          throw err;
        }
      }

      setProducts((prev) => prev.filter((p) => p.id !== productId));
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      setWishlist((prev) => prev.filter((w) => w !== productId));
      showToast('Listing removed.', 'info');
    },
    [supabaseEnabled, firebaseUser, refreshStorefrontCatalog, refreshSellerListings, showToast]
  );

  const updateDemoProfile = useCallback(
    (updates: Partial<Omit<DemoUser, 'id'>>) => {
      setUser((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          ...updates,
          name: updates.name !== undefined ? updates.name.trim() : prev.name,
          email: updates.email !== undefined ? updates.email.trim() : prev.email,
          phone: updates.phone !== undefined ? updates.phone.trim() : prev.phone,
          shopName:
            updates.shopName !== undefined ? updates.shopName.trim() || undefined : prev.shopName,
          bio: updates.bio !== undefined ? updates.bio.trim() || undefined : prev.bio,
        };
      });
      showToast('Profile details saved.', 'success');
    },
    [showToast]
  );

  const saveAddress = useCallback(
    (input: Omit<SavedAddress, 'id'> & { id?: string }): SavedAddress => {
      const addressRecord: SavedAddress = {
        id: input.id || `addr-${Date.now()}`,
        label: input.label.trim() || 'Home',
        recipientName: input.recipientName.trim(),
        phone: input.phone.trim(),
        location: input.location,
        address: input.address.trim(),
        instructions: input.instructions?.trim() || undefined,
        isDefault: Boolean(input.isDefault),
      };

      setSavedAddresses((prev) => {
        const exists = prev.some((a) => a.id === addressRecord.id);
        const shouldDefault = addressRecord.isDefault || prev.length === 0;
        const normalized = shouldDefault
          ? prev.map((a) => ({ ...a, isDefault: false }))
          : prev;

        const finalRecord = { ...addressRecord, isDefault: shouldDefault };
        if (exists) {
          return normalized.map((a) => (a.id === finalRecord.id ? finalRecord : a));
        }
        return [finalRecord, ...normalized];
      });

      showToast(input.id ? 'Address updated.' : 'Address saved.', 'success');
      return addressRecord;
    },
    [showToast]
  );

  const deleteAddress = useCallback(
    (addressId: string) => {
      setSavedAddresses((prev) => {
        const remaining = prev.filter((a) => a.id !== addressId);
        if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
          remaining[0] = { ...remaining[0], isDefault: true };
        }
        return remaining;
      });
      showToast('Saved address removed.', 'info');
    },
    [showToast]
  );

  const setDefaultAddress = useCallback(
    (addressId: string) => {
      setSavedAddresses((prev) =>
        prev.map((a) => ({ ...a, isDefault: a.id === addressId }))
      );
      showToast('Default delivery address updated.', 'info');
    },
    [showToast]
  );

  const updateNotificationPreferences = useCallback(
    (updates: Partial<Omit<NotificationPreferences, 'essentialTransactions'>>) => {
      setNotificationPrefs((prev) =>
        normalizeNotificationPreferences({
          ...prev,
          ...updates,
          essentialTransactions: true,
        })
      );
      showToast('Notification preferences updated.', 'success');
    },
    [showToast]
  );

  const exportPersonalData = useCallback(() => {
    return {
      exportedAt: new Date().toISOString(),
      prototypeNotice:
        'Exported from THRIFTED local browser storage. No external server account data is stored.',
      account: user,
      savedAddresses,
      notificationPreferences: notificationPrefs,
      cookieConsent: consent,
      cookieConsentKey: COOKIE_CONSENT_STORAGE_KEY,
      wishlistProductIds: wishlist,
      recentlyViewedProductIds: functionalConsent ? recentlyViewed : [],
      cart,
      orders,
      offers,
      messages,
      reviews,
      userCreatedListings: products.filter((p) => p.isUserListing),
      safetyReports,
    };
  }, [
    user,
    savedAddresses,
    notificationPrefs,
    consent,
    wishlist,
    functionalConsent,
    recentlyViewed,
    cart,
    orders,
    offers,
    messages,
    reviews,
    products,
    safetyReports,
  ]);

  const deleteLocalProfileData = useCallback(() => {
    setUser(null);
    setSavedAddresses([]);
    setNotificationPrefs(DEFAULT_NOTIFICATION_PREFERENCES);
    setCart([]);
    setWishlist([]);
    setRecentlyViewed([]);
    setSafetyReports([]);
    setProducts((prev) => prev.filter((p) => !p.isUserListing));
    setOrders([]);
    setOffers([]);
    setMessages([]);
    clearRecentSearches();
    try {
      localStorage.removeItem(STORAGE_KEYS.user);
      localStorage.removeItem(STORAGE_KEYS.addresses);
      localStorage.removeItem(STORAGE_KEYS.notificationPrefs);
      localStorage.removeItem(STORAGE_KEYS.cart);
      localStorage.removeItem(STORAGE_KEYS.wishlist);
      localStorage.removeItem(STORAGE_KEYS.recentlyViewed);
      localStorage.removeItem(STORAGE_KEYS.reports);
      localStorage.removeItem(STORAGE_KEYS.orders);
      localStorage.removeItem(STORAGE_KEYS.offers);
      localStorage.removeItem(STORAGE_KEYS.messages);
    } catch {
      // Ignore storage errors
    }
    showToast('Local demo account and personal profile data deleted.', 'info');
  }, [showToast]);

  const resetDemoData = useCallback(() => {
    Object.values(STORAGE_KEYS).forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // Ignore
      }
    });
    clearRecentSearches();
    if (supabaseEnabled) {
      setCart([]);
      setWishlist([]);
      setRecentlyViewed([]);
      setOrders([]);
      setOffers([]);
      setMessages([]);
      setReviews([]);
      setSafetyReports([]);
      setNotificationPrefs(DEFAULT_NOTIFICATION_PREFERENCES);
      setUser(null);
      setSavedAddresses([]);
      setSelectedLocationState('All Ghana');
      void refreshStorefrontCatalog();
      showToast('Local session data cleared.', 'info');
      return;
    }
    setProducts(INITIAL_PRODUCTS);
    setCart([]);
    setWishlist(['prod-01', 'prod-04']);
    setRecentlyViewed([]);
    setOrders(INITIAL_ORDERS);
    setOffers(INITIAL_OFFERS);
    setNotifications(INITIAL_DEMO_NOTIFICATIONS);
    setNotificationToasts([]);
    toastTrackerRef.current.seedBaseline('buyer-demo', INITIAL_DEMO_NOTIFICATIONS);
    setMessages(INITIAL_MESSAGES);
    setReviews(INITIAL_REVIEWS);
    setSafetyReports([]);
    setNotificationPrefs(DEFAULT_NOTIFICATION_PREFERENCES);
    setUser(null);
    setSavedAddresses([]);
    setSelectedLocationState('All Ghana');
    showToast('Demo data restored to defaults.', 'info');
  }, [showToast, supabaseEnabled, refreshStorefrontCatalog]);

  const value: MarketplaceContextValue = {
    products,
    sellers,
    catalogLoading,
    catalogError,
    catalogSource,
    refreshStorefrontCatalog,
    sellerOwnListings,
    sellerListingsLoading,
    sellerListingsError,
    refreshSellerListings,
    getSellerListingImages,
    cart,
    wishlist,
    recentlyViewed,
    orders,
    offers,
    offersLoading,
    offersError,
    offersRealtimeStatus,
    listingsRealtimeStatus,
    lastOrderSignal,
    refreshOffers,
    messages,
    reviews,
    safetyReports,
    notificationPrefs,
    user,
    savedAddresses,
    currentBuyerId,
    currentBuyerName,
    selectedLocation,
    toast,
    notificationToasts,
    dismissNotificationToast,
    offerModalProductId,
    openOfferModal,
    closeOfferModal,
    setSelectedLocation,
    addToCart,
    addOfferToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    toggleWishlist,
    isInWishlist,
    recordProductView,
    clearRecentlyViewed,
    getSellerById,
    getProductById,
    getBuyerOfferForProduct,
    isProductReservedForAnotherBuyer,
    createOffer,
    sellerAcceptOffer,
    sellerRejectOffer,
    sellerCounterOffer,
    buyerAcceptCounterOffer,
    buyerCounterOffer,
    buyerRejectOrWithdrawOffer,
    sendMessageToSeller,
    markThreadRead,
    markAllMessagesRead,
    getUnreadCountForSeller,
    setActiveChatSeller,
    placeDemoOrder,
    advanceOrderStatus,
    getReviewsForProduct,
    getReviewsForSeller,
    getReviewForOrderItem,
    getSellerRatingSummary,
    submitOrderReview,
    submitSafetyReport,
    addSellerProduct,
    updateSellerProduct,
    toggleProductAvailability,
    deleteSellerProduct,
    updateDemoProfile,
    updateNotificationPreferences,
    exportPersonalData,
    deleteLocalProfileData,
    saveAddress,
    deleteAddress,
    setDefaultAddress,
    resetDemoData,
    showToast,
    dismissToast,
    cartCount,
    cartSubtotal,
    illustrativeDeliveryFee,
    actionableBuyerOffersCount,
    pendingSellerOffersCount,
    unreadMessagesCount,
    notifications,
    notificationsLoading,
    notificationsError,
    unreadNotificationsCount,
    notificationsRealtimeStatus,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    deleteNotification,
  };

  return <MarketplaceContext.Provider value={value}>{children}</MarketplaceContext.Provider>;
}

export function useMarketplace(): MarketplaceContextValue {
  const ctx = useContext(MarketplaceContext);
  if (!ctx) {
    throw new Error('useMarketplace must be used inside MarketplaceProvider');
  }
  return ctx;
}
