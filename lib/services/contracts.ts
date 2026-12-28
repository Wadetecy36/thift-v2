/**
 * Service contracts the frontend is built against.
 *
 * The demo implementation lives in lib/demo/backend.ts. When this UI is moved
 * into the existing THRIFTED React/Vite app, provide the same method surface
 * backed by Firebase Auth, Supabase (products, orders, offers, messaging,
 * notifications) and the Cloudflare R2 media worker.
 *
 * Nothing in the UI talks to a database directly.
 */
import type {
  Address,
  AddressInput,
  CheckoutInput,
  Conversation,
  Customer,
  MessageSender,
  NotificationAudience,
  Offer,
  OfferInput,
  Order,
  OrderStatus,
  Product,
  ProductInput,
  ProfileInput,
  Role,
  SessionUser,
  StoreSettings,
} from '../types'

export type RegisterInput = {
  name: string
  email: string
  phone: string
  password: string
}

export type ResetRequestResult = {
  ok: true
  email: string
}

export type MessageReader = 'customer' | 'store'
export type StaffRole = Extract<Role, 'owner' | 'admin'>

export type StartConversationInput = {
  subject: string
  orderId?: string
  body: string
}

export interface AuthService {
  signIn(email: string, password: string): Promise<SessionUser>
  register(input: RegisterInput): Promise<SessionUser>
  requestPasswordReset(email: string): Promise<ResetRequestResult>
  signOut(): Promise<void>
  updateProfile(input: ProfileInput): Promise<SessionUser>
}

export interface CatalogService {
  createProduct(input: ProductInput): Promise<Product>
  updateProduct(id: string, input: ProductInput): Promise<Product>
  setProductPublished(id: string, published: boolean): Promise<void>
  archiveProduct(id: string, archived?: boolean): Promise<void>
  deleteProduct(id: string): Promise<void>
}

export interface CartService {
  addToCart(productId: string, quantity?: number): Promise<void>
  setCartQuantity(productId: string, quantity: number): Promise<void>
  removeFromCart(productId: string): Promise<void>
  clearCart(): Promise<void>
  toggleSaved(productId: string): Promise<boolean>
}

export interface OrderService {
  placeOrder(input: CheckoutInput): Promise<Order>
  updateOrderStatus(orderId: string, status: OrderStatus, actor: StaffRole): Promise<Order>
}

export interface OfferService {
  makeOffer(input: OfferInput): Promise<Offer>
  respondToOffer(
    offerId: string,
    decision: Extract<Offer['status'], 'accepted' | 'rejected'>,
    actor: StaffRole,
  ): Promise<Offer>
}

export interface MessagingService {
  startConversation(input: StartConversationInput): Promise<Conversation>
  sendMessage(conversationId: string, body: string, sender: MessageSender): Promise<Conversation>
  markConversationRead(conversationId: string, reader: MessageReader): Promise<void>
}

export interface NotificationService {
  markNotificationRead(id: string): Promise<void>
  markAllNotificationsRead(audience: NotificationAudience, customerId?: string): Promise<void>
  broadcastAnnouncement(title: string, body: string): Promise<void>
}

export interface AddressService {
  addAddress(input: AddressInput): Promise<Address>
  updateAddress(id: string, input: AddressInput): Promise<Address>
  removeAddress(id: string): Promise<void>
  setDefaultAddress(id: string): Promise<void>
}

export interface StoreSettingsService {
  updateSettings(patch: Partial<StoreSettings>): Promise<StoreSettings>
}

export interface CustomerService {
  setCustomerStatus(
    customerId: string,
    status: Customer['status'],
    actor: StaffRole,
  ): Promise<Customer>
}

/** MediaService: production uploads go to Cloudflare R2 through the media worker. */
export interface MediaService {
  upload(file: File): Promise<{ url: string; demo: true }>
}

export interface DemoLifecycle {
  hydrate(): void
  resetDemo(): void
}

export type ThriftedServices = AuthService &
  CatalogService &
  CartService &
  OrderService &
  OfferService &
  MessagingService &
  NotificationService &
  AddressService &
  StoreSettingsService &
  CustomerService &
  DemoLifecycle
