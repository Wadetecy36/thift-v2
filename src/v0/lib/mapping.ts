/**
 * Mapping layer between the backend domain (Firebase UIDs, Supabase tables,
 * integer pesewas, database enums) and the v0 storefront domain model.
 *
 * Everything here is pure so the conversion rules can be unit-tested without a
 * browser or network. No business mutation happens in this file.
 */
import type { Tables } from '@/types/database.types'
import type {
  Condition as DbCondition,
  ClothConditionGrade,
  Offer as LegacyOffer,
  Product as LegacyProduct,
} from '@/types/marketplace'
import type { AdminInventoryItem } from '@/lib/supabase/inventory'
import type { CustomerOrder, OrderStatus as DbOrderStatus } from '@/lib/supabase/orders'
import type { SellerListingRecord } from '@/lib/supabase/sellerListings'
import type { AppNotification } from '@/types/marketplace'
import type {
  ClientMarketplaceMessage,
  MarketplaceConversation,
} from '@/lib/supabase/messaging'

import type {
  Address,
  AddressInput,
  Category,
  Condition,
  Conversation,
  Customer,
  Message,
  Notification,
  Offer,
  OfferStatus,
  Order,
  OrderEvent,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
  Seller,
  SessionUser,
  StoreSettings,
  ThriftedState,
} from './types'

/* -------------------------------------------------------------------------- */
/* Money                                                                       */
/* -------------------------------------------------------------------------- */

export const PESEWAS_PER_CEDI = 100

/** Backend delivery rule: GH₵ 25 flat, free over GH₵ 350 (server-authoritative). */
export const DELIVERY_FEE_PESEWAS = 2500
export const FREE_DELIVERY_OVER_PESEWAS = 35000

export function pesewasToGhs(pesewas: number): number {
  return Math.round(pesewas) / PESEWAS_PER_CEDI
}

export function ghsToPesewas(amount: number): number {
  return Math.round(amount * PESEWAS_PER_CEDI)
}

/* -------------------------------------------------------------------------- */
/* Condition grades (four-tier display ↔ three-value database column)          */
/* -------------------------------------------------------------------------- */

const DB_TO_GRADE: Record<DbCondition, ClothConditionGrade> = {
  New: 'Minted',
  'Slightly used': 'Slight use',
  Used: 'Worn',
}

const GRADE_TO_DB: Record<ClothConditionGrade, DbCondition> = {
  Minted: 'New',
  'Slight use': 'Slightly used',
  Worn: 'Used',
  Thrift: 'Used',
}

const GRADES: readonly ClothConditionGrade[] = ['Minted', 'Slight use', 'Worn', 'Thrift']

export function isConditionGrade(value: unknown): value is Condition {
  return typeof value === 'string' && (GRADES as readonly string[]).includes(value)
}

/**
 * Resolve the display grade for a listing. The grade persists in
 * `garment_art.conditionGrade`; older rows fall back to the database column.
 */
export function conditionFromDb(condition: string, grade?: string | null): Condition {
  if (isConditionGrade(grade)) return grade
  if (condition === 'New' || condition === 'Slightly used' || condition === 'Used') {
    return DB_TO_GRADE[condition]
  }
  return 'Worn'
}

export function conditionToDb(grade: Condition): DbCondition {
  return GRADE_TO_DB[grade]
}

/* -------------------------------------------------------------------------- */
/* Categories                                                                  */
/* -------------------------------------------------------------------------- */

export const CATEGORY_VALUES: readonly Category[] = [
  "Women's Clothing",
  "Men's Clothing",
  'Shoes',
  'Bags',
  'Accessories',
  'Streetwear',
  'Vintage',
  'Sportswear',
]

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORY_VALUES as readonly string[]).includes(value)
}

export function normalizeCategory(value: string | null | undefined): Category {
  return isCategory(value) ? value : 'Vintage'
}

export function genderForCategory(category: Category): 'Women' | 'Men' | 'Unisex' {
  if (category === "Women's Clothing") return 'Women'
  if (category === "Men's Clothing") return 'Men'
  return 'Unisex'
}

/* -------------------------------------------------------------------------- */
/* Order status (six UI labels ↔ six database statuses)                        */
/* -------------------------------------------------------------------------- */

const DB_TO_V0_ORDER: Record<DbOrderStatus, OrderStatus> = {
  pending: 'pending',
  confirmed: 'confirmed',
  processing: 'packed',
  dispatched: 'shipped',
  delivered: 'delivered',
  cancelled: 'cancelled',
}

const V0_TO_DB_ORDER: Record<OrderStatus, DbOrderStatus> = {
  pending: 'pending',
  confirmed: 'confirmed',
  packed: 'processing',
  shipped: 'dispatched',
  delivered: 'delivered',
  cancelled: 'cancelled',
}

export function orderStatusFromDb(status: string): OrderStatus {
  if (status in DB_TO_V0_ORDER) return DB_TO_V0_ORDER[status as DbOrderStatus]
  return 'pending'
}

export function orderStatusToDb(status: OrderStatus): DbOrderStatus {
  return V0_TO_DB_ORDER[status]
}

export function paymentStatusFromDb(status: string): PaymentStatus {
  return status === 'paid' || status === 'paid_on_delivery' ? 'paid_on_delivery' : 'unpaid'
}

/* -------------------------------------------------------------------------- */
/* Offers                                                                      */
/* -------------------------------------------------------------------------- */

export function offerStatusFromDb(status: string): OfferStatus {
  const normalized = status.trim().toLowerCase()
  if (
    normalized === 'pending' ||
    normalized === 'countered' ||
    normalized === 'accepted' ||
    normalized === 'rejected' ||
    normalized === 'withdrawn' ||
    normalized === 'expired'
  ) {
    return normalized
  }
  return 'pending'
}

/* -------------------------------------------------------------------------- */
/* Placeholder media                                                           */
/* -------------------------------------------------------------------------- */

export const PLACEHOLDER_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><rect width="400" height="500" fill="#f3eee2"/><text x="200" y="255" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" font-weight="800" fill="#5e5a54">THRIFTED</text></svg>',
)}`

/* -------------------------------------------------------------------------- */
/* Store settings (platform constants + backend fee rules)                     */
/* -------------------------------------------------------------------------- */

export const STORE_SETTINGS: StoreSettings = {
  name: 'THRIFTED',
  tagline: 'Ghana’s curated pre-loved stall',
  email: 'hello@thrifted.gh',
  phone: '+233 24 000 0000',
  hours: 'Mon–Sat, 7am – 6pm',
  announcement: '',
  deliveryFee: pesewasToGhs(DELIVERY_FEE_PESEWAS),
  freeDeliveryOver: pesewasToGhs(FREE_DELIVERY_OVER_PESEWAS),
  pickupPoints: [],
  deliveryInfo: `Rider delivery across Ghana for GH₵ ${pesewasToGhs(
    DELIVERY_FEE_PESEWAS,
  )} — free over GH₵ ${pesewasToGhs(FREE_DELIVERY_OVER_PESEWAS)}. Pay cash on delivery.`,
  returnsPolicy:
    'Message the store within 24 hours of delivery if a piece arrives different from its description.',
  supportHours: 'Mon–Sat, 7am – 6pm',
}

/* -------------------------------------------------------------------------- */
/* Products                                                                    */
/* -------------------------------------------------------------------------- */

function hoursSince(iso: string): number {
  const time = new Date(iso).getTime()
  if (!Number.isFinite(time)) return 0
  return Math.max(0, Math.round((Date.now() - time) / 3_600_000))
}

function productTags(input: {
  brand: string
  category: string
  gender?: string
  condition: string
  size: string
}): string[] {
  return [input.brand, input.category, input.gender, input.condition, input.size].filter(
    (tag): tag is string => Boolean(tag && tag.trim()),
  )
}

/** Maps the public storefront / seller listing legacy `Product` shape to v0. */
export function productFromLegacy(product: LegacyProduct): Product {
  const image = product.imageUrl || product.images?.[0] || PLACEHOLDER_IMAGE
  const images = (product.images && product.images.length > 0 ? product.images : [image]).filter(
    Boolean,
  )
  return {
    id: product.id,
    name: product.title,
    brand: product.brand || 'Unbranded',
    price: product.price,
    originalPrice: product.previousPrice,
    size: product.size,
    condition: conditionFromDb(product.condition, product.garmentArt?.conditionGrade),
    category: normalizeCategory(product.category),
    image,
    images,
    location: product.location,
    listed: product.createdAt,
    hoursAgo: hoursSince(product.createdAt),
    sellerId: product.sellerId,
    description: product.description,
    tags: productTags({
      brand: product.brand,
      category: product.category,
      gender: product.gender,
      condition: product.condition,
      size: product.size,
    }),
    stock: product.stock,
    published: product.active !== false,
    archived: false,
  }
}

export function productFromSellerListing(record: SellerListingRecord): Product {
  const base = productFromLegacy(record.product)
  const sortedImages = [...record.images].sort((a, b) => a.position - b.position)
  const imageUrls = sortedImages
    .map((image) => image.signedUrl)
    .filter((url): url is string => Boolean(url))
  const image = imageUrls[0] || base.image
  return {
    ...base,
    image,
    images: imageUrls.length > 0 ? imageUrls : base.images,
    imageRecords: sortedImages.map((image) => ({
      id: image.id,
      storagePath: image.storagePath,
      url: image.signedUrl,
    })),
    published: record.status === 'published',
    archived: record.status === 'paused' || record.status === 'removed',
  }
}

export function productFromAdminItem(item: AdminInventoryItem): Product {
  const sortedImages = [...item.images].sort((a, b) => a.position - b.position)
  const imageUrls = sortedImages
    .map((image) => image.signedUrl)
    .filter((url): url is string => Boolean(url))
  const image = imageUrls[0] || PLACEHOLDER_IMAGE
  return {
    id: item.id,
    name: item.title,
    brand: item.brand || 'Unbranded',
    price: pesewasToGhs(item.pricePesewas),
    originalPrice:
      item.previousPricePesewas !== null ? pesewasToGhs(item.previousPricePesewas) : undefined,
    size: item.size,
    condition: conditionFromDb(item.condition, item.garmentArt?.conditionGrade),
    category: normalizeCategory(item.categoryName),
    image,
    images: imageUrls.length > 0 ? imageUrls : [image],
    imageRecords: sortedImages.map((image) => ({
      id: image.id,
      storagePath: image.storagePath,
      url: image.signedUrl,
    })),
    location: item.location,
    listed: item.createdAt,
    hoursAgo: hoursSince(item.createdAt),
    sellerId: item.sellerId,
    description: item.description,
    tags: productTags({
      brand: item.brand,
      category: item.categoryName,
      gender: item.gender,
      condition: item.condition,
      size: item.size,
    }),
    stock: item.stock,
    published: item.status === 'published',
    archived: item.status === 'paused' || item.status === 'removed',
  }
}

/* -------------------------------------------------------------------------- */
/* Orders                                                                      */
/* -------------------------------------------------------------------------- */

function buildTimeline(order: {
  status: string
  created_at: string
  updated_at: string
  paid_at: string | null
}): OrderEvent[] {
  const status = orderStatusFromDb(order.status)
  const events: OrderEvent[] = [{ status: 'pending', at: order.created_at }]
  if (status !== 'pending') {
    const at =
      status === 'delivered' && order.paid_at ? order.paid_at : order.updated_at || order.created_at
    events.push({ status, at })
  }
  return events
}

export function orderFromDb(
  order: CustomerOrder,
  productLookup?: ReadonlyMap<string, Product>,
): Order {
  const status = orderStatusFromDb(order.status)
  const items: OrderItem[] = order.order_items.map((item) => {
    const product = item.listing_id ? productLookup?.get(item.listing_id) : undefined
    return {
      productId: item.listing_id ?? item.id,
      name: item.product_name,
      brand: product?.brand ?? '',
      image: product?.image || item.product_image_reference || PLACEHOLDER_IMAGE,
      size: product?.size ?? '',
      condition: product?.condition,
      sellerId: item.seller_uid ?? undefined,
      unitPrice: pesewasToGhs(item.unit_price_pesewas),
      quantity: item.quantity,
    }
  })
  const location = order.delivery_location
  return {
    id: order.id,
    reference: order.order_reference,
    createdAt: order.created_at,
    customerId: order.customer_uid,
    customerName: order.customer_name,
    phone: order.customer_phone,
    fulfilment: 'delivery',
    address: {
      line1: order.delivery_address,
      landmark: order.delivery_instructions || undefined,
      city: location,
      region: '',
    },
    items,
    subtotal: pesewasToGhs(order.subtotal_pesewas),
    deliveryFee: pesewasToGhs(order.delivery_fee_pesewas),
    total: pesewasToGhs(order.total_pesewas),
    status,
    paymentMethod: 'cod',
    paymentStatus: paymentStatusFromDb(order.payment_status),
    note: order.delivery_instructions || undefined,
    timeline: buildTimeline(order),
  }
}

/* -------------------------------------------------------------------------- */
/* Offers                                                                      */
/* -------------------------------------------------------------------------- */

export function offerFromLegacy(offer: LegacyOffer): Offer {
  const lastMessage = [...offer.history].reverse().find((event) => event.message)
  const respondedEvent = [...offer.history]
    .reverse()
    .find((event) => event.action !== 'offered' && event.action !== 'countered')
  return {
    id: offer.id,
    productId: offer.productId,
    customerId: offer.buyerId,
    customerName: offer.buyerName,
    amount: offer.agreedPrice ?? offer.currentProposedPrice,
    askingPrice: offer.askingPrice,
    message: lastMessage?.message,
    createdAt: offer.createdAt,
    expiresAt: offer.updatedAt,
    status: offerStatusFromDb(offer.status),
    respondedAt: respondedEvent?.timestamp,
  }
}

/* -------------------------------------------------------------------------- */
/* Notifications                                                               */
/* -------------------------------------------------------------------------- */

export function notificationKind(
  type: AppNotification['type'],
): Notification['kind'] {
  if (type.startsWith('offer_')) return 'offer'
  if (type.startsWith('order_')) return 'order'
  return 'alert'
}

/** v0 hash-route destination for an in-app notification. */
export function notificationHref(notification: AppNotification): string {
  const role = notification.recipientRole
  if (role === 'admin') {
    if (notification.entityType === 'order') {
      return notification.entityId
        ? `/admin/orders/${encodeURIComponent(notification.entityId)}`
        : '/admin/orders'
    }
    if (notification.entityType === 'offer') return '/admin/offers'
    if (notification.entityType === 'listing') return '/admin/products'
    return '/admin/notifications'
  }
  if (role === 'seller') {
    if (notification.entityType === 'order') {
      return notification.entityId
        ? `/owner/orders/${encodeURIComponent(notification.entityId)}`
        : '/owner/orders'
    }
    if (notification.entityType === 'offer') return '/owner/offers'
    if (notification.entityType === 'listing') return '/owner/inventory'
    return '/owner'
  }
  if (notification.entityType === 'order') {
    return notification.entityId
      ? `/account/orders/${encodeURIComponent(notification.entityId)}`
      : '/account/orders'
  }
  if (notification.entityType === 'offer') return '/account/offers'
  if (notification.entityType === 'listing') {
    return `/product/${encodeURIComponent(notification.entityId)}`
  }
  return '/account/notifications'
}

export function notificationFromApp(notification: AppNotification): Notification {
  return {
    id: notification.id,
    audience: notification.recipientRole === 'admin' ? 'admin' : 'customer',
    customerId: notification.recipientRole === 'admin' ? undefined : notification.recipientUid,
    kind: notificationKind(notification.type),
    title: notification.title,
    body: notification.message,
    href: notificationHref(notification),
    createdAt: notification.createdAt,
    read: notification.isRead,
  }
}

/* -------------------------------------------------------------------------- */
/* Messaging                                                                   */
/* -------------------------------------------------------------------------- */

export function conversationFromMarketplace(
  conversation: MarketplaceConversation,
  messages: readonly ClientMarketplaceMessage[],
  viewer: { uid: string; role: 'customer' | 'owner' | 'admin'; name?: string },
  context: {
    customerName?: string
    listingTitle?: string
  } = {},
): Conversation {
  const mapped: Message[] = messages.map((message) => ({
    id: message.id,
    sender: message.senderUid !== conversation.buyerUid ? 'store' : 'customer',
    body: message.body,
    at: message.createdAt,
    read: Boolean(message.readAt) || message.deliveryState === 'read',
    ...(message.attachmentKey ? { attachmentKey: message.attachmentKey } : {}),
    ...(message.attachmentMime ? { attachmentMime: message.attachmentMime } : {}),
    ...(message.localPreviewUrl ? { localPreviewUrl: message.localPreviewUrl } : {}),
    ...(message.optimistic ? { isSending: true } : {}),
  }))
  const unreadCount =
    viewer.role === 'customer'
      ? conversation.buyerUnreadCount
      : conversation.sellerUnreadCount
  const subject =
    context.listingTitle ||
    conversation.listingTitleSnapshot ||
    'Listing enquiry'
  const customerName =
    context.customerName ||
    (viewer.role === 'customer' && viewer.uid === conversation.buyerUid ? viewer.name : undefined) ||
    'THRIFTED customer'
  return {
    id: conversation.id,
    customerId: conversation.buyerUid,
    customerName,
    subject,
    listingId: conversation.listingId,
    orderId: undefined,
    updatedAt: conversation.lastMessageAt || conversation.updatedAt,
    unreadCount,
    messages: mapped,
  }
}

/* -------------------------------------------------------------------------- */
/* Addresses                                                                   */
/* -------------------------------------------------------------------------- */

type AddressRow = Tables<'addresses'>

export function addressFromDb(row: AddressRow): Address {
  return {
    id: row.id,
    label: row.label || 'Home',
    recipient: row.recipient_name,
    phone: row.phone,
    line1: row.address,
    landmark: row.instructions ?? undefined,
    city: row.location,
    region: '',
    isDefault: Boolean(row.is_default),
  }
}

export function addressToDbInput(
  input: AddressInput,
  userId: string,
): {
  user_id: string
  label: string
  recipient_name: string
  phone: string
  location: string
  address: string
  instructions: string | null
  is_default: boolean
} {
  return {
    user_id: userId,
    label: input.label.trim() || 'Home',
    recipient_name: input.recipient.trim(),
    phone: input.phone.trim(),
    location: input.city.trim(),
    address: input.line1.trim(),
    instructions: input.landmark?.trim() || null,
    is_default: Boolean(input.isDefault),
  }
}

/* -------------------------------------------------------------------------- */
/* Customers & sellers                                                         */
/* -------------------------------------------------------------------------- */

/** Admin customer directory derived from real orders plus the signed-in profile. */
export function customersFromOrders(
  orders: readonly Order[],
  profile?: { id: string; name: string; email: string; phone: string; city?: string } | null,
): Customer[] {
  const byId = new Map<string, Customer>()
  for (const order of orders) {
    const existing = byId.get(order.customerId)
    const joinedAt = existing && existing.joinedAt < order.createdAt ? existing.joinedAt : order.createdAt
    byId.set(order.customerId, {
      id: order.customerId,
      name: existing?.name || order.customerName || 'THRIFTED customer',
      email: existing?.email || '',
      phone: existing?.phone || order.phone,
      city: existing?.city || order.address?.city || '',
      region: existing?.region || '',
      joinedAt,
      status: 'active',
    })
  }
  if (profile && !byId.has(profile.id)) {
    byId.set(profile.id, {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
      city: profile.city ?? '',
      region: '',

      joinedAt: new Date().toISOString(),
      status: 'active',
    })
  }
  return Array.from(byId.values()).sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
}

type SellerProfileRow = Tables<'seller_profiles'>

export function sellerFromProfile(
  row: Pick<SellerProfileRow, 'user_id' | 'shop_name' | 'location' | 'bio' | 'created_at'>,
  isAuthorizedStore: boolean,
): Seller {
  return {
    id: row.user_id,
    name: row.shop_name,
    email: '',
    phone: '',
    status: 'active',
    authorization: isAuthorizedStore ? 'store_owner' : 'none',
    joinedAt: row.created_at,
    note: row.bio ?? '',
  }
}

/* -------------------------------------------------------------------------- */
/* Session / state                                                             */
/* -------------------------------------------------------------------------- */

export function sessionFromFirebase(
  user: { uid: string; email: string | null; displayName: string | null },
  profile: { full_name?: string | null } | null,
  role: SessionUser['role'],
  capabilities?: { isAdmin?: boolean; isStoreOwner?: boolean },
): SessionUser {
  const fallbackName = user.email?.split('@', 1)[0] ?? 'THRIFTED user'
  const base: SessionUser = {
    id: user.uid,
    name: profile?.full_name?.trim() || user.displayName?.trim() || fallbackName,
    email: user.email ?? '',
    role,
  }
  if (typeof capabilities?.isAdmin === 'boolean') {
    base.isAdmin = capabilities.isAdmin
  }
  if (typeof capabilities?.isStoreOwner === 'boolean') {
    base.isStoreOwner = capabilities.isStoreOwner
  }
  return base
}

export function emptyState(session: SessionUser | null): ThriftedState {
  return {
    products: [],
    customers: [],
    addresses: [],
    orders: [],
    offers: [],
    conversations: [],
    notifications: [],
    sellers: [],
    settings: STORE_SETTINGS,
    cart: [],
    savedIds: [],
    session,
  }
}
