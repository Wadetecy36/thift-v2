/**
 * Service contract the v0 UI talks to.
 *
 * The production implementation lives in
 * `src/v0/components/providers/marketplace-provider.tsx` and is backed by
 * Firebase Authentication, Supabase (listings, orders, offers, messaging,
 * notifications, addresses, favorites) and the Cloudflare R2 media worker.
 *
 * Nothing in the UI talks to a database directly, and the contract only exposes
 * capabilities the backend actually provides. Unsupported v0 prototype actions
 * (broadcasting announcements, suspending customers, editing store settings,
 * order-anchored conversations, guest checkout, pickup) are intentionally not
 * part of this interface.
 */
import type {
  Address,
  AddressInput,
  CheckoutInput,
  Conversation,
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
  ThriftedState,
} from '../types'
import type { AdminAuthState, SellerAuthState } from './authorization'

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

export interface AuthService {
  signIn(email: string, password: string): Promise<SessionUser>
  signInWithGoogle(): Promise<SessionUser>
  register(input: RegisterInput): Promise<SessionUser>
  requestPasswordReset(email: string): Promise<ResetRequestResult>
  signOut(): Promise<void>
  updateProfile(input: ProfileInput): Promise<SessionUser>
}

export interface CatalogService {
  createProduct(input: ProductInput, scope?: StaffRole): Promise<Product>
  updateProduct(id: string, input: ProductInput, scope?: StaffRole): Promise<Product>
  setProductPublished(id: string, published: boolean, scope?: StaffRole): Promise<void>
  archiveProduct(id: string, archived?: boolean, scope?: StaffRole): Promise<void>
  deleteProduct(id: string, scope?: StaffRole): Promise<void>
}

export interface CartService {
  addToCart(
    productId: string,
    quantity?: number,
    selectedSize?: string,
    maxSizeStock?: number,
  ): Promise<void>
  setCartQuantity(productId: string, quantity: number, selectedSize?: string): Promise<void>
  removeFromCart(productId: string, selectedSize?: string): Promise<void>
  clearCart(): Promise<void>
  /** Locks an accepted offer into the cart at the agreed price (quantity 1). */
  addOfferToCart(offerId: string): Promise<void>
  /** Toggles the saved-piece state for the signed-in customer. */
  toggleSaved(productId: string): Promise<boolean>
}

export type OfferActor = 'customer' | 'owner' | 'admin'
export type MessagingScope = 'customer' | 'owner' | 'admin'

export interface OrderService {
  placeOrder(input: CheckoutInput): Promise<Order>
  updateOrderStatus(orderId: string, status: OrderStatus, actor: StaffRole): Promise<Order>
}

export interface OfferService {
  makeOffer(input: OfferInput): Promise<Offer>
  respondToOffer(
    offerId: string,
    decision: Extract<Offer['status'], 'accepted' | 'rejected'>,
    actor: OfferActor,
  ): Promise<Offer>
  counterOffer(
    offerId: string,
    amount: number,
    message?: string,
    actor?: OfferActor,
  ): Promise<Offer>
  withdrawOffer(offerId: string): Promise<Offer>
}

export interface MessagingService {
  sendMessage(
    conversationId: string,
    body: string,
    sender: MessageReader,
    options?: { attachmentFile?: File | null; scope?: MessagingScope },
  ): Promise<Conversation>
  markConversationRead(
    conversationId: string,
    reader: MessageReader,
    scope?: MessagingScope,
  ): Promise<void>
  /** Loads message history for a conversation into the projected state. */
  loadConversationMessages(conversationId: string): Promise<void>
  /**
   * Opens (or reuses) the listing-anchored conversation for the signed-in
   * buyer. The seller UID is resolved from the catalogue when omitted.
   */
  openListingConversation(listingId: string, sellerUid?: string): Promise<Conversation>
}

export interface NotificationService {
  markNotificationRead(id: string): Promise<void>
  markAllNotificationsRead(audience: NotificationAudience, customerId?: string): Promise<void>
}

export interface AddressService {
  addAddress(input: AddressInput): Promise<Address>
  updateAddress(id: string, input: AddressInput): Promise<Address>
  removeAddress(id: string): Promise<void>
  setDefaultAddress(id: string): Promise<void>
}

export type ThriftedServices = AuthService &
  CatalogService &
  CartService &
  OrderService &
  OfferService &
  MessagingService &
  NotificationService &
  AddressService

export type ThriftedBackend = ThriftedServices

export type ScopedDashboardData = {
  products: Product[]
  orders: Order[]
  offers: Offer[]
  conversations: Conversation[]
}

export type MarketplaceContextValue = {
  state: ThriftedState
  adminData: ScopedDashboardData
  ownerData: ScopedDashboardData
  backend: ThriftedBackend
  hydrated: boolean
  hasAuthenticatedUser: boolean
  roleError: string | null
  adminAuthState: AdminAuthState
  sellerAuthState: SellerAuthState
  retryRoleResolution: () => void
  catalogLoading: boolean
  catalogError: string | null
  catalogSource: 'supabase' | 'local'
  refreshCatalog: () => Promise<void>
}
