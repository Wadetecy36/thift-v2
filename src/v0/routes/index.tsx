import { Suspense, lazy, type ReactNode } from 'react'
import Link from '@/v0/shims/link'
import { useSearchParams } from '@/v0/shims/navigation'

import { HeaderBrandOrBack } from '@/v0/components/brand/header-brand-or-back'
import { AccountOverview } from '@/v0/components/account/account-overview'
import { AccountShell } from '@/v0/components/account/account-shell'
import { AddressesView } from '@/v0/components/account/addresses-view'
import { NotificationsView } from '@/v0/components/account/notifications-view'
import { OffersView } from '@/v0/components/account/offers-view'
import { OrderDetailView } from '@/v0/components/account/order-detail-view'
import { OrdersView } from '@/v0/components/account/orders-view'
import { SettingsView } from '@/v0/components/account/settings-view'
import { AdminNotifications } from '@/v0/components/admin/admin-notifications'
import { AdminOverview } from '@/v0/components/admin/admin-overview'
import { CustomerDetail } from '@/v0/components/admin/customer-detail'
import { CustomersManager } from '@/v0/components/admin/customers-manager'
import { SellersManager } from '@/v0/components/admin/sellers-manager'
import { ForgotPasswordView } from '@/v0/components/auth/forgot-password-view'
import { RegisterView } from '@/v0/components/auth/register-view'
import { SignInView } from '@/v0/components/auth/sign-in-view'
import { DashboardShell } from '@/v0/components/dashboard/dashboard-shell'
import { InventoryManager } from '@/v0/components/dashboard/inventory-manager'
import { OffersManager } from '@/v0/components/dashboard/offers-manager'
import { StaffOrderDetail } from '@/v0/components/dashboard/order-detail'
import { OrdersManager } from '@/v0/components/dashboard/orders-manager'
import { ProductForm } from '@/v0/components/dashboard/product-form'
import { StoreSettingsForm } from '@/v0/components/dashboard/store-settings-form'
import { MessagesWorkspace } from '@/v0/components/messages/messages-workspace'
import { OwnerOverview } from '@/v0/components/owner/owner-overview'
import { DropsManager } from '@/v0/components/owner/drops-manager'
import { IntakeManager } from '@/v0/components/owner/intake-manager'
import { SettlementsManager } from '@/v0/components/owner/settlements-manager'
import { SuppliersManager } from '@/v0/components/owner/suppliers-manager'
import { CartView } from '@/v0/components/store/cart-view'
import { CategoryTiles } from '@/v0/components/store/category-tiles'
import { CheckoutView } from '@/v0/components/store/checkout-view'
import { FeaturedCollection } from '@/v0/components/store/featured-collection'
import { HelpView } from '@/v0/components/store/help-view'
import { Hero } from '@/v0/components/store/hero'
import { HomeArrivals } from '@/v0/components/store/home-arrivals'
import { HowItWorks } from '@/v0/components/store/how-it-works'
import { OrderSuccessView } from '@/v0/components/store/order-success-view'
import { PopularProducts } from '@/v0/components/store/popular-products'
import { ProductView } from '@/v0/components/store/product-view'
import { SavedView } from '@/v0/components/store/saved-view'
import { SellBand } from '@/v0/components/store/sell-band'
import { ShopView } from '@/v0/components/store/shop-view'
import { StoreShell } from '@/v0/components/store/store-shell'

const AddProductPage = lazy(() =>
  import('@/pages/AddProductPage').then((m) => ({ default: m.AddProductPage })),
)
const SellerDashboardPage = lazy(() =>
  import('@/pages/SellerDashboardPage').then((m) => ({ default: m.SellerDashboardPage })),
)

function SellerRouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex min-h-[45vh] max-w-2xl items-center justify-center px-4 py-14 text-sm font-semibold text-muted-foreground"
    >
      Loading store workspace…
    </div>
  )
}

type PageKey = string

const STORE_SINGLE = new Set(['/', '/shop', '/saved', '/cart', '/checkout', '/help'])
const AUTH_SINGLE = new Set(['/sign-in', '/login', '/register', '/forgot-password'])
const ACCOUNT_SINGLE = new Set([
  '/account',
  '/account/addresses',
  '/account/messages',
  '/account/notifications',
  '/account/offers',
  '/account/orders',
  '/account/settings',
])
const OWNER_SINGLE = new Set([
  '/owner',
  '/owner/drops',
  '/owner/intake',
  '/owner/inventory',
  '/owner/inventory/new',
  '/owner/messages',
  '/owner/offers',
  '/owner/orders',
  '/owner/settings',
  '/owner/settlements',
  '/owner/suppliers',
])
const ADMIN_SINGLE = new Set([
  '/admin',
  '/admin/customers',
  '/admin/messages',
  '/admin/notifications',
  '/admin/offers',
  '/admin/orders',
  '/admin/products',
  '/admin/products/new',
  '/admin/sellers',
  '/admin/settings',
])
const SELLER_SINGLE = new Set(['/seller/add', '/seller/dashboard', '/seller/products'])

function decodeParam(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function singleSegment(pathname: string, prefix: string): string | null {
  if (!pathname.startsWith(prefix)) return null
  const rest = pathname.slice(prefix.length)
  if (!rest || rest.includes('/')) return null
  return decodeParam(rest)
}

/** Match a v0 route path. Returns null for any path owned by legacy aliases or 404. */
export function matchV0Page(pathname: string): PageKey | null {
  const path = pathname === '' ? '/' : pathname
  if (STORE_SINGLE.has(path) || AUTH_SINGLE.has(path) || ACCOUNT_SINGLE.has(path)) return path
  if (OWNER_SINGLE.has(path) || ADMIN_SINGLE.has(path) || SELLER_SINGLE.has(path)) return path
  if (singleSegment(path, '/product/')) return 'product'
  if (singleSegment(path, '/checkout/success/')) return 'order-success'
  if (singleSegment(path, '/account/messages/')) return 'account-thread'
  if (singleSegment(path, '/account/orders/')) return 'account-order'
  if (singleSegment(path, '/owner/inventory/')) return 'owner-product-edit'
  if (singleSegment(path, '/owner/messages/')) return 'owner-thread'
  if (singleSegment(path, '/owner/orders/')) return 'owner-order'
  if (singleSegment(path, '/admin/customers/')) return 'admin-customer'
  if (singleSegment(path, '/admin/messages/')) return 'admin-thread'
  if (singleSegment(path, '/admin/orders/')) return 'admin-order'
  if (singleSegment(path, '/admin/products/')) return 'admin-product-edit'
  if (singleSegment(path, '/seller/edit/')) return 'seller-edit'
  return null
}

export function isV0Route(pathname: string): boolean {
  return matchV0Page(pathname) !== null
}

function HomeView() {
  return (
    <>
      <Hero />
      <CategoryTiles />
      <HomeArrivals />
      <FeaturedCollection />
      <PopularProducts />
      <HowItWorks />
      <SellBand />
    </>
  )
}

function AuthLayoutView({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5">
        <HeaderBrandOrBack />
        <Link
          href="/shop"
          className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
        >
          Shop all pieces
        </Link>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 py-4 sm:px-6 sm:py-8">
        {children}
      </main>

      <footer className="border-t-2 border-line/15 px-4 py-5 text-center text-xs font-semibold text-muted-foreground">
        Sign in with your THRIFTED account ·{' '}
        <Link href="/help" className="underline underline-offset-4 hover:text-foreground">
          Help &amp; policies
        </Link>
      </footer>
    </div>
  )
}

export function V0Route({ pathname }: { pathname: string }) {
  const query = useSearchParams()
  const match = matchV0Page(pathname)
  const path = pathname === '' ? '/' : pathname

  if (!match) return null

  // Store routes
  if (path === '/') {
    return (
      <StoreShell>
        <HomeView />
      </StoreShell>
    )
  }
  if (path === '/shop') {
    const q = query.get('q') ?? ''
    const category = query.get('category') ?? 'all'
    return (
      <StoreShell>
        <ShopView key={`${q}|${category}`} initialQuery={q} initialCategory={category} />
      </StoreShell>
    )
  }
  if (match === 'product') {
    const id = singleSegment(path, '/product/') ?? ''
    return (
      <StoreShell>
        <ProductView id={id} />
      </StoreShell>
    )
  }
  if (path === '/saved') {
    return (
      <StoreShell>
        <SavedView />
      </StoreShell>
    )
  }
  if (path === '/cart') {
    return (
      <StoreShell>
        <CartView />
      </StoreShell>
    )
  }
  if (path === '/checkout') {
    return (
      <StoreShell>
        <CheckoutView />
      </StoreShell>
    )
  }
  if (match === 'order-success') {
    const orderId = singleSegment(path, '/checkout/success/') ?? ''
    return (
      <StoreShell>
        <OrderSuccessView orderId={orderId} />
      </StoreShell>
    )
  }
  if (path === '/help') {
    return (
      <StoreShell>
        <HelpView />
      </StoreShell>
    )
  }

  // Seller routes inside global StoreShell so navigation and design stay consistent
  if (path === '/seller/add') {
    return (
      <StoreShell>
        <Suspense fallback={<SellerRouteFallback />}>
          <AddProductPage />
        </Suspense>
      </StoreShell>
    )
  }
  if (match === 'seller-edit') {
    return (
      <StoreShell>
        <Suspense fallback={<SellerRouteFallback />}>
          <AddProductPage editingProductId={singleSegment(path, '/seller/edit/') ?? ''} />
        </Suspense>
      </StoreShell>
    )
  }
  if (path === '/seller/dashboard' || path === '/seller/products') {
    return (
      <StoreShell>
        <Suspense fallback={<SellerRouteFallback />}>
          <SellerDashboardPage />
        </Suspense>
      </StoreShell>
    )
  }

  // Auth routes
  if (path === '/sign-in' || path === '/login') {
    return (
      <AuthLayoutView>
        <SignInView next={query.get('next')} />
      </AuthLayoutView>
    )
  }
  if (path === '/register') {
    return (
      <AuthLayoutView>
        <RegisterView />
      </AuthLayoutView>
    )
  }
  if (path === '/forgot-password') {
    return (
      <AuthLayoutView>
        <ForgotPasswordView />
      </AuthLayoutView>
    )
  }

  // Account routes
  if (path.startsWith('/account')) {
    let page: ReactNode = null
    if (path === '/account') page = <AccountOverview />
    else if (path === '/account/addresses') page = <AddressesView />
    else if (path === '/account/notifications') page = <NotificationsView />
    else if (path === '/account/offers') page = <OffersView />
    else if (path === '/account/orders') page = <OrdersView />
    else if (path === '/account/settings') page = <SettingsView />
    else if (path === '/account/messages') page = <MessagesWorkspace scope="customer" />
    else if (match === 'account-thread') {
      page = (
        <MessagesWorkspace
          scope="customer"
          activeId={singleSegment(path, '/account/messages/') ?? undefined}
        />
      )
    } else if (match === 'account-order') {
      page = <OrderDetailView orderId={singleSegment(path, '/account/orders/') ?? ''} />
    }
    if (page) return <AccountShell>{page}</AccountShell>
  }

  // Owner routes
  if (path.startsWith('/owner')) {
    let page: ReactNode = null
    if (path === '/owner') page = <OwnerOverview />
    else if (path === '/owner/suppliers') page = <SuppliersManager />
    else if (path === '/owner/intake') page = <IntakeManager />
    else if (path === '/owner/drops') page = <DropsManager />
    else if (path === '/owner/settlements') page = <SettlementsManager />
    else if (path === '/owner/inventory') page = <InventoryManager scope="owner" />
    else if (path === '/owner/inventory/new') page = <ProductForm scope="owner" />
    else if (match === 'owner-product-edit') {
      page = (
        <ProductForm
          scope="owner"
          productId={singleSegment(path, '/owner/inventory/') ?? undefined}
        />
      )
    } else if (path === '/owner/messages') page = <MessagesWorkspace scope="owner" />
    else if (match === 'owner-thread') {
      page = (
        <MessagesWorkspace
          scope="owner"
          activeId={singleSegment(path, '/owner/messages/') ?? undefined}
        />
      )
    } else if (path === '/owner/offers') page = <OffersManager scope="owner" />
    else if (path === '/owner/orders') page = <OrdersManager scope="owner" />
    else if (match === 'owner-order') {
      page = (
        <StaffOrderDetail scope="owner" orderId={singleSegment(path, '/owner/orders/') ?? ''} />
      )
    } else if (path === '/owner/settings') page = <StoreSettingsForm scope="owner" />
    if (page) {
      return (
        <DashboardShell scope="owner">
          {page}
        </DashboardShell>
      )
    }
  }

  // Admin routes
  if (path.startsWith('/admin')) {
    let page: ReactNode = null
    if (path === '/admin') page = <AdminOverview />
    else if (path === '/admin/customers') page = <CustomersManager />
    else if (match === 'admin-customer') {
      page = <CustomerDetail customerId={singleSegment(path, '/admin/customers/') ?? ''} />
    } else if (path === '/admin/messages') page = <MessagesWorkspace scope="admin" />
    else if (match === 'admin-thread') {
      page = (
        <MessagesWorkspace
          scope="admin"
          activeId={singleSegment(path, '/admin/messages/') ?? undefined}
        />
      )
    } else if (path === '/admin/notifications') page = <AdminNotifications />
    else if (path === '/admin/offers') page = <OffersManager scope="admin" />
    else if (path === '/admin/orders') page = <OrdersManager scope="admin" />
    else if (match === 'admin-order') {
      page = (
        <StaffOrderDetail scope="admin" orderId={singleSegment(path, '/admin/orders/') ?? ''} />
      )
    } else if (path === '/admin/products') page = <InventoryManager scope="admin" />
    else if (path === '/admin/products/new') page = <ProductForm scope="admin" />
    else if (match === 'admin-product-edit') {
      page = (
        <ProductForm
          scope="admin"
          productId={singleSegment(path, '/admin/products/') ?? undefined}
        />
      )
    } else if (path === '/admin/sellers') page = <SellersManager />
    else if (path === '/admin/settings') page = <StoreSettingsForm scope="admin" />
    if (page) {
      return (
        <DashboardShell scope="admin">
          {page}
        </DashboardShell>
      )
    }
  }

  return null
}
