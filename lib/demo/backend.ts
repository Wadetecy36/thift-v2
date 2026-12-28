/**
 * DEMO BACKEND — an in-memory implementation of ThriftedServices.
 *
 * - Every mutation is synchronous in memory and then persisted to localStorage
 *   so the demo survives refreshes. Production data lives in Supabase; this
 *   file is the only place that touches demo persistence.
 * - Role checks here are UI conveniences for the demo. Real authorisation is
 *   enforced by the backend (Firebase UID + Supabase is_thrifted_admin()).
 */
import { formatPrice, ORDER_STATUS_LABELS, slugify } from '../format'
import type {
  Address,
  AddressInput,
  CheckoutInput,
  Conversation,
  Customer,
  DemoState,
  Message,
  MessageSender,
  Notification,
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
import { createSeedState } from './seed'
import type {
  MessageReader,
  RegisterInput,
  ResetRequestResult,
  StaffRole,
  StartConversationInput,
  ThriftedServices,
} from '../services/contracts'

export const DEMO_STORAGE_KEY = 'thrifted-demo-v1'
export const DEMO_PASSWORD = 'demo1234'

export type DemoAccount = {
  email: string
  password: string
  label: string
  description: string
  session: SessionUser
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    email: 'akosua@thrifted.demo',
    password: DEMO_PASSWORD,
    label: 'Customer',
    description: 'Akosua Mensah — orders, offers, saved pieces and messages.',
    session: { id: 'cust-1', name: 'Akosua Mensah', email: 'akosua@thrifted.demo', role: 'customer' },
  },
  {
    email: 'owner@thrifted.demo',
    password: DEMO_PASSWORD,
    label: 'Store owner',
    description: 'Kwabena Osei — inventory, orders, offers and customer chats.',
    session: { id: 'owner-1', name: 'Kwabena Osei', email: 'owner@thrifted.demo', role: 'owner' },
  },
  {
    email: 'admin@thrifted.demo',
    password: DEMO_PASSWORD,
    label: 'Super admin',
    description: 'Adwoa Boateng — full administration across every section.',
    session: { id: 'admin-1', name: 'Adwoa Boateng', email: 'admin@thrifted.demo', role: 'admin' },
  },
]

const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
}

const HOURS_MS = 3_600_000
const OFFER_LIFETIME_MS = 48 * HOURS_MS

function orderNumber(id: string): number {
  return Number(id.replace(/[^0-9]/g, '')) || 1000
}

export class DemoBackend implements ThriftedServices {
  private state: DemoState
  private listeners = new Set<() => void>()

  constructor(initial?: DemoState) {
    this.state = initial ?? createSeedState()
  }

  // ------------------------------------------------------------------ store

  getState = (): DemoState => this.state

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private set(updater: Partial<DemoState> | ((current: DemoState) => Partial<DemoState>)) {
    const patch = typeof updater === 'function' ? updater(this.state) : updater
    this.state = { ...this.state, ...patch }
    this.persist()
    this.listeners.forEach((listener) => listener())
  }

  private persist() {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(this.state))
    } catch {
      // Storage full or unavailable (private mode). The demo still works in memory.
    }
  }

  hydrate() {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(DEMO_STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as Partial<DemoState>
      if (!parsed || !Array.isArray(parsed.products) || parsed.products.length === 0) return
      const seed = createSeedState()
      this.set({
        ...seed,
        ...parsed,
        settings: { ...seed.settings, ...(parsed.settings ?? {}) },
        cart: Array.isArray(parsed.cart) ? parsed.cart : [],
        savedIds: Array.isArray(parsed.savedIds) ? parsed.savedIds : [],
        session: parsed.session ?? null,
      })
    } catch {
      // Corrupt snapshot: keep the seed state.
    }
  }

  resetDemo() {
    this.state = createSeedState()
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(DEMO_STORAGE_KEY)
      } catch {
        // ignore
      }
    }
    this.listeners.forEach((listener) => listener())
  }

  // ---------------------------------------------------------------- helpers

  private nowIso() {
    return new Date().toISOString()
  }

  private nextId(prefix: string, existing: { id: string }[]): string {
    const max = existing.reduce((highest, item) => {
      const numeric = Number(item.id.replace(/[^0-9]/g, ''))
      return Number.isFinite(numeric) ? Math.max(highest, numeric) : highest
    }, 0)
    return `${prefix}-${max + 1}`
  }

  private requireSession(): SessionUser {
    if (!this.state.session) throw new Error('Please sign in to continue.')
    return this.state.session
  }

  private requireRole(...roles: Role[]): SessionUser {
    const session = this.state.session
    if (!session || !roles.includes(session.role)) {
      throw new Error('You do not have permission to do that.')
    }
    return session
  }

  private addNotification(
    notification: Omit<Notification, 'id' | 'createdAt' | 'read'> & { read?: boolean },
  ): Notification {
    const entry: Notification = {
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      createdAt: this.nowIso(),
      read: false,
      ...notification,
    }
    this.set((state) => ({ notifications: [entry, ...state.notifications] }))
    return entry
  }

  // ------------------------------------------------------------------ auth

  async signIn(email: string, password: string): Promise<SessionUser> {
    const normalised = email.trim().toLowerCase()
    const account = DEMO_ACCOUNTS.find((item) => item.email === normalised)
    if (account && account.password === password) {
      if (account.session.role === 'customer') {
        const record = this.state.customers.find((customer) => customer.id === account.session.id)
        if (record?.status === 'suspended') {
          throw new Error('This account is suspended. Contact the store for help.')
        }
      }
      const session = { ...account.session }
      this.set({ session })
      return session
    }

    // Customers created through the demo registration form can sign back in
    // with the shared demo password. Production uses Firebase Authentication.
    const registered = this.state.customers.find((customer) => customer.email.toLowerCase() === normalised)
    if (registered && password === DEMO_PASSWORD) {
      if (registered.status === 'suspended') {
        throw new Error('This account is suspended. Contact the store for help.')
      }
      const session: SessionUser = {
        id: registered.id,
        name: registered.name,
        email: registered.email,
        role: 'customer',
      }
      this.set({ session })
      return session
    }

    throw new Error('Those details do not match a demo account. Use one of the demo accounts below.')
  }

  async register(input: RegisterInput): Promise<SessionUser> {
    const email = input.email.trim().toLowerCase()
    const name = input.name.trim()
    if (name.length < 2) throw new Error('Enter your full name.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.')
    if (input.password.length < 8) throw new Error('Use a password with at least 8 characters.')

    const takenByDemo = DEMO_ACCOUNTS.some((account) => account.email === email)
    const takenByCustomer = this.state.customers.some(
      (customer) => customer.email.toLowerCase() === email,
    )
    if (takenByDemo || takenByCustomer) {
      throw new Error('An account with that email already exists. Try signing in instead.')
    }

    const customer: Customer = {
      id: this.nextId('cust', this.state.customers),
      name,
      email,
      phone: input.phone.trim(),
      city: 'Accra',
      region: 'Greater Accra',
      joinedAt: this.nowIso(),
      status: 'active',
    }
    const session: SessionUser = { id: customer.id, name, email, role: 'customer' }

    this.set((state) => ({
      customers: [...state.customers, customer],
      session,
      notifications: [
        {
          id: `notif-${Date.now()}`,
          audience: 'customer',
          customerId: customer.id,
          kind: 'promo',
          title: 'Welcome to THRIFTED',
          body: 'New drops land every Friday at 9am. Save the pieces you like and they will wait for you here.',
          href: '/shop',
          createdAt: this.nowIso(),
          read: false,
        },
        ...state.notifications,
      ],
    }))
    return session
  }

  async requestPasswordReset(email: string): Promise<ResetRequestResult> {
    return { ok: true, email: email.trim() }
  }

  async signOut(): Promise<void> {
    this.set({ session: null })
  }

  async updateProfile(input: ProfileInput): Promise<SessionUser> {
    const session = this.requireSession()
    const name = input.name.trim()
    const phone = input.phone.trim()
    if (name.length < 2) throw new Error('Enter your full name.')
    if (phone.length < 7) throw new Error('Enter a phone number we can reach you on.')

    const nextSession: SessionUser = { ...session, name }
    this.set((state) => ({
      session: nextSession,
      customers: state.customers.map((customer) =>
        customer.id === session.id
          ? {
              ...customer,
              name,
              phone,
              city: input.city?.trim() || customer.city,
              region: input.region?.trim() || customer.region,
            }
          : customer,
      ),
    }))
    return nextSession
  }

  // ------------------------------------------------------------- catalogue

  private requireStaff(): SessionUser {
    const session = this.state.session
    if (!session || (session.role !== 'owner' && session.role !== 'admin')) {
      throw new Error('Only store staff can manage listings.')
    }
    return session
  }

  private validateProduct(input: ProductInput) {
    if (input.name.trim().length < 3) throw new Error('Give the piece a short, clear name.')
    if (input.brand.trim().length < 2) throw new Error('Add the brand or write “Unbranded”.')
    if (!Number.isFinite(input.price) || input.price < 1) throw new Error('Enter a price in cedis.')
    if (
      input.originalPrice !== undefined &&
      input.originalPrice !== 0 &&
      input.originalPrice <= input.price
    ) {
      throw new Error('The original price should be higher than the asking price.')
    }
    if (!Number.isInteger(input.stock) || input.stock < 0) throw new Error('Stock must be 0 or more.')
    if (input.description.trim().length < 15) {
      throw new Error('Describe the piece, its fit and any marks (at least 15 characters).')
    }
    if (!input.image.trim()) throw new Error('Add a product photo.')
  }

  private uniqueProductId(name: string): string {
    const base = slugify(name) || 'piece'
    let candidate = base
    let counter = 2
    while (this.state.products.some((product) => product.id === candidate)) {
      candidate = `${base}-${counter}`
      counter += 1
    }
    return candidate
  }

  async createProduct(input: ProductInput): Promise<Product> {
    this.requireStaff()
    this.validateProduct(input)
    const images = Array.from(new Set([input.image, ...(input.images ?? [])]))
    const product: Product = {
      id: this.uniqueProductId(input.name),
      name: input.name.trim(),
      brand: input.brand.trim(),
      price: input.price,
      originalPrice: input.originalPrice || undefined,
      size: input.size.trim() || 'One size',
      condition: input.condition,
      category: input.category,
      image: input.image,
      images,
      location: input.location.trim() || 'Accra',
      listed: 'Just now',
      hoursAgo: 0,
      sellerId: 'seller-1',
      description: input.description.trim(),
      tags: input.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean),
      stock: input.stock,
      published: input.published,
      archived: false,
      collection: input.collection,
    }
    this.set((state) => ({ products: [product, ...state.products] }))
    return product
  }

  async updateProduct(id: string, input: ProductInput): Promise<Product> {
    this.requireStaff()
    this.validateProduct(input)
    const existing = this.state.products.find((product) => product.id === id)
    if (!existing) throw new Error('That listing no longer exists.')
    const images = Array.from(new Set([input.image, ...(input.images ?? [])]))
    const updated: Product = {
      ...existing,
      name: input.name.trim(),
      brand: input.brand.trim(),
      price: input.price,
      originalPrice: input.originalPrice || undefined,
      size: input.size.trim() || 'One size',
      condition: input.condition,
      category: input.category,
      image: input.image,
      images,
      location: input.location.trim() || 'Accra',
      description: input.description.trim(),
      tags: input.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean),
      stock: input.stock,
      published: input.published && !existing.archived,
      collection: input.collection,
    }
    this.set((state) => ({
      products: state.products.map((product) => (product.id === id ? updated : product)),
    }))
    return updated
  }

  async setProductPublished(id: string, published: boolean): Promise<void> {
    this.requireStaff()
    const product = this.state.products.find((item) => item.id === id)
    if (!product) throw new Error('That listing no longer exists.')
    if (published && product.archived) throw new Error('Restore this archived listing before publishing it.')
    this.set((state) => ({
      products: state.products.map((item) =>
        item.id === id ? { ...item, published } : item,
      ),
    }))
  }

  async archiveProduct(id: string, archived = true): Promise<void> {
    this.requireStaff()
    const product = this.state.products.find((item) => item.id === id)
    if (!product) throw new Error('That listing no longer exists.')
    this.set((state) => ({
      products: state.products.map((item) =>
        item.id === id ? { ...item, archived, published: archived ? false : item.published } : item,
      ),
      cart: archived ? state.cart.filter((item) => item.productId !== id) : state.cart,
    }))
  }

  async deleteProduct(id: string): Promise<void> {
    this.requireStaff()
    this.set((state) => ({
      products: state.products.filter((item) => item.id !== id),
      cart: state.cart.filter((item) => item.productId !== id),
      savedIds: state.savedIds.filter((savedId) => savedId !== id),
    }))
  }

  // ---------------------------------------------------------- cart & saved

  async addToCart(productId: string, quantity = 1): Promise<void> {
    const product = this.state.products.find((item) => item.id === productId)
    if (!product || product.archived || !product.published) {
      throw new Error('This piece is no longer available.')
    }
    if (product.stock < 1) throw new Error('Sorry, this piece has sold.')

    const existing = this.state.cart.find((item) => item.productId === productId)
    const already = existing?.quantity ?? 0
    const nextQuantity = Math.min(product.stock, already + quantity)
    if (nextQuantity === already) {
      throw new Error(
        already === 1
          ? 'That is the only piece available, and it is already in your cart.'
          : `Only ${product.stock} pieces available.`,
      )
    }
    this.set((state) => ({
      cart: existing
        ? state.cart.map((item) =>
            item.productId === productId ? { ...item, quantity: nextQuantity } : item,
          )
        : [...state.cart, { productId, quantity: nextQuantity }],
    }))
  }

  async setCartQuantity(productId: string, quantity: number): Promise<void> {
    const product = this.state.products.find((item) => item.id === productId)
    if (!product) throw new Error('This piece is no longer available.')
    const clamped = Math.max(0, Math.min(product.stock, Math.trunc(quantity)))
    if (clamped === 0) {
      await this.removeFromCart(productId)
      return
    }
    this.set((state) => ({
      cart: state.cart.map((item) =>
        item.productId === productId ? { ...item, quantity: clamped } : item,
      ),
    }))
  }

  async removeFromCart(productId: string): Promise<void> {
    this.set((state) => ({ cart: state.cart.filter((item) => item.productId !== productId) }))
  }

  async clearCart(): Promise<void> {
    this.set({ cart: [] })
  }

  async toggleSaved(productId: string): Promise<boolean> {
    let saved = false
    this.set((state) => {
      saved = !state.savedIds.includes(productId)
      return {
        savedIds: saved
          ? [...state.savedIds, productId]
          : state.savedIds.filter((id) => id !== productId),
      }
    })
    return saved
  }

  // ---------------------------------------------------------- orders (COD)

  async placeOrder(input: CheckoutInput): Promise<Order> {
    const { cart, products, settings, session } = this.state
    if (cart.length === 0) throw new Error('Your cart is empty.')

    const items = cart.map((cartItem) => {
      const product = products.find((item) => item.id === cartItem.productId)
      if (!product || product.archived || !product.published) {
        throw new Error('An item in your cart is no longer available. Please review your cart.')
      }
      if (product.stock < cartItem.quantity) {
        throw new Error(`Only ${product.stock} of “${product.name}” left. Please update your cart.`)
      }
      return {
        productId: product.id,
        name: product.name,
        brand: product.brand,
        image: product.image,
        size: product.size,
        condition: product.condition,
        unitPrice: product.price,
        quantity: cartItem.quantity,
      }
    })

    const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
    const deliveryFee =
      input.fulfilment === 'pickup' || subtotal >= settings.freeDeliveryOver
        ? 0
        : settings.deliveryFee

    const nextNumber =
      this.state.orders.reduce((highest, order) => Math.max(highest, orderNumber(order.id)), 1038) + 1
    const id = `THR-${nextNumber}`
    const createdAt = this.nowIso()
    const customerId = session?.role === 'customer' ? session.id : 'guest'
    const customerName = input.customerName.trim()

    const order: Order = {
      id,
      createdAt,
      customerId,
      customerName,
      phone: input.phone.trim(),
      fulfilment: input.fulfilment,
      address: input.fulfilment === 'delivery' ? input.address : undefined,
      pickupPoint: input.fulfilment === 'pickup' ? input.pickupPoint : undefined,
      items,
      subtotal,
      deliveryFee,
      total: subtotal + deliveryFee,
      status: 'pending',
      paymentMethod: 'cod',
      paymentStatus: 'unpaid',
      note: input.note?.trim() || undefined,
      timeline: [{ status: 'pending', at: createdAt }],
    }

    const decremented = products.map((product) => {
      const line = items.find((item) => item.productId === product.id)
      return line ? { ...product, stock: Math.max(0, product.stock - line.quantity) } : product
    })

    const notifications: Notification[] = []
    if (customerId !== 'guest') {
      notifications.push({
        id: `notif-${Date.now()}-c`,
        audience: 'customer',
        customerId,
        kind: 'order',
        title: `Order ${id} received`,
        body: `We have your order for ${items.map((item) => item.name).join(', ')}. We will confirm it shortly.`,
        href: `/account/orders/${id}`,
        createdAt,
        read: false,
      })
    }
    notifications.push({
      id: `notif-${Date.now()}-a`,
      audience: 'admin',
      kind: 'order',
      title: `New order ${id}`,
      body: `${customerName} ordered ${items.map((item) => item.name).join(', ')} — ${formatPrice(order.total)}${order.fulfilment === 'pickup' ? ' (pick-up)' : ', cash on delivery'}.`,
      href: `/admin/orders/${id}`,
      createdAt,
      read: false,
    })

    this.set({
      orders: [order, ...this.state.orders],
      products: decremented,
      cart: [],
      notifications: [...notifications, ...this.state.notifications],
    })
    return order
  }

  async updateOrderStatus(orderId: string, status: OrderStatus, actor: StaffRole): Promise<Order> {
    if (actor !== 'owner' && actor !== 'admin') throw new Error('You do not have permission to do that.')
    this.requireStaff()
    const order = this.state.orders.find((item) => item.id === orderId)
    if (!order) throw new Error('That order no longer exists.')
    if (order.status === status) return order
    if (!NEXT_STATUS[order.status].includes(status)) {
      throw new Error(
        `An order that is ${ORDER_STATUS_LABELS[order.status].toLowerCase()} cannot be marked ${ORDER_STATUS_LABELS[status].toLowerCase()}.`,
      )
    }

    const at = this.nowIso()
    const updated: Order = {
      ...order,
      status,
      paymentStatus: status === 'delivered' ? 'paid_on_delivery' : order.paymentStatus,
      timeline: [...order.timeline, { status, at }],
    }

    const products =
      status === 'cancelled'
        ? this.state.products.map((product) => {
            const line = order.items.find((item) => item.productId === product.id)
            return line ? { ...product, stock: product.stock + line.quantity } : product
          })
        : this.state.products

    const notifications: Notification[] = []
    if (order.customerId !== 'guest') {
      const copy: Record<OrderStatus, { title: string; body: string }> = {
        pending: { title: `Order ${order.id} received`, body: 'We have your order and will confirm it shortly.' },
        confirmed: { title: `Order ${order.id} confirmed`, body: 'We checked your pieces and confirmed your order. We will pack it next.' },
        packed: { title: `Order ${order.id} is packed`, body: 'Everything is wrapped and waiting for the next step.' },
        shipped: { title: `Order ${order.id} is on the way`, body: 'Your order has left the stall. Please have the cash ready for the rider.' },
        delivered: { title: `Order ${order.id} delivered`, body: 'Cash was collected on delivery. Thanks for shopping with THRIFTED.' },
        cancelled: { title: `Order ${order.id} cancelled`, body: 'Your order was cancelled. Nothing is owed — cash on delivery is only collected when an order arrives.' },
      }
      notifications.push({
        id: `notif-${Date.now()}-status`,
        audience: 'customer',
        customerId: order.customerId,
        kind: 'order',
        title: copy[status].title,
        body: copy[status].body,
        href: `/account/orders/${order.id}`,
        createdAt: at,
        read: false,
      })
    }

    this.set({
      orders: this.state.orders.map((item) => (item.id === orderId ? updated : item)),
      products,
      notifications: [...notifications, ...this.state.notifications],
    })
    return updated
  }

  // ----------------------------------------------------------------- offers

  async makeOffer(input: OfferInput): Promise<Offer> {
    const session = this.state.session
    if (!session || session.role !== 'customer') {
      throw new Error('Sign in as a customer to make an offer on a piece.')
    }
    const product = this.state.products.find((item) => item.id === input.productId)
    if (!product || product.archived || !product.published) {
      throw new Error('This piece is no longer available.')
    }
    if (product.stock < 1) throw new Error('Sorry, this piece has sold.')

    const amount = Math.round(input.amount)
    if (!Number.isFinite(amount) || amount < 5) throw new Error('Enter an offer of at least GH₵ 5.')
    if (amount >= product.price) {
      throw new Error(`Offers must be below the asking price (${formatPrice(product.price)}). Add it to your cart instead.`)
    }
    const duplicate = this.state.offers.find(
      (offer) =>
        offer.productId === product.id &&
        offer.customerId === session.id &&
        offer.status === 'pending',
    )
    if (duplicate) throw new Error('You already have a pending offer on this piece.')

    const createdAt = this.nowIso()
    const offer: Offer = {
      id: this.nextId('offer', this.state.offers),
      productId: product.id,
      customerId: session.id,
      customerName: session.name,
      amount,
      askingPrice: product.price,
      message: input.message?.trim() || undefined,
      createdAt,
      expiresAt: new Date(Date.now() + OFFER_LIFETIME_MS).toISOString(),
      status: 'pending',
    }

    this.set((state) => ({
      offers: [offer, ...state.offers],
      notifications: [
        {
          id: `notif-${Date.now()}-offer`,
          audience: 'admin',
          kind: 'offer',
          title: `New offer from ${session.name}`,
          body: `${formatPrice(amount)} on ${product.name} (asking ${formatPrice(product.price)}).`,
          href: '/admin/offers',
          createdAt,
          read: false,
        },
        ...state.notifications,
      ],
    }))
    return offer
  }

  async respondToOffer(
    offerId: string,
    decision: 'accepted' | 'rejected',
    actor: StaffRole,
  ): Promise<Offer> {
    if (actor !== 'owner' && actor !== 'admin') throw new Error('You do not have permission to do that.')
    this.requireStaff()
    const offer = this.state.offers.find((item) => item.id === offerId)
    if (!offer) throw new Error('That offer no longer exists.')
    if (offer.status !== 'pending') throw new Error('This offer has already been answered.')

    const at = this.nowIso()
    const updated: Offer = { ...offer, status: decision, respondedAt: at }
    const product = this.state.products.find((item) => item.id === offer.productId)
    const productName = product?.name ?? 'your piece'

    this.set((state) => ({
      offers: state.offers.map((item) => (item.id === offerId ? updated : item)),
      notifications: [
        {
          id: `notif-${Date.now()}-respond`,
          audience: 'customer',
          customerId: offer.customerId,
          kind: 'offer',
          title:
            decision === 'accepted'
              ? `Offer accepted — ${productName}`
              : `Offer not accepted — ${productName}`,
          body:
            decision === 'accepted'
              ? `We accepted your ${formatPrice(offer.amount)} offer for ${productName}. Message the store to arrange cash on delivery at that price — we will hold the piece for 24 hours.`
              : `We could not accept ${formatPrice(offer.amount)} for ${productName}. The piece is still available at ${formatPrice(offer.askingPrice)}.`,
          href: `/product/${offer.productId}`,
          createdAt: at,
          read: false,
        },
        ...state.notifications,
      ],
    }))
    return updated
  }

  // -------------------------------------------------------------- messaging

  async startConversation(input: StartConversationInput): Promise<Conversation> {
    const session = this.state.session
    if (!session || session.role !== 'customer') {
      throw new Error('Sign in to message the store.')
    }
    const body = input.body.trim()
    if (body.length < 2) throw new Error('Write a short message first.')

    if (input.orderId) {
      const existing = this.state.conversations.find(
        (conversation) =>
          conversation.customerId === session.id && conversation.orderId === input.orderId,
      )
      if (existing) return this.sendMessage(existing.id, body, 'customer')
    }

    const at = this.nowIso()
    const conversation: Conversation = {
      id: this.nextId('conv', this.state.conversations),
      customerId: session.id,
      customerName: session.name,
      subject: input.subject.trim() || 'Question for THRIFTED',
      orderId: input.orderId,
      updatedAt: at,
      messages: [{ id: `m-${Date.now()}`, sender: 'customer', body, at, read: false }],
    }

    this.set((state) => ({
      conversations: [conversation, ...state.conversations],
      notifications: [
        {
          id: `notif-${Date.now()}-msg`,
          audience: 'admin',
          kind: 'message',
          title: `New message from ${session.name}`,
          body: `“${body.slice(0, 80)}${body.length > 80 ? '…' : ''}”`,
          href: `/admin/messages/${conversation.id}`,
          createdAt: at,
          read: false,
        },
        ...state.notifications,
      ],
    }))
    return conversation
  }

  async sendMessage(
    conversationId: string,
    body: string,
    sender: MessageSender,
  ): Promise<Conversation> {
    const text = body.trim()
    if (text.length < 1) throw new Error('Write a message first.')

    const conversation = this.state.conversations.find((item) => item.id === conversationId)
    if (!conversation) throw new Error('That conversation no longer exists.')

    const session = this.state.session
    if (sender === 'customer') {
      if (!session || session.role !== 'customer' || session.id !== conversation.customerId) {
        throw new Error('You can only message from your own account.')
      }
    } else {
      if (!session || (session.role !== 'owner' && session.role !== 'admin')) {
        throw new Error('Only store staff can reply here.')
      }
    }

    const at = this.nowIso()
    const message: Message = {
      id: `m-${Date.now()}`,
      sender,
      body: text,
      at,
      read: false,
    }
    const updated: Conversation = {
      ...conversation,
      updatedAt: at,
      messages: [...conversation.messages, message],
    }

    const notifications: Notification[] = []
    if (sender === 'customer') {
      notifications.push({
        id: `notif-${Date.now()}-m`,
        audience: 'admin',
        kind: 'message',
        title: `New message from ${conversation.customerName}`,
        body: `“${text.slice(0, 80)}${text.length > 80 ? '…' : ''}”`,
        href: `/admin/messages/${conversation.id}`,
        createdAt: at,
        read: false,
      })
    } else if (conversation.customerId !== 'guest') {
      notifications.push({
        id: `notif-${Date.now()}-m`,
        audience: 'customer',
        customerId: conversation.customerId,
        kind: 'message',
        title: 'New message from THRIFTED',
        body: `“${text.slice(0, 80)}${text.length > 80 ? '…' : ''}”`,
        href: `/account/messages/${conversation.id}`,
        createdAt: at,
        read: false,
      })
    }

    this.set((state) => ({
      conversations: state.conversations.map((item) =>
        item.id === conversationId ? updated : item,
      ),
      notifications: [...notifications, ...state.notifications],
    }))
    return updated
  }

  async markConversationRead(conversationId: string, reader: MessageReader): Promise<void> {
    const conversation = this.state.conversations.find((item) => item.id === conversationId)
    if (!conversation) return

    const session = this.state.session
    if (reader === 'customer') {
      if (!session || session.role !== 'customer' || session.id !== conversation.customerId) return
    }

    const hasUnread = conversation.messages.some((message) =>
      reader === 'customer'
        ? message.sender === 'store' && !message.read
        : message.sender === 'customer' && !message.read,
    )
    if (!hasUnread) return

    this.set((state) => ({
      conversations: state.conversations.map((item) =>
        item.id === conversationId
          ? {
              ...item,
              messages: item.messages.map((message) =>
                (reader === 'customer' ? message.sender === 'store' : message.sender === 'customer')
                  ? { ...message, read: true }
                  : message,
              ),
            }
          : item,
      ),
    }))
  }

  // ---------------------------------------------------------- notifications

  async markNotificationRead(id: string): Promise<void> {
    this.set((state) => ({
      notifications: state.notifications.map((notification) =>
        notification.id === id ? { ...notification, read: true } : notification,
      ),
    }))
  }

  async markAllNotificationsRead(
    audience: NotificationAudience,
    customerId?: string,
  ): Promise<void> {
    this.set((state) => ({
      notifications: state.notifications.map((notification) => {
        const sameAudience = notification.audience === audience
        const sameCustomer =
          audience === 'admin' || !customerId || notification.customerId === customerId
        return sameAudience && sameCustomer ? { ...notification, read: true } : notification
      }),
    }))
  }

  async broadcastAnnouncement(title: string, body: string): Promise<void> {
    const session = this.state.session
    if (!session || session.role !== 'admin') {
      throw new Error('Only the super admin can send announcements.')
    }
    if (title.trim().length < 3) throw new Error('Give the announcement a short title.')
    if (body.trim().length < 10) throw new Error('Write a slightly longer message.')

    const at = this.nowIso()
    const customerNotifications: Notification[] = this.state.customers
      .filter((customer) => customer.status === 'active')
      .map((customer, index) => ({
        id: `notif-${Date.now()}-${index}`,
        audience: 'customer' as const,
        customerId: customer.id,
        kind: 'promo' as const,
        title: title.trim(),
        body: body.trim(),
        href: '/shop',
        createdAt: at,
        read: false,
      }))

    this.set((state) => ({
      notifications: [
        {
          id: `notif-${Date.now()}-log`,
          audience: 'admin',
          kind: 'promo',
          title: `Announcement sent: ${title.trim()}`,
          body: `Delivered to ${customerNotifications.length} active customers.`,
          href: '/admin/notifications',
          createdAt: at,
          read: false,
        },
        ...customerNotifications,
        ...state.notifications,
      ],
    }))
  }

  // -------------------------------------------------------------- addresses

  async addAddress(input: AddressInput): Promise<Address> {
    const session = this.requireSession()
    if (session.role !== 'customer') throw new Error('Only customer accounts have delivery addresses.')
    const existing = session.id === 'cust-1' ? this.state.addresses : []
    const makeDefault = Boolean(input.isDefault) || existing.length === 0
    const address: Address = {
      id: this.nextId('addr', this.state.addresses),
      label: input.label.trim() || 'Home',
      recipient: input.recipient.trim(),
      phone: input.phone.trim(),
      line1: input.line1.trim(),
      landmark: input.landmark?.trim() || undefined,
      city: input.city.trim(),
      region: input.region.trim(),
      isDefault: makeDefault,
    }
    if (address.recipient.length < 2 || address.line1.length < 4 || address.city.length < 2) {
      throw new Error('Fill in the recipient, street address and city.')
    }
    this.set((state) => ({
      addresses: [
        ...state.addresses.map((item) => (makeDefault ? { ...item, isDefault: false } : item)),
        address,
      ],
    }))
    return address
  }

  async updateAddress(id: string, input: AddressInput): Promise<Address> {
    this.requireSession()
    const existing = this.state.addresses.find((address) => address.id === id)
    if (!existing) throw new Error('That address no longer exists.')
    const makeDefault = Boolean(input.isDefault)
    const updated: Address = {
      ...existing,
      label: input.label.trim() || 'Home',
      recipient: input.recipient.trim(),
      phone: input.phone.trim(),
      line1: input.line1.trim(),
      landmark: input.landmark?.trim() || undefined,
      city: input.city.trim(),
      region: input.region.trim(),
      isDefault: makeDefault || existing.isDefault,
    }
    this.set((state) => ({
      addresses: state.addresses.map((address) => {
        if (address.id === id) return updated
        return makeDefault ? { ...address, isDefault: false } : address
      }),
    }))
    return updated
  }

  async removeAddress(id: string): Promise<void> {
    this.requireSession()
    const target = this.state.addresses.find((address) => address.id === id)
    if (!target) return
    const remaining = this.state.addresses.filter((address) => address.id !== id)
    if (target.isDefault && remaining.length > 0) remaining[0] = { ...remaining[0], isDefault: true }
    this.set({ addresses: remaining })
  }

  async setDefaultAddress(id: string): Promise<void> {
    this.requireSession()
    this.set((state) => ({
      addresses: state.addresses.map((address) => ({
        ...address,
        isDefault: address.id === id,
      })),
    }))
  }

  // -------------------------------------------------------------- customers

  async setCustomerStatus(
    customerId: string,
    status: Customer['status'],
    actor: StaffRole,
  ): Promise<Customer> {
    if (actor !== 'admin') {
      throw new Error('Only the super admin can change customer account status.')
    }
    this.requireRole('admin')
    const customer = this.state.customers.find((entry) => entry.id === customerId)
    if (!customer) throw new Error('That customer no longer exists.')
    const updated: Customer = { ...customer, status }
    this.set((state) => ({
      customers: state.customers.map((entry) => (entry.id === customerId ? updated : entry)),
    }))
    return updated
  }

  // ---------------------------------------------------------------- settings

  async updateSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
    this.requireStaff()
    const next: StoreSettings = {
      ...this.state.settings,
      ...patch,
      pickupPoints: patch.pickupPoints ?? this.state.settings.pickupPoints,
    }
    if (!Number.isFinite(next.deliveryFee) || next.deliveryFee < 0) {
      throw new Error('Delivery fee must be 0 or more.')
    }
    if (!Number.isFinite(next.freeDeliveryOver) || next.freeDeliveryOver < 0) {
      throw new Error('Free delivery threshold must be 0 or more.')
    }
    this.set({ settings: next })
    return next
  }
}

export function createDemoBackend(): DemoBackend {
  return new DemoBackend()
}

// Re-export the helpers used by pages so components import from one place.
export { ORDER_STATUS_LABELS }
