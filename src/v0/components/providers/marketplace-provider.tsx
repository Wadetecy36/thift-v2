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
import type { MarketplaceContextValue, ThriftedBackend } from '@/v0/lib/services/contracts'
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
  const [dataLoading, setDataLoading] = useState(false)

  const [rawOrders, setRawOrders] = useState<CustomerOrder[]>([])
  const [sellerListings, setSellerListings] = useState<SellerListingRecord[]>([])
  const [adminItems, setAdminItems] = useState<AdminInventoryItem[]>([])
  const [adminOffers, setAdminOffers] = useState<LegacyOffer[]>([])
  const [adminConversations, setAdminConversations] = useState<MarketplaceConversation[]>([])
  const [addresses, setAddresses] = useState<Address[]>([])
  const [savedIds, setSavedIds] = useState<string[]>([])
  const [sellerDirectory, setSellerDirectory] = useState<
    ReturnType<typeof sellerFromProfile>[]
  >([])

  /* ---------------------------------------------------------------------- */
  /* Role resolution — database RPCs, fail closed                            */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    let cancelled = false
    if (authLoading) {
      setRoleResolved(false)
      return
    }
    if (!firebaseUser) {
      setRole(null)
      setRoleResolved(true)
      return
    }

    setRoleResolved(false)
    void (async () => {
      let next: Role = 'customer'
      try {
        const adminResult = await checkCurrentAdminAuthorization()
        if (adminResult.status === 'authorized') {
          next = 'admin'
        }
      } catch {
        // Fail closed: admin RPC errors never grant admin access.
      }
      if (next === 'customer') {
        try {
          const sellerResult = await checkCurrentSellerAuthorization()
          if (sellerResult.status === 'authorized') {
            next = 'owner'
          }
        } catch {
          // Fail closed: seller RPC errors never grant owner access.
        }
      }
      if (cancelled) return
      setRole(next)
      setRoleResolved(true)
    })()

    return () => {
      cancelled = true
    }
  }, [authLoading, firebaseUser])

  /* ---------------------------------------------------------------------- */
  /* Role-scoped data loads                                                  */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    if (authLoading) return
    if (!firebaseUser) {
      setRawOrders([])
      setSellerListings([])
      setAdminItems([])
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

    if (role === 'customer') {
      setSellerListings([])
      setAdminItems([])
      setAdminOffers([])
      setAdminConversations([])
      setSellerDirectory([])
      tasks.push(
        fetchCustomerOrders()
          .then((rows) => {
            if (!cancelled) setRawOrders(rows)
          }),
        fetchAddresses()
          .then((rows) => {
            if (!cancelled) setAddresses(rows)
          }),
        fetchFavoriteIds()
          .then((ids) => {
            if (!cancelled) setSavedIds(ids)
          }),
      )
    } else if (role === 'owner') {
      setAddresses([])
      setSavedIds([])
      setAdminItems([])
      setAdminOffers([])
      setAdminConversations([])
      setSellerDirectory([])
      tasks.push(
        fetchSellerOwnListings()
          .then((rows) => {
            if (!cancelled) setSellerListings(rows)
          }),
        fetchSellerOrders()
          .then((rows) => {
            if (!cancelled) setRawOrders(rows)
          }),
      )
    } else {
      setAddresses([])
      setSavedIds([])
      setSellerListings([])
      tasks.push(
        fetchAdminInventory()
          .then((rows) => {
            if (!cancelled) setAdminItems(rows)
          }),
        fetchAdminOrders()
          .then((rows) => {
            if (!cancelled) setRawOrders(rows)
          }),
        fetchSellerDirectory()
          .then((rows) => {
            if (!cancelled) setSellerDirectory(rows)
          }),
        fetchAdminOffers()
          .then((rows) => {
            if (!cancelled) setAdminOffers(rows)
          }),
        fetchAdminConversations()
          .then((rows) => {
            if (!cancelled) setAdminConversations(rows)
          }),
      )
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
  }, [authLoading, firebaseUser, role, roleResolved])

  /* ---------------------------------------------------------------------- */
  /* Projected state                                                         */
  /* ---------------------------------------------------------------------- */

  const session = useMemo<SessionUser | null>(() => {
    if (!firebaseUser || !role) return null
    return sessionFromFirebase(firebaseUser, authProfile, role)
  }, [firebaseUser, role, authProfile])

  const products = useMemo<Product[]>(() => {
    if (role === 'owner') {
      return sellerListings.map((record) => productFromSellerListing(record))
    }
    if (role === 'admin') {
      return adminItems.map((item) => productFromAdminItem(item))
    }
    return legacy.products.map((product) => productFromLegacy(product))
  }, [role, sellerListings, adminItems, legacy.products])

  const productLookup = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  )

  const orders = useMemo<Order[]>(
    () =>
      rawOrders.map((order) =>
        orderFromDb(
          {
            ...order,
            order_items: order.order_items ?? [],
          },
          productLookup,
        ),
      ),
    [rawOrders, productLookup],
  )

  const offers = useMemo<Offer[]>(
    () =>
      (role === 'admin' ? adminOffers : legacy.offers).map((offer) => offerFromLegacy(offer)),
    [role, adminOffers, legacy.offers],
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
    if (role === 'admin') {
      return customersFromOrders(orders, selfProfile)
    }
    return customersFromOrders([], selfProfile)
  }, [firebaseUser, role, session, authProfile, orders])

  const conversations = useMemo<Conversation[]>(() => {
    if (!firebaseUser || !role) return []
    const viewerRole: 'customer' | 'owner' | 'admin' =
      role === 'admin' ? 'admin' : role === 'owner' ? 'owner' : 'customer'
    const buyerNameById = new Map(
      orders.map((order) => [order.customerId, order.customerName]),
    )
    const sourceConversations =
      role === 'admin' ? adminConversations : messaging.conversations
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
  }, [
    firebaseUser,
    role,
    session,
    orders,
    adminConversations,
    messaging.conversations,
    messaging.messagesByConversationId,
    productLookup,
  ])

  const cart = useMemo(
    () =>
      legacy.cart.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        agreedPrice: item.agreedPrice,
        offerId: item.offerId,
      })),
    [legacy.cart],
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
    (role === 'owner' || role === 'admin' ? true : !legacy.catalogLoading)

  /* ---------------------------------------------------------------------- */
  /* Backend helpers                                                         */
  /* ---------------------------------------------------------------------- */

  async function refreshOrdersForRole(activeRole: Role): Promise<CustomerOrder[]> {
    if (activeRole === 'admin') return fetchAdminOrders()
    if (activeRole === 'owner') return fetchSellerOrders()
    return fetchCustomerOrders()
  }

  async function refreshOwnerListings(): Promise<void> {
    setSellerListings(await fetchSellerOwnListings())
  }

  async function refreshAdminListings(): Promise<void> {
    setAdminItems(await fetchAdminInventory())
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

  function buildConversation(conversationId: string): Conversation {
    if (!firebaseUser || !role) {
      throw new Error('Sign in to view this conversation.')
    }
    const raw = (role === 'admin' ? adminConversations : messaging.conversations).find(
      (entry) => entry.id === conversationId,
    )
    if (!raw) throw new Error('Conversation not found.')
    const viewerRole: 'customer' | 'owner' | 'admin' =
      role === 'admin' ? 'admin' : role === 'owner' ? 'owner' : 'customer'
    const product = productLookup.get(raw.listingId)
    const buyerOrder = orders.find((order) => order.customerId === raw.buyerUid)
    return conversationFromMarketplace(
      raw,
      messaging.messagesByConversationId[conversationId] ?? [],
      { uid: firebaseUser.uid, role: viewerRole, name: session?.name },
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
    // Authorisation always comes from database RPCs; failures fail closed to customer.
    let resolvedRole: Role = 'customer'
    try {
      const adminResult = await checkCurrentAdminAuthorization()
      if (adminResult.status === 'authorized') resolvedRole = 'admin'
    } catch {
      resolvedRole = 'customer'
    }
    if (resolvedRole === 'customer') {
      try {
        const sellerResult = await checkCurrentSellerAuthorization()
        if (sellerResult.status === 'authorized') resolvedRole = 'owner'
      } catch {
        resolvedRole = 'customer'
      }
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
      resolvedRole,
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

    async createProduct(input) {
      if (role === 'admin') {
        const categoryId = await resolveAdminCategoryId(input.category)
        const mutation = buildImageMutation(input, undefined)
        if (!mutation || mutation.newFiles.length === 0) {
          throw new Error('Add at least one photo before creating this listing.')
        }
        const created = await createAdminProduct(
          toAdminProductInput(input, categoryId),
          mutation,
        )
        await refreshAdminListings()
        return productFromAdminItem(created)
      }
      if (role === 'owner') {
        const mutation = buildImageMutation(input, undefined)
        if (!mutation || mutation.newFiles.length === 0) {
          throw new Error('Add at least one photo before creating this listing.')
        }
        const created = await publishSellerListing(toSellerListingInput(input), mutation)
        await refreshOwnerListings()
        return productFromSellerListing(created)
      }
      throw new Error('Only the store owner or admin can create listings.')
    },

    async updateProduct(id, input) {
      const existingProduct = productLookup.get(id)
      if (!existingProduct) throw new Error('Listing not found.')
      if (role === 'admin') {
        const existingItem = adminItems.find((item) => item.id === id)
        const categoryId = await resolveAdminCategoryId(input.category)
        const mutation = buildImageMutation(input, existingProduct.imageRecords)
        const updated = await updateAdminProduct(
          id,
          toAdminProductInput(input, categoryId, existingItem),
          mutation,
        )
        await refreshAdminListings()
        return productFromAdminItem(updated)
      }
      if (role === 'owner') {
        const mutation = buildImageMutation(input, existingProduct.imageRecords)
        const updated = await updateSellerListing(
          id,
          toSellerListingInput(input),
          mutation,
        )
        await refreshOwnerListings()
        return productFromSellerListing(updated)
      }
      throw new Error('Only the store owner or admin can edit listings.')
    },

    async setProductPublished(id, published) {
      const current = productLookup.get(id)
      if (!current) throw new Error('Listing not found.')
      if (role === 'owner') {
        if (current.published === published) return
        if (published && current.stock < 1) {
          throw new Error('Set stock to at least 1 before publishing this listing.')
        }
        await toggleSellerListingAvailability(id)
        await refreshOwnerListings()
        return
      }
      if (role === 'admin') {
        await updateAdminProductStatus(id, published ? 'published' : 'paused')
        await refreshAdminListings()
        return
      }
      throw new Error('Only the store owner or admin can change listing visibility.')
    },

    async archiveProduct(id, archived) {
      const current = productLookup.get(id)
      if (!current) throw new Error('Listing not found.')
      if (role === 'owner') {
        await updateSellerListing(
          id,
          toSellerInputFromProduct(current, archived ? 'paused' : 'draft'),
        )
        await refreshOwnerListings()
        return
      }
      if (role === 'admin') {
        await updateAdminProductStatus(id, archived ? 'paused' : 'draft')
        await refreshAdminListings()
        return
      }
      throw new Error('Only the store owner or admin can archive listings.')
    },

    async deleteProduct(id) {
      if (role === 'admin') {
        await deleteAdminProduct(id)
        await refreshAdminListings()
        return
      }
      if (role === 'owner') {
        await deleteSellerListing(id)
        await refreshOwnerListings()
        return
      }
      throw new Error('Only the store owner or admin can delete listings.')
    },

    async addToCart(productId, quantity) {
      const added = legacy.addToCart(productId, quantity ?? 1)
      if (!added) {
        throw new Error('This piece is not available to add to your cart right now.')
      }
    },

    async setCartQuantity(productId, quantity) {
      legacy.updateCartQty(productId, quantity)
    },

    async removeFromCart(productId) {
      legacy.removeFromCart(productId)
    },

    async clearCart() {
      legacy.clearCart()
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
        if (item.offerId) {
          return {
            listingId: item.productId,
            quantity: item.quantity,
            unitPriceGhs: product.price,
            offerId: item.offerId,
            agreedPrice: item.agreedPrice ?? product.price,
          }
        }
        return {
          listingId: item.productId,
          quantity: item.quantity,
          unitPriceGhs: product.price,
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
      try {
        setRawOrders(await fetchCustomerOrders())
      } catch {
        // Keep the placed order response even if the list refresh fails.
      }
      return orderFromDb(full, productLookup)
    },

    async updateOrderStatus(orderId, status, actor) {
      if (!firebaseUser) {
        throw new Error('Sign in to update this order.')
      }
      if (role !== actor) {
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
        setRawOrders(await refreshOrdersForRole(actor === 'owner' ? 'owner' : 'admin'))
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
      if (role !== actor) {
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
      return offerFromLegacy(result)
    },

    async counterOffer(offerId, amount, message) {
      if (!firebaseUser) {
        throw new Error('Sign in to send a counteroffer.')
      }
      if (role !== 'customer' && role !== 'owner') {
        throw new Error('Admins can review offers only and cannot send counteroffers.')
      }
      const result = await counterListingOffer(offerId, amount, message)
      await legacy.refreshOffers().catch(() => undefined)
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

    async sendMessage(conversationId, body, _sender, options) {
      if (!firebaseUser) {
        throw new Error('Sign in to send messages.')
      }
      if (role === 'admin') {
        throw new Error('Admins can review conversations but cannot send messages.')
      }
      const sent = await messaging.sendConversationMessage(conversationId, body, {
        attachmentFile: options?.attachmentFile ?? null,
      })
      if (!sent) throw new Error('Write a message or attach a photo before sending.')
      return buildConversation(conversationId)
    },

    async markConversationRead(conversationId) {
      if (!firebaseUser) return
      try {
        await messaging.loadConversationMessages(conversationId)
      } catch {
        // Loading errors surface separately in the workspace state.
      }
      // Admin moderation is read-only; never mutate unread counters or read markers.
      if (role === 'admin') return
      await messaging.markConversationAsRead(conversationId)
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
        backend,
        hydrated,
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
