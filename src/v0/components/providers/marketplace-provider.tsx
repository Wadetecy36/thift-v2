/**
 * Production adapter between the v0 storefront UI and the THRIFTED backend.
 *
 * Mount this provider inside the legacy FirebaseAuthProvider > MarketplaceProvider
 * > MessagingProvider tree. Every capability here calls the existing Firebase
 * Auth, Supabase services and media worker. Authorisation always comes from the
 * database (is_thrifted_admin / is_thrifted_authorized_seller + RLS/RPCs); the
 * resolved role in this file is only used for UI routing and data scoping.
 */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { useFirebaseAuth } from '@/context/FirebaseAuthContext'
import { useMarketplace as useLegacyMarketplace } from '@/context/MarketplaceContext'
import { useMessaging } from '@/context/MessagingContext'
import { getFirebaseAuth } from '@/lib/firebase/client'
import { updateCurrentProfile, synchronizeCurrentProfile } from '@/lib/supabase/profile'
import { checkCurrentAdminAuthorization } from '@/lib/supabase/admin'
import { checkCurrentSellerAuthorization } from '@/lib/supabase/seller'
import {
  fetchPublicListingById,
  fetchAdminInventory,
  fetchAdminCategories,
  createAdminProduct,
  updateAdminProduct,
  updateAdminProductStatus,
  deleteAdminProduct,
  getDefaultGarmentArt,
  type AdminInventoryItem,
  type ImageOrderEntry,
  type InventoryImageMutation,
  type SaveAdminProductInput,
} from '@/lib/supabase/inventory'
import {
  fetchSellerOwnListings,
  publishSellerListing,
  updateSellerListing,
  toggleSellerListingAvailability,
  deleteSellerListing,
  type SaveSellerListingInput,
  type SellerListingRecord,
} from '@/lib/supabase/sellerListings'
import {
  placeCodOrder,
  fetchCustomerOrders,
  fetchSellerOrders,
  fetchAdminOrders,
  fetchCustomerOrderById,
  fetchSellerOrderById,
  fetchAdminOrderById,
  transitionOrderStatus,
  transitionSellerOrderItems,
  type CustomerOrder,
} from '@/lib/supabase/orders'
import {
  createListingOffer,
  acceptListingOffer,
  closeListingOffer,
  counterListingOffer,
} from '@/lib/supabase/offers'
import type {
  Offer as LegacyOffer,
  ClothConditionGrade,
} from '@/types/marketplace'
import type { GhanaLocation } from '@/types/marketplace'
import type { ListingStatus } from '@/lib/supabase/inventory'

import { isGhanaLocation } from '@/v0/lib/format'
import type {
  Address,
  AddressInput,
  CheckoutInput,
  Conversation,
  Notification as V0Notification,
  Offer,
  Order,
  Product,
  ProductImageRecord,
  ProductInput,
  ProfileInput,
  Role,
  SessionUser,
  ThriftedState,
} from '@/v0/lib/types'
import {
  STORE_SETTINGS,
  conditionToDb,
  conversationFromMarketplace,
  customersFromOrders,
  emptyState,
  genderForCategory,
  ghsToPesewas,
  notificationFromApp,
  offerFromLegacy,
  orderFromDb,
  orderStatusToDb,
  productFromAdminItem,
  productFromLegacy,
  productFromSellerListing,
  sellerFromProfile,
  sessionFromFirebase,
} from '@/v0/lib/mapping'
import type {
  MarketplaceContextValue,
  ScopedDashboardData,
  ThriftedBackend,
} from '@/v0/lib/services/contracts'
import {
  canAccessAdmin,
  canAccessOwner,
  resolveUserRoles,
  type AdminAuthState,
  type SellerAuthState,
} from '@/v0/lib/services/authorization'
import {
  createAddress,
  deleteAddress,
  fetchAddresses,
  setDefaultAddress as setDefaultAddressService,
  updateAddress,
} from '@/v0/lib/services/addresses'
import {
  addFavorite,
  fetchFavoriteIds,
  removeFavorite,
} from '@/v0/lib/services/favorites'
import { fetchSellers as fetchSellerDirectory } from '@/v0/lib/services/sellers'
import { fetchAdminConversations, fetchAdminOffers } from '@/v0/lib/services/oversight'
import type { MarketplaceConversation } from '@/lib/supabase/messaging'

const MarketplaceContext = createContext<MarketplaceContextValue | null>(null)

export function MarketplaceProvider({ children }: { children: ReactNode }) {
  const {
    user: firebaseUser,
    loading: authLoading,
    profile: authProfile,
    saveProfile: legacySaveProfile,
    signInWithEmail: legacySignInWithEmail,
    signInWithGoogle: legacySignInWithGoogle,
    registerWithEmail: legacyRegisterWithEmail,
    requestPasswordReset: legacyRequestPasswordReset,
    signOut: legacySignOut,
  } = useFirebaseAuth()

  const legacy = useLegacyMarketplace()
  const messaging = useMessaging()

  const [role, setRole] = useState<Role | null>(null)
  const [roleResolved, setRoleResolved] = useState(false)
  const [roleError, setRoleError] = useState<string | null>(null)
  const [adminAuthState, setAdminAuthState] = useState<AdminAuthState>({
    status: 'unauthenticated',
  })
  const [sellerAuthState, setSellerAuthState] = useState<SellerAuthState>({
    status: 'unauthenticated',
  })
  const [roleAttempt, setRoleAttempt] = useState(0)
  const [dataLoading, setDataLoading] = useState(false)

  const [rawCustomerOrders, setRawCustomerOrders] = useState<CustomerOrder[]>([])
  const [rawOwnerOrders, setRawOwnerOrders] = useState<CustomerOrder[]>([])
  const [rawAdminOrders, setRawAdminOrders] = useState<CustomerOrder[]>([])
  const [sellerListings, setSellerListings] = useState<SellerListingRecord[]>([])
  const [adminItems, setAdminItems] = useState<AdminInventoryItem[]>([])
  const [adminOffers, setAdminOffers] = useState<LegacyOffer[]>([])
  const [adminConversations, setAdminConversations] = useState<MarketplaceConversation[]>([])
  const [addresses, setAddresses] = useState<Address[]>([])
  const [savedIds, setSavedIds] = useState<string[]>([])
  const [sellerDirectory, setSellerDirectory] = useState<
    ReturnType<typeof sellerFromProfile>[]
  >([])
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('thrifted_cart_sizes') : null
      if (!raw) return {}
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, string>)
        : {}
    } catch {
      return {}
    }
  })

  useEffect(() => {
    try {
      window.localStorage.setItem('thrifted_cart_sizes', JSON.stringify(selectedSizes))
    } catch {
      // Ignore storage quota errors for optional size selections.
    }
  }, [selectedSizes])

  const retryRoleResolution = () => {
    setRoleAttempt((count) => count + 1)
  }

  /* ---------------------------------------------------------------------- */
  /* Role resolution — database RPCs, fail closed                            */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    let cancelled = false
    if (authLoading) {
      setRoleResolved(false)
      setRoleError(null)
      return
    }
    if (!firebaseUser) {
      setRole(null)
      setRoleError(null)
      setAdminAuthState({ status: 'unauthenticated' })
      setSellerAuthState({ status: 'unauthenticated' })
      setRoleResolved(true)
      return
    }

    setRoleResolved(false)
    setRoleError(null)
    void resolveUserRoles({
      hasUser: true,
      checkAdmin: checkCurrentAdminAuthorization,
      checkSeller: checkCurrentSellerAuthorization,
    }).then((resolved) => {
      if (cancelled) return
      setRole(resolved.role)
      setRoleError(resolved.roleError)
      setAdminAuthState(resolved.adminState)
      setSellerAuthState(resolved.sellerState)
      setRoleResolved(true)
    })

    return () => {
      cancelled = true
    }
  }, [authLoading, firebaseUser, roleAttempt])

  /* ---------------------------------------------------------------------- */
  /* Role-scoped data loads                                                  */
  /* ---------------------------------------------------------------------- */

  const isAdmin = adminAuthState.status === 'authorized'
  const isStoreOwner = sellerAuthState.status === 'authorized'

  useEffect(() => {
    if (authLoading) return
    if (!firebaseUser) {
      setRawCustomerOrders([])
      setRawOwnerOrders([])
      setRawAdminOrders([])
      setSellerListings([])
      setAdminItems([])
      setAdminOffers([])
      setAdminConversations([])
      setAddresses([])
      setSavedIds([])
      setSellerDirectory([])
      setDataLoading(false)
      return
    }
    if (!roleResolved || !role) return

    let cancelled = false
    setDataLoading(true)
    const tasks: Promise<void>[] = []

    if (!isAdmin && !isStoreOwner) {
      setSellerListings([])
      setRawOwnerOrders([])
      setAdminItems([])
      setRawAdminOrders([])
      setAdminOffers([])
      setAdminConversations([])
      setSellerDirectory([])
      tasks.push(
        fetchCustomerOrders().then((rows) => {
          if (!cancelled) setRawCustomerOrders(rows)
        }),
        fetchAddresses().then((rows) => {
          if (!cancelled) setAddresses(rows)
        }),
        fetchFavoriteIds().then((ids) => {
          if (!cancelled) setSavedIds(ids)
        }),
      )
    } else {
      setRawCustomerOrders([])
      setAddresses([])
      setSavedIds([])

      if (isStoreOwner) {
        tasks.push(
          fetchSellerOwnListings().then((rows) => {
            if (!cancelled) setSellerListings(rows)
          }),
          fetchSellerOrders().then((rows) => {
            if (!cancelled) setRawOwnerOrders(rows)
          }),
        )
      } else {
        setSellerListings([])
        setRawOwnerOrders([])
      }

      if (isAdmin) {
        tasks.push(
          fetchAdminInventory().then((rows) => {
            if (!cancelled) setAdminItems(rows)
          }),
          fetchAdminOrders().then((rows) => {
            if (!cancelled) setRawAdminOrders(rows)
          }),
          fetchSellerDirectory().then((rows) => {
            if (!cancelled) setSellerDirectory(rows)
          }),
          fetchAdminOffers().then((rows) => {
            if (!cancelled) setAdminOffers(rows)
          }),
          fetchAdminConversations().then((rows) => {
            if (!cancelled) setAdminConversations(rows)
          }),
        )
      } else {
        setAdminItems([])
        setRawAdminOrders([])
        setAdminOffers([])
        setAdminConversations([])
        setSellerDirectory([])
      }
    }

    void Promise.allSettled(tasks).then((results) => {
      if (cancelled) return
      for (const result of results) {
        if (result.status === 'rejected') {
          console.warn('[v0] role data load failed', result.reason)
        }
      }
      setDataLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [authLoading, firebaseUser, role, roleResolved, isAdmin, isStoreOwner])

  /* ---------------------------------------------------------------------- */
  /* Projected state                                                         */
  /* ---------------------------------------------------------------------- */

  const session = useMemo<SessionUser | null>(() => {
    if (!firebaseUser || !role) return null
    return sessionFromFirebase(firebaseUser, authProfile, role, {
      isAdmin,
      isStoreOwner,
    })
  }, [firebaseUser, role, authProfile, isAdmin, isStoreOwner])

  const storefrontProducts = useMemo<Product[]>(
    () => legacy.products.map((product) => productFromLegacy(product)),
    [legacy.products],
  )

  const ownerProducts = useMemo<Product[]>(
    () => sellerListings.map((record) => productFromSellerListing(record)),
    [sellerListings],
  )

  const adminProducts = useMemo<Product[]>(
    () => adminItems.map((item) => productFromAdminItem(item)),
    [adminItems],
  )

  const products = useMemo<Product[]>(() => {
    if (role === 'owner') return ownerProducts
    if (role === 'admin') return adminProducts
    return storefrontProducts
  }, [role, ownerProducts, adminProducts, storefrontProducts])

  const productLookup = useMemo(() => {
    const lookup = new Map<string, Product>()
    for (const product of storefrontProducts) lookup.set(product.id, product)
    for (const product of ownerProducts) lookup.set(product.id, product)
    for (const product of adminProducts) lookup.set(product.id, product)
    return lookup
  }, [storefrontProducts, ownerProducts, adminProducts])

  const customerOrders = useMemo<Order[]>(
    () =>
      rawCustomerOrders.map((order) =>
        orderFromDb({ ...order, order_items: order.order_items ?? [] }, productLookup),
      ),
    [rawCustomerOrders, productLookup],
  )

  const ownerOrders = useMemo<Order[]>(
    () =>
      rawOwnerOrders.map((order) =>
        orderFromDb({ ...order, order_items: order.order_items ?? [] }, productLookup),
      ),
    [rawOwnerOrders, productLookup],
  )

  const adminOrders = useMemo<Order[]>(
    () =>
      rawAdminOrders.map((order) =>
        orderFromDb({ ...order, order_items: order.order_items ?? [] }, productLookup),
      ),
    [rawAdminOrders, productLookup],
  )

  const orders = useMemo<Order[]>(() => {
    if (role === 'admin') return adminOrders
    if (role === 'owner') return ownerOrders
    return customerOrders
  }, [role, adminOrders, ownerOrders, customerOrders])

  const ownerOffers = useMemo<Offer[]>(
    () => legacy.offers.map((offer) => offerFromLegacy(offer)),
    [legacy.offers],
  )

  const adminOffersList = useMemo<Offer[]>(
    () => adminOffers.map((offer) => offerFromLegacy(offer)),
    [adminOffers],
  )

  const offers = useMemo<Offer[]>(
    () => (role === 'admin' ? adminOffersList : ownerOffers),
    [role, adminOffersList, ownerOffers],
  )

  const notifications = useMemo<V0Notification[]>(
    () => legacy.notifications.map(notificationFromApp),
    [legacy.notifications],
  )

  const customers = useMemo(() => {
    if (!firebaseUser || !role) return []
    const selfProfile = {
      id: firebaseUser.uid,
      name: session?.name ?? 'THRIFTED user',
      email: firebaseUser.email ?? '',
      phone: authProfile?.phone ?? '',
      city: authProfile?.default_location ?? '',
    }
    if (isAdmin) {
      return customersFromOrders(adminOrders, selfProfile)
    }
    return customersFromOrders([], selfProfile)
  }, [firebaseUser, role, isAdmin, session, authProfile, adminOrders])

  const mapConversationList = (
    sourceConversations: readonly MarketplaceConversation[],
    viewerRole: 'customer' | 'owner' | 'admin',
    referenceOrders: readonly Order[],
  ): Conversation[] => {
    if (!firebaseUser || !role) return []
    const buyerNameById = new Map(
      referenceOrders.map((order) => [order.customerId, order.customerName]),
    )
    return sourceConversations.map((conversation) => {
      const existingListing = productLookup.get(conversation.listingId)
      return conversationFromMarketplace(
        conversation,
        messaging.messagesByConversationId[conversation.id] ?? [],
        {
          uid: firebaseUser.uid,
          role: viewerRole,
          name: session?.name,
        },
        {
          listingTitle: existingListing?.name ?? conversation.listingTitleSnapshot ?? undefined,
          customerName:
            buyerNameById.get(conversation.buyerUid) ??
            (conversation.buyerUid === firebaseUser.uid ? session?.name : undefined),
        },
      )
    })
  }

  const adminConversationsList = useMemo<Conversation[]>(() => {
    if (!isAdmin) return []
    return mapConversationList(adminConversations, 'admin', adminOrders)
  }, [isAdmin, firebaseUser, role, session, adminOrders, adminConversations, messaging.messagesByConversationId, productLookup])

  const ownerConversationsList = useMemo<Conversation[]>(() => {
    if (!isStoreOwner) return []
    const ownerThreads = messaging.conversations.filter(
      (conversation) => conversation.buyerUid !== firebaseUser?.uid,
    )
    return mapConversationList(
      ownerThreads,
      'owner',
      ownerOrders.length > 0 ? ownerOrders : adminOrders,
    )
  }, [isStoreOwner, firebaseUser, role, session, ownerOrders, adminOrders, messaging.conversations, messaging.messagesByConversationId, productLookup])

  const customerConversationsList = useMemo<Conversation[]>(() => {
    if (!firebaseUser || !role) return []
    return mapConversationList(messaging.conversations, 'customer', customerOrders)
  }, [firebaseUser, role, session, customerOrders, messaging.conversations, messaging.messagesByConversationId, productLookup])

  const conversations = useMemo<Conversation[]>(() => {
    if (!firebaseUser || !role) return []
    if (role === 'admin') return adminConversationsList
    if (role === 'owner') return ownerConversationsList
    return customerConversationsList
  }, [
    firebaseUser,
    role,
    adminConversationsList,
    ownerConversationsList,
    customerConversationsList,
  ])

  const adminData = useMemo<ScopedDashboardData>(
    () => ({
      products: adminProducts,
      orders: adminOrders,
      offers: adminOffersList,
      conversations: adminConversationsList,
    }),
    [adminProducts, adminOrders, adminOffersList, adminConversationsList],
  )

  const ownerData = useMemo<ScopedDashboardData>(
    () => ({
      products: ownerProducts,
      orders: ownerOrders,
      offers: ownerOffers,
      conversations: ownerConversationsList,
    }),
    [ownerProducts, ownerOrders, ownerOffers, ownerConversationsList],
  )

  const cart = useMemo(
    () =>
      legacy.cart.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        selectedSize: item.selectedSize ?? selectedSizes[item.productId],
        agreedPrice: item.agreedPrice,
        offerId: item.offerId,
      })),
    [legacy.cart, selectedSizes],
  )

  const state = useMemo<ThriftedState>(() => {
    if (!firebaseUser) {
      return {
        ...emptyState(null),
        products,
        cart,
        settings: STORE_SETTINGS,
      }
    }
    return {
      products,
      customers,
      addresses,
      orders,
      offers,
      conversations,
      notifications,
      sellers: sellerDirectory,
      settings: STORE_SETTINGS,
      cart,
      savedIds,
      session,
    }
  }, [
    firebaseUser,
    products,
    customers,
    addresses,
    orders,
    offers,
    conversations,
    notifications,
    sellerDirectory,
    cart,
    savedIds,
    session,
  ])

  const refreshCatalog = legacy.refreshStorefrontCatalog

  const hydrated =
    !authLoading &&
    (!firebaseUser || (roleResolved && !dataLoading)) &&
    (isAdmin || isStoreOwner ? true : !legacy.catalogLoading)

  /* ---------------------------------------------------------------------- */
  /* Backend helpers                                                         */
  /* ---------------------------------------------------------------------- */

  async function refreshOwnerListings(): Promise<void> {
    setSellerListings(await fetchSellerOwnListings())
  }

  async function refreshAdminListings(): Promise<void> {
    setAdminItems(await fetchAdminInventory())
  }

  async function refreshScopedInventories(executedScope: 'owner' | 'admin'): Promise<void> {
    if (executedScope === 'owner') {
      await refreshOwnerListings()
      if (isAdmin) {
        await refreshAdminListings().catch(() => undefined)
      }
    } else {
      await refreshAdminListings()
      if (isStoreOwner) {
        await refreshOwnerListings().catch(() => undefined)
      }
    }
  }

  function buildImageMutation(
    input: ProductInput,
    existing: readonly ProductImageRecord[] | undefined,
  ): InventoryImageMutation<File> | undefined {
    const newFiles = input.newFiles ?? []
    const removedIds = new Set(input.removedImageIds ?? [])
    const existingRecords = existing ?? []
    if (newFiles.length === 0 && removedIds.size === 0) return undefined

    const kept = existingRecords.filter((record) => !removedIds.has(record.id))
    const removed = existingRecords
      .filter((record) => removedIds.has(record.id))
      .map((record) => ({ id: record.id, storagePath: record.storagePath }))
    const ordered: ImageOrderEntry[] = [
      ...kept.map((record) => ({
        kind: 'existing' as const,
        id: record.id,
        storagePath: record.storagePath,
      })),
      ...newFiles.map((_, index) => ({ kind: 'new' as const, newFileIndex: index })),
    ]
    return { ordered, newFiles, removed }
  }

  function resolveLocation(value: string): GhanaLocation {
    const trimmed = value.trim()
    if (!isGhanaLocation(trimmed)) {
      throw new Error('Select a supported Ghana delivery town.')
    }
    return trimmed
  }

  function toSellerListingInput(
    input: ProductInput,
    statusOverride?: ListingStatus,
  ): SaveSellerListingInput {
    if (!Number.isFinite(input.price) || input.price <= 0) {
      throw new Error('Enter a selling price greater than GH₵ 0.')
    }
    const garmentArt = {
      ...getDefaultGarmentArt(input.category),
      conditionGrade: input.condition as ClothConditionGrade,
    }
    return {
      title: input.name.trim(),
      description: input.description.trim(),
      category: input.category,
      gender: genderForCategory(input.category),
      brand: input.brand.trim(),
      pricePesewas: ghsToPesewas(input.price),
      previousPricePesewas:
        input.originalPrice !== undefined && input.originalPrice > 0
          ? ghsToPesewas(input.originalPrice)
          : null,
      condition: conditionToDb(input.condition),
      size: input.size.trim(),
      location: resolveLocation(input.location),
      stock: input.stock,
      negotiable: true,
      deliveryOption: 'Rider Delivery',
      garmentArt,
      status: statusOverride ?? (input.published ? 'published' : 'draft'),
    }
  }

  function toSellerInputFromProduct(
    product: Product,
    status: ListingStatus,
  ): SaveSellerListingInput {
    return toSellerListingInput(
      {
        name: product.name,
        brand: product.brand,
        price: product.price,
        originalPrice: product.originalPrice,
        size: product.size,
        condition: product.condition,
        category: product.category,
        image: product.image,
        images: product.images,
        location: product.location,
        description: product.description,
        tags: product.tags,
        stock: product.stock,
        published: product.published,
      },
      status,
    )
  }

  async function resolveAdminCategoryId(category: string): Promise<string> {
    const categories = await fetchAdminCategories()
    const match = categories.find((entry) => entry.name === category)
    if (!match) throw new Error('Select a valid catalogue category.')
    return match.id
  }

  function toAdminProductInput(
    input: ProductInput,
    categoryId: string,
    existing?: AdminInventoryItem,
  ): SaveAdminProductInput {
    if (!Number.isFinite(input.price) || input.price <= 0) {
      throw new Error('Enter a selling price greater than GH₵ 0.')
    }
    return {
      title: input.name.trim(),
      description: input.description.trim(),
      defects: existing?.defects ?? null,
      categoryId,
      gender: genderForCategory(input.category),
      brand: input.brand.trim(),
      size: input.size.trim(),
      condition: conditionToDb(input.condition),
      location: resolveLocation(input.location),
      deliveryOption: existing?.deliveryOption ?? 'Rider Delivery',
      negotiable: existing?.negotiable ?? true,
      pricePesewas: ghsToPesewas(input.price),
      previousPricePesewas:
        input.originalPrice !== undefined && input.originalPrice > 0
          ? ghsToPesewas(input.originalPrice)
          : null,
      acquisitionCostPesewas: existing?.acquisitionCostPesewas ?? 0,
      cleaningRepairCostPesewas: existing?.cleaningRepairCostPesewas ?? 0,
      stock: input.stock,
      status: input.published ? 'published' : 'draft',
      garmentArt: {
        ...getDefaultGarmentArt(input.category),
        conditionGrade: input.condition as ClothConditionGrade,
      },
    }
  }

  function buildConversation(
    conversationId: string,
    viewerScope: 'customer' | 'owner' | 'admin' = role === 'owner'
      ? 'owner'
      : role === 'admin'
        ? 'admin'
        : 'customer',
  ): Conversation {
    if (!firebaseUser || !role) {
      throw new Error('Sign in to view this conversation.')
    }
    const raw = (
      viewerScope === 'admin' ? adminConversations : messaging.conversations
    ).find((entry) => entry.id === conversationId)
    if (!raw) throw new Error('Conversation not found.')
    const product = productLookup.get(raw.listingId)
    const refOrders = viewerScope === 'admin' ? adminOrders : ownerOrders.length > 0 ? ownerOrders : customerOrders
    const buyerOrder = refOrders.find((order) => order.customerId === raw.buyerUid)
    return conversationFromMarketplace(
      raw,
      messaging.messagesByConversationId[conversationId] ?? [],
      { uid: firebaseUser.uid, role: viewerScope, name: session?.name },
      {
        listingTitle: product?.name ?? raw.listingTitleSnapshot ?? undefined,
        customerName:
          buyerOrder?.customerName ??
          (raw.buyerUid === firebaseUser.uid ? session?.name : undefined),
      },
    )
  }

  /* ---------------------------------------------------------------------- */
  /* Backend implementation                                                  */
  /* ---------------------------------------------------------------------- */

  async function resolveSessionAfterAuth(
    fallbackName?: string,
  ): Promise<SessionUser> {
    const current = getFirebaseAuth().currentUser
    if (!current) {
      throw new Error('Sign in did not complete. Please try again.')
    }
    const resolved = await resolveUserRoles({
      hasUser: true,
      checkAdmin: checkCurrentAdminAuthorization,
      checkSeller: checkCurrentSellerAuthorization,
    })
    setRole(resolved.role)
    setRoleError(resolved.roleError)
    setAdminAuthState(resolved.adminState)
    setSellerAuthState(resolved.sellerState)
    setRoleResolved(true)
    if (!resolved.role) {
      throw new Error(
        resolved.roleError ??
          'Unable to verify your account permissions right now. Please try again.',
      )
    }
    let profile = null
    try {
      profile = await synchronizeCurrentProfile()
    } catch {
      profile = null
    }
    return sessionFromFirebase(
      current,
      profile ?? (fallbackName ? { full_name: fallbackName } : null),
      resolved.role,
      { isAdmin: resolved.isAdmin, isStoreOwner: resolved.isStoreOwner },
    )
  }

  const backend: ThriftedBackend = {
    async signIn(email, password) {
      await legacySignInWithEmail(email, password)
      return resolveSessionAfterAuth()
    },

    async signInWithGoogle() {
      await legacySignInWithGoogle()
      return resolveSessionAfterAuth()
    },

    async register(input) {
      await legacyRegisterWithEmail(input.name, input.email, input.password)
      const current = getFirebaseAuth().currentUser
      if (!current) {
        throw new Error('Account creation did not complete. Please try again.')
      }
      try {
        await synchronizeCurrentProfile()
        await updateCurrentProfile({
          full_name: input.name.trim().slice(0, 120),
          phone: input.phone.trim(),
        })
      } catch {
        // Profile metadata can be completed later in Settings; auth already succeeded.
      }
      return resolveSessionAfterAuth(input.name.trim())
    },

    async requestPasswordReset(email) {
      const trimmed = email.trim()
      await legacyRequestPasswordReset(trimmed)
      return { ok: true, email: trimmed }
    },

    async signOut() {
      await legacySignOut()
    },

    async updateProfile(input: ProfileInput) {
      if (!firebaseUser || !role) {
        throw new Error('Sign in to update your profile.')
      }
      const updates: Parameters<typeof legacySaveProfile>[0] = {
        full_name: input.name.trim().slice(0, 120),
        phone: input.phone.trim(),
      }
      if (input.city !== undefined && input.city !== '') {
        updates.default_location = resolveLocation(input.city)
      }
      await legacySaveProfile(updates)
      return {
        id: firebaseUser.uid,
        name: updates.full_name ?? session?.name ?? '',
        email: firebaseUser.email ?? '',
        role,
      }
    },

    async createProduct(input, scope) {
      const targetScope = scope ?? (canAccessAdmin(session) ? 'admin' : 'owner')
      if (targetScope === 'admin') {
        if (!canAccessAdmin(session)) {
          throw new Error('Only the super admin can create admin products.')
        }
        const categoryId = await resolveAdminCategoryId(input.category)
        const mutation = buildImageMutation(input, undefined)
        if (!mutation || mutation.newFiles.length === 0) {
          throw new Error('Add at least one photo before creating this listing.')
        }
        const created = await createAdminProduct(
          toAdminProductInput(input, categoryId),
          mutation,
        )
        await refreshScopedInventories('admin')
        return productFromAdminItem(created)
      }
      if (canAccessOwner(session)) {
        const mutation = buildImageMutation(input, undefined)
        if (!mutation || mutation.newFiles.length === 0) {
          throw new Error('Add at least one photo before creating this listing.')
        }
        const created = await publishSellerListing(toSellerListingInput(input), mutation)
        await refreshScopedInventories('owner')
        return productFromSellerListing(created)
      }
      throw new Error('Only an authorised store owner or admin can create listings.')
    },

    async updateProduct(id, input, scope) {
      const existingProduct = productLookup.get(id)
      if (!existingProduct) throw new Error('Listing not found.')
      const targetScope = scope ?? (canAccessAdmin(session) ? 'admin' : 'owner')
      if (targetScope === 'admin') {
        if (!canAccessAdmin(session)) {
          throw new Error('Only the super admin can edit admin products.')
        }
        const existingItem = adminItems.find((item) => item.id === id)
        const categoryId = await resolveAdminCategoryId(input.category)
        const mutation = buildImageMutation(input, existingProduct.imageRecords)
        const updated = await updateAdminProduct(
          id,
          toAdminProductInput(input, categoryId, existingItem),
          mutation,
        )
        await refreshScopedInventories('admin')
        return productFromAdminItem(updated)
      }
      if (canAccessOwner(session)) {
        const ownerProduct = ownerProducts.find((item) => item.id === id) ?? existingProduct
        const mutation = buildImageMutation(input, ownerProduct.imageRecords)
        const updated = await updateSellerListing(
          id,
          toSellerListingInput(input),
          mutation,
        )
        await refreshScopedInventories('owner')
        return productFromSellerListing(updated)
      }
      throw new Error('Only an authorised store owner or admin can edit listings.')
    },

    async setProductPublished(id, published, scope) {
      const targetScope = scope ?? (canAccessAdmin(session) ? 'admin' : 'owner')
      const current =
        (targetScope === 'owner'
          ? ownerProducts.find((item) => item.id === id)
          : adminProducts.find((item) => item.id === id)) ?? productLookup.get(id)
      if (!current) throw new Error('Listing not found.')
      if (targetScope === 'owner') {
        if (!canAccessOwner(session)) {
          throw new Error('Only an authorised store owner can change store listing visibility.')
        }
        if (current.published === published) return
        if (published && current.stock < 1) {
          throw new Error('Set stock to at least 1 before publishing this listing.')
        }
        await toggleSellerListingAvailability(id)
        await refreshScopedInventories('owner')
        return
      }
      if (canAccessAdmin(session)) {
        await updateAdminProductStatus(id, published ? 'published' : 'paused')
        await refreshScopedInventories('admin')
        return
      }
      throw new Error('Only an authorised store owner or admin can change listing visibility.')
    },

    async archiveProduct(id, archived, scope) {
      const targetScope = scope ?? (canAccessAdmin(session) ? 'admin' : 'owner')
      const current =
        (targetScope === 'owner'
          ? ownerProducts.find((item) => item.id === id)
          : adminProducts.find((item) => item.id === id)) ?? productLookup.get(id)
      if (!current) throw new Error('Listing not found.')
      if (targetScope === 'owner') {
        if (!canAccessOwner(session)) {
          throw new Error('Only an authorised store owner can archive store listings.')
        }
        await updateSellerListing(
          id,
          toSellerInputFromProduct(current, archived ? 'paused' : 'draft'),
        )
        await refreshScopedInventories('owner')
        return
      }
      if (canAccessAdmin(session)) {
        await updateAdminProductStatus(id, archived ? 'paused' : 'draft')
        await refreshScopedInventories('admin')
        return
      }
      throw new Error('Only an authorised store owner or admin can archive listings.')
    },

    async deleteProduct(id, scope) {
      const targetScope = scope ?? (canAccessAdmin(session) ? 'admin' : 'owner')
      if (targetScope === 'admin') {
        if (!canAccessAdmin(session)) {
          throw new Error('Only the super admin can delete admin listings.')
        }
        await deleteAdminProduct(id)
        await refreshScopedInventories('admin')
        return
      }
      if (canAccessOwner(session)) {
        await deleteSellerListing(id)
        await refreshScopedInventories('owner')
        return
      }
      throw new Error('Only an authorised store owner or admin can delete listings.')
    },

    async addToCart(productId, quantity, selectedSize, maxSizeStock) {
      const normalizedSize = selectedSize?.trim() || undefined
      const added = legacy.addToCart(productId, quantity ?? 1, normalizedSize, maxSizeStock)
      if (!added) {
        throw new Error('This piece is not available to add to your cart right now.')
      }
      // Clear legacy single-size map entry once size is stored on the cart line itself.
      setSelectedSizes((prev) => {
        if (!(productId in prev)) return prev
        const next = { ...prev }
        delete next[productId]
        return next
      })
    },

    async setCartQuantity(productId, quantity, selectedSize) {
      legacy.updateCartQty(productId, quantity, selectedSize)
    },

    async removeFromCart(productId, selectedSize) {
      legacy.removeFromCart(productId, selectedSize)
      if (!selectedSize) {
        setSelectedSizes((prev) => {
          if (!(productId in prev)) return prev
          const next = { ...prev }
          delete next[productId]
          return next
        })
      }
    },

    async clearCart() {
      legacy.clearCart()
      setSelectedSizes({})
    },

    async addOfferToCart(offerId) {
      if (!firebaseUser || role !== 'customer') {
        throw new Error('Sign in with a customer account to use an accepted offer.')
      }
      const added = legacy.addOfferToCart(offerId)
      if (!added) {
        throw new Error('That accepted offer can no longer be added to your cart.')
      }
    },

    async toggleSaved(productId) {
      if (!firebaseUser) {
        throw new Error('Sign in to save pieces to your account.')
      }
      const isSaved = savedIds.includes(productId)
      if (isSaved) {
        await removeFavorite(productId)
      } else {
        await addFavorite(productId)
      }
      setSavedIds(await fetchFavoriteIds())
      return !isSaved
    },

    async placeOrder(input: CheckoutInput) {
      if (!firebaseUser || role !== 'customer') {
        throw new Error('Sign in with a customer account to place an order.')
      }
      if (input.fulfilment !== 'delivery') {
        throw new Error('Pick-up is not available. All orders are delivered by rider.')
      }
      if (!input.address) {
        throw new Error('Enter a delivery address.')
      }
      const deliveryLocation = resolveLocation(input.address.city)
      const deliveryAddress = input.address.line1.trim()
      if (deliveryAddress.length < 4) {
        throw new Error('Enter your street address or house number.')
      }
      if (legacy.cart.length === 0) {
        throw new Error('Your cart is empty.')
      }
      const items = legacy.cart.map((item) => {
        const product = productLookup.get(item.productId)
        if (!product) {
          throw new Error('One or more pieces in your cart are no longer available.')
        }
        const selectedSize = item.selectedSize ?? selectedSizes[item.productId]
        if (item.offerId) {
          return {
            listingId: item.productId,
            quantity: item.quantity,
            unitPriceGhs: product.price,
            selectedSize,
            offerId: item.offerId,
            agreedPrice: item.agreedPrice ?? product.price,
          }
        }
        return {
          listingId: item.productId,
          quantity: item.quantity,
          unitPriceGhs: product.price,
          selectedSize,
        }
      })
      const instructions =
        [input.address.landmark?.trim(), input.note?.trim()].filter(Boolean).join('\n') ||
        undefined
      const created = await placeCodOrder({
        idempotencyKey: crypto.randomUUID(),
        customerName: input.customerName.trim(),
        phone: input.phone.trim(),
        deliveryLocation,
        deliveryAddress,
        deliveryInstructions: instructions,
        items,
      })
      let full = await fetchCustomerOrderById(created.id)
      if (!full) {
        full = { ...created, order_items: [] }
      }
      legacy.clearCart()
      setSelectedSizes({})
      try {
        setRawCustomerOrders(await fetchCustomerOrders())
      } catch {
        // Keep the placed order response even if the list refresh fails.
      }
      return orderFromDb(full, productLookup)
    },

    async updateOrderStatus(orderId, status, actor) {
      if (!firebaseUser) {
        throw new Error('Sign in to update this order.')
      }
      const allowed = actor === 'admin' ? canAccessAdmin(session) : canAccessOwner(session)
      if (!allowed) {
        throw new Error('You do not have permission to update this order.')
      }
      const dbStatus = orderStatusToDb(status)
      let updated: CustomerOrder | null = null
      if (actor === 'admin') {
        await transitionOrderStatus(orderId, dbStatus, dbStatus === 'delivered')
        updated = await fetchAdminOrderById(orderId)
      } else {
        if (
          dbStatus !== 'confirmed' &&
          dbStatus !== 'processing' &&
          dbStatus !== 'dispatched'
        ) {
          throw new Error(
            'Store owners can confirm, pack and dispatch orders. Delivery and cancellations are handled by THRIFTED admin.',
          )
        }
        await transitionSellerOrderItems(orderId, dbStatus)
        updated = await fetchSellerOrderById(orderId)
      }
      try {
        if (isAdmin) {
          setRawAdminOrders(await fetchAdminOrders())
        }
        if (isStoreOwner) {
          setRawOwnerOrders(await fetchSellerOrders())
        }
      } catch {
        // Fall through with the targeted order fetch below.
      }
      if (!updated) {
        throw new Error('Order was updated but could not be reloaded.')
      }
      return orderFromDb(updated, productLookup)
    },

    async makeOffer(input) {
      if (!firebaseUser || role !== 'customer') {
        throw new Error('Sign in with a customer account to send an offer.')
      }
      const created = await createListingOffer(input.productId, input.amount, input.message)
      await legacy.refreshOffers().catch(() => undefined)
      return offerFromLegacy(created)
    },

    async respondToOffer(offerId, decision, actor) {
      if (actor === 'admin') {
        throw new Error('Admins can review offers only and cannot accept or decline them.')
      }
      if (!firebaseUser) {
        throw new Error('Sign in to respond to this offer.')
      }
      const allowed =
        actor === 'owner' ? canAccessOwner(session) : role === 'customer'
      if (!allowed) {
        throw new Error('You do not have permission to respond to this offer.')
      }
      let result: LegacyOffer
      if (decision === 'accepted') {
        result = await acceptListingOffer(offerId)
      } else if (actor === 'owner') {
        result = await closeListingOffer(offerId, 'reject')
      } else {
        const current = legacy.offers.find((offer) => offer.id === offerId)
        const action = current?.status === 'Countered' ? 'reject' : 'withdraw'
        result = await closeListingOffer(offerId, action)
      }
      await legacy.refreshOffers().catch(() => undefined)
      if (isAdmin) {
        setAdminOffers(await fetchAdminOffers().catch(() => adminOffers))
      }
      return offerFromLegacy(result)
    },

    async counterOffer(offerId, amount, message, actor) {
      if (!firebaseUser) {
        throw new Error('Sign in to send a counteroffer.')
      }
      if (actor === 'admin') {
        throw new Error('Admins can review offers only and cannot send counteroffers.')
      }
      const allowed =
        actor === 'owner'
          ? canAccessOwner(session)
          : actor === 'customer'
            ? role === 'customer'
            : role === 'customer' || canAccessOwner(session)
      if (!allowed) {
        throw new Error('Admins can review offers only and cannot send counteroffers.')
      }
      const result = await counterListingOffer(offerId, amount, message)
      await legacy.refreshOffers().catch(() => undefined)
      if (isAdmin) {
        setAdminOffers(await fetchAdminOffers().catch(() => adminOffers))
      }
      return offerFromLegacy(result)
    },

    async withdrawOffer(offerId) {
      if (!firebaseUser || role !== 'customer') {
        throw new Error('Only the signed-in buyer can withdraw their offer.')
      }
      const result = await closeListingOffer(offerId, 'withdraw')
      await legacy.refreshOffers().catch(() => undefined)
      return offerFromLegacy(result)
    },

    async sendMessage(conversationId, body, sender, options) {
      if (!firebaseUser) {
        throw new Error('Sign in to send messages.')
      }
      const targetScope =
        options?.scope ??
        (sender === 'customer'
          ? 'customer'
          : canAccessOwner(session) && !canAccessAdmin(session)
            ? 'owner'
            : role === 'admin'
              ? 'admin'
              : 'owner')

      if (targetScope === 'admin') {
        throw new Error('Admins can review conversations but cannot send messages.')
      }
      if (targetScope === 'owner' && !canAccessOwner(session)) {
        throw new Error(
          'Only an enrolled active store owner (verified via is_thrifted_authorized_seller()) can reply in store conversations.',
        )
      }
      if (targetScope === 'customer') {
        const conv = messaging.conversations.find((entry) => entry.id === conversationId)
        if (!conv || conv.buyerUid !== firebaseUser.uid) {
          throw new Error('Customers can only send messages in their own conversations.')
        }
      }

      const sent = await messaging.sendConversationMessage(conversationId, body, {
        attachmentFile: options?.attachmentFile ?? null,
      })
      if (!sent) throw new Error('Write a message or attach a photo before sending.')
      if (isAdmin) {
        void fetchAdminConversations()
          .then((rows) => setAdminConversations(rows))
          .catch(() => undefined)
      }
      return buildConversation(conversationId, targetScope)
    },

    async markConversationRead(conversationId, reader, scope) {
      if (!firebaseUser) return
      try {
        await messaging.loadConversationMessages(conversationId)
      } catch {
        // Loading errors surface separately in the workspace state.
      }
      const targetScope =
        scope ??
        (reader === 'customer'
          ? 'customer'
          : role === 'admin' && !canAccessOwner(session)
            ? 'admin'
            : 'owner')

      // Admin moderation oversight is strictly read-only; never mutate unread counters or read markers.
      if (targetScope === 'admin') return
      if (targetScope === 'owner' && !canAccessOwner(session)) return

      await messaging.markConversationAsRead(conversationId)
      if (isAdmin) {
        void fetchAdminConversations()
          .then((rows) => setAdminConversations(rows))
          .catch(() => undefined)
      }
    },

    async loadConversationMessages(conversationId) {
      if (!firebaseUser) return
      await messaging.loadConversationMessages(conversationId)
    },

    async openListingConversation(listingId, sellerUid) {
      if (!firebaseUser || role !== 'customer') {
        throw new Error('Sign in with a customer account to message the store.')
      }
      let seller = sellerUid
      let title: string | undefined
      const product = productLookup.get(listingId)
      if (product) {
        seller = seller || product.sellerId
        title = product.name
      }
      if (!seller) {
        const fetched = await fetchPublicListingById(listingId)
        if (fetched) {
          seller = fetched.product.sellerId
          title = fetched.product.title
        }
      }
      if (!seller) {
        throw new Error('Could not find the seller for this piece.')
      }
      const raw = await messaging.openConversationForListing({
        sellerUid: seller,
        listingId,
        listingTitle: title,
      })
      return conversationFromMarketplace(
        raw,
        messaging.messagesByConversationId[raw.id] ?? [],
        { uid: firebaseUser.uid, role: 'customer', name: session?.name },
        { listingTitle: title, customerName: session?.name },
      )
    },

    async markNotificationRead(id) {
      if (!firebaseUser) return
      await legacy.markNotificationRead(id)
    },

    async markAllNotificationsRead() {
      if (!firebaseUser) return
      await legacy.markAllNotificationsRead()
    },

    async addAddress(input: AddressInput) {
      const created = await createAddress(input)
      const latest = await fetchAddresses()
      setAddresses(latest)
      return latest.find((entry) => entry.id === created.id) ?? created
    },

    async updateAddress(id, input: AddressInput) {
      const updated = await updateAddress(id, input)
      const latest = await fetchAddresses()
      setAddresses(latest)
      return latest.find((entry) => entry.id === updated.id) ?? updated
    },

    async removeAddress(id) {
      await deleteAddress(id)
      setAddresses(await fetchAddresses())
    },

    async setDefaultAddress(id) {
      await setDefaultAddressService(id)
      setAddresses(await fetchAddresses())
    },
  }

  return (
    <MarketplaceContext.Provider
      value={{
        state,
        adminData,
        ownerData,
        backend,
        hydrated,
        hasAuthenticatedUser: Boolean(firebaseUser),
        roleError,
        adminAuthState,
        sellerAuthState,
        retryRoleResolution,
        catalogLoading: legacy.catalogLoading,
        catalogError: legacy.catalogError,
        catalogSource: legacy.catalogSource,
        refreshCatalog,
      }}
    >
      {children}
    </MarketplaceContext.Provider>
  )
}

export function useMarketplace(): MarketplaceContextValue {
  const context = useContext(MarketplaceContext)
  if (!context) {
    throw new Error('useMarketplace must be used inside a MarketplaceProvider')
  }
  return context
}
