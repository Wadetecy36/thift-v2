/**
 * THRIFTED frontend domain model.
 *
 * These types describe the shape the UI consumes. They are deliberately portable
 * (no framework or backend imports) so this folder can be lifted into the
 * existing React/Vite application and wired to Firebase Auth + Supabase.
 * See docs/FRONTEND_INTEGRATION.md for the mapping to existing backend tables.
 */

export type Category = 'women' | 'men' | 'kids' | 'shoes' | 'bags'
export type Condition = 'Like new' | 'Great' | 'Good'
export type CollectionId = 'denim'
export type SortKey = 'newest' | 'price-asc' | 'price-desc'
export type Role = 'customer' | 'owner' | 'admin'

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
}

export type CartItem = {
  productId: string
  quantity: number
}

export type Customer = {
  id: string
  name: string
  email: string
  phone: string
  city: string
  region: string
  joinedAt: string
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
export type FulfilmentMethod = 'delivery' | 'pickup'

export type OrderItem = {
  productId: string
  name: string
  brand: string
  image: string
  size: string
  condition: Condition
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
  id: string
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

export type OfferStatus = 'pending' | 'accepted' | 'rejected' | 'expired'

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
}

export type Conversation = {
  id: string
  customerId: string
  customerName: string
  subject: string
  orderId?: string
  updatedAt: string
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

export type DemoState = {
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
