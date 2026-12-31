/**
 * THRIFTED frontend domain model.
 *
 * These types describe the shape the v0 UI consumes. They are deliberately
 * portable (no framework or backend imports beyond shared type aliases) so this
 * folder can be lifted into the existing React/Vite application and wired to
 * Firebase Auth + Supabase. See docs/FRONTEND_INTEGRATION.md for the mapping to
 * existing backend tables.
 *
 * Taxonomy is owned by the backend:
 * - Category, GhanaLocation and Gender are the canonical Supabase values.
 * - Condition is the four-tier garment grade displayed across the storefront;
 *   the database stores the three-value `condition` column plus the grade in
 *   `garment_art.conditionGrade` (see src/v0/lib/mapping.ts).
 * - OrderStatus mirrors the six labels the UI shows and maps onto the database
 *   order status enum without changing the schema.
 */
import type { Category, ClothConditionGrade, GhanaLocation, Gender } from '@/types/marketplace'

export type { Category, GhanaLocation, Gender }

/** Four-tier display grade: Minted · Slight use · Worn · Thrift. */
export type Condition = ClothConditionGrade

export type CollectionId = 'denim'
export type SortKey = 'newest' | 'price-asc' | 'price-desc'
export type Role = 'customer' | 'owner' | 'admin'

/** Existing listing image record owned by the backend storage layer. */
export type ProductImageRecord = {
  id: string
  storagePath: string
  url: string | null
}

export type Product = {
  id: string
  name: string
  brand: string
  price: number
  originalPrice?: number
  size: string
  condition: Condition
  category: Category
  image: string
  images: string[]
  /** Backend image rows, present on owner/admin inventory items only. */
  imageRecords?: ProductImageRecord[]
  location: string
  listed: string
  hoursAgo: number
  sellerId: string
  description: string
  tags: string[]
  stock: number
  published: boolean
  archived: boolean
  collection?: CollectionId
  /** Inventory type: 'single' (one-of-one thrift piece, fixed qty 1) or 'multi_stock'. */
  listingType?: 'single' | 'multi_stock'
  /** Available sizes & quantities for multi-stock listings (never contains supplier/cost info). */
  sizeStock?: { sizeLabel: string; stockQuantity: number }[]
}

export type ProductInput = {
  name: string
  brand: string
  price: number
  originalPrice?: number
  size: string
  condition: Condition
  category: Category
  image: string
  images?: string[]
  location: string
  description: string
  tags: string[]
  stock: number
  published: boolean
  collection?: CollectionId
  /** New photos uploaded through the R2 media worker, in display order. */
  newFiles?: File[]
  /** Existing image rows to remove when saving an edit. */
  removedImageIds?: string[]
}

export type CartItem = {
  productId: string
  quantity: number
  /** Selected size for multi-stock items. */
  selectedSize?: string
  /** Agreed offer price in GHS when an accepted offer is in the cart. */
  agreedPrice?: number
  /** Accepted offer id used to price the order server-side. */
  offerId?: string
}

export type Customer = {
  id: string
  name: string
  email: string
  phone: string
  city: string
  region: string
  joinedAt: string
  /** Account standing. The backend has no suspension capability, so every real
   *  customer is reported as active and the UI never offers a suspend action. */
  status: 'active' | 'suspended'
}

export type Address = {
  id: string
  label: string
  recipient: string
  phone: string
  line1: string
  landmark?: string
  city: string
  region: string
  isDefault: boolean
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'

export type PaymentMethod = 'cod'
/** COD only: an order is unpaid until cash is collected on delivery. */
export type PaymentStatus = 'unpaid' | 'paid_on_delivery'
/** Delivery is the only fulfilment the backend supports; pickup is not offered. */
export type FulfilmentMethod = 'delivery' | 'pickup'

export type OrderItem = {
  productId: string
  name: string
  brand: string
  image: string
  size: string
  /** Present when the piece is still known to the catalogue. */
  condition?: Condition
  /** Seller UID snapshot from the order item, used for listing-anchored messaging. */
  sellerId?: string
  unitPrice: number
  quantity: number
}

export type OrderAddress = {
  line1: string
  landmark?: string
  city: string
  region: string
}

export type OrderEvent = {
  status: OrderStatus
  at: string
  note?: string
}

export type Order = {
  /** Database UUID used for routing and fetches. */
  id: string
  /** Human readable reference shown to customers (for example THR-1A2B3C). */
  reference: string
  createdAt: string
  customerId: string
  customerName: string
  phone: string
  fulfilment: FulfilmentMethod
  address?: OrderAddress
  pickupPoint?: string
  items: OrderItem[]
  subtotal: number
  deliveryFee: number
  total: number
  status: OrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  note?: string
  timeline: OrderEvent[]
}

export type OfferStatus = 'pending' | 'countered' | 'accepted' | 'rejected' | 'withdrawn' | 'expired'

export type Offer = {
  id: string
  productId: string
  customerId: string
  customerName: string
  amount: number
  askingPrice: number
  message?: string
  createdAt: string
  expiresAt: string
  status: OfferStatus
  respondedAt?: string
}

export type MessageSender = 'customer' | 'store'

export type Message = {
  id: string
  sender: MessageSender
  body: string
  at: string
  read: boolean
  attachmentKey?: string | null
  attachmentMime?: string | null
  localPreviewUrl?: string | null
  isSending?: boolean
}

export type Conversation = {
  id: string
  customerId: string
  customerName: string
  subject: string
  listingId?: string
  orderId?: string
  updatedAt: string
  /** Server-tracked unread count for the active viewer role. */
  unreadCount?: number
  messages: Message[]
}

export type NotificationKind = 'order' | 'offer' | 'message' | 'promo' | 'alert'
export type NotificationAudience = 'customer' | 'admin'

export type Notification = {
  id: string
  audience: NotificationAudience
  customerId?: string
  kind: NotificationKind
  title: string
  body: string
  href?: string
  createdAt: string
  read: boolean
}

export type Seller = {
  id: string
  name: string
  email: string
  phone: string
  status: 'active' | 'pending' | 'suspended'
  authorization: 'store_owner' | 'none'
  joinedAt: string
  note: string
}

export type StoreSettings = {
  name: string
  tagline: string
  email: string
  phone: string
  hours: string
  announcement: string
  deliveryFee: number
  freeDeliveryOver: number
  pickupPoints: string[]
  deliveryInfo: string
  returnsPolicy: string
  supportHours: string
}

export type SessionUser = {
  id: string
  name: string
  email: string
  role: Role
  /** Independent database-verified capabilities (both may be true for the same UID). */
  isAdmin?: boolean
  isStoreOwner?: boolean
}

export type CheckoutInput = {
  customerName: string
  phone: string
  fulfilment: FulfilmentMethod
  address?: OrderAddress
  pickupPoint?: string
  note?: string
}

export type OfferInput = {
  productId: string
  amount: number
  message?: string
}

export type AddressInput = Omit<Address, 'id' | 'isDefault'> & { isDefault?: boolean }

export type ProfileInput = {
  name: string
  phone: string
  city?: string
  region?: string
}

export type ThriftedState = {
  products: Product[]
  customers: Customer[]
  addresses: Address[]
  orders: Order[]
  offers: Offer[]
  conversations: Conversation[]
  notifications: Notification[]
  sellers: Seller[]
  settings: StoreSettings
  cart: CartItem[]
  savedIds: string[]
  session: SessionUser | null
}
