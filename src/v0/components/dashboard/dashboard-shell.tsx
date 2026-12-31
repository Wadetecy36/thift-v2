
import { useState, type ReactNode } from 'react'
import Link from '@/v0/shims/link'
import { usePathname, useRouter } from '@/v0/shims/navigation'
import { Dialog } from '@base-ui/react/dialog'
import {
  ArrowLeft,
  Bell,
  Boxes,
  CalendarDays,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  ReceiptText,
  Settings,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import { canAccessAdmin, canAccessOwner } from '@/v0/lib/services/authorization'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { ThemeToggle } from '@/v0/components/providers/theme-toggle'
import { HeaderBrandOrBack } from '@/v0/components/brand/header-brand-or-back'
import { Logo } from '@/v0/components/brand/brand-logo'
import { MobileTabBar } from '@/v0/components/store/mobile-tab-bar'
import { CountBadge } from '@/v0/components/ui-kit/badge'
import { AuthGate } from './auth-gate'

type Scope = 'owner' | 'admin'

type NavItem = {
  href: string
  label: string
  icon: LucideIcon
  count?: number
}

export function DashboardShell({ scope, children }: { scope: Scope; children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { state, adminData, ownerData, hydrated, backend } = useMarketplace()
  const { toast } = useToast()
  const [drawerOpen, setDrawerOpen] = useState(false)

  const session = state.session
  const rootPath = scope === 'admin' ? '/admin' : '/owner'
  const authorized =
    hydrated && (scope === 'admin' ? canAccessAdmin(session) : canAccessOwner(session))
  const hasBothRoles = hydrated && canAccessAdmin(session) && canAccessOwner(session)
  const switchWorkspaceHref = scope === 'admin' ? '/owner' : '/admin'
  const switchWorkspaceLabel =
    scope === 'admin' ? 'Switch to Store Owner' : 'Switch to Super Admin'

  const scoped = scope === 'admin' ? adminData : ownerData
  const toFulfil = scoped.orders.filter((order) =>
    ['pending', 'confirmed', 'packed'].includes(order.status),
  ).length
  const pendingOffers = scoped.offers.filter((offer) => offer.status === 'pending').length
  const unreadCustomerMessages = scoped.conversations.reduce(
    (sum, conversation) =>
      sum +
      (typeof conversation.unreadCount === 'number'
        ? conversation.unreadCount
        : conversation.messages.filter((m) => m.sender === 'customer' && !m.read).length),
    0,
  )
  const unreadAdminNotifications = state.notifications.filter(
    (notification) => notification.audience === 'admin' && !notification.read,
  ).length

  const navItems: NavItem[] =
    scope === 'admin'
      ? [
          { href: '/admin', label: 'Overview', icon: LayoutDashboard },
          { href: '/admin/products', label: 'Products', icon: Package },
          { href: '/admin/orders', label: 'Orders', icon: ShoppingBag, count: toFulfil },
          { href: '/admin/customers', label: 'Customers', icon: Users },
          { href: '/admin/sellers', label: 'Sellers', icon: Store },
          { href: '/admin/messages', label: 'Messages', icon: MessageCircle, count: unreadCustomerMessages },
          { href: '/admin/offers', label: 'Offers', icon: Tag, count: pendingOffers },
          { href: '/admin/notifications', label: 'Notifications', icon: Bell, count: unreadAdminNotifications },
          { href: '/admin/settings', label: 'Store settings', icon: Settings },
        ]
      : [
          { href: '/owner', label: 'Overview', icon: LayoutDashboard },
          { href: '/owner/inventory', label: 'Inventory', icon: Package },
          { href: '/owner/intake', label: 'Intake', icon: Boxes },
          { href: '/owner/suppliers', label: 'Suppliers', icon: Truck },
          { href: '/owner/drops', label: 'Drops', icon: CalendarDays },
          { href: '/owner/settlements', label: 'Settlements', icon: ReceiptText },
          { href: '/owner/orders', label: 'Orders', icon: ShoppingBag, count: toFulfil },
          { href: '/owner/offers', label: 'Offers', icon: Tag, count: pendingOffers },
          { href: '/owner/messages', label: 'Messages', icon: MessageCircle, count: unreadCustomerMessages },
          { href: '/owner/settings', label: 'Store settings', icon: Settings },
        ]

  function isActive(href: string) {
    return href === rootPath ? pathname === rootPath : pathname === href || pathname.startsWith(`${href}/`)
  }

  function renderNav(onNavigate?: () => void) {
    return (
      <ul className="space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = isActive(item.href)
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-bold transition-colors',
                  active
                    ? 'bg-inverse text-inverse-foreground'
                    : 'text-foreground hover:bg-line/10',
                )}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="size-4" aria-hidden="true" />
                  {item.label}
                </span>
                {(item.count ?? 0) > 0 && (
                  <CountBadge count={item.count ?? 0} tone={active ? 'gold' : 'default'} />
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    )
  }

  async function handleSignOut() {
    await backend.signOut()
    toast('Signed out')
    setDrawerOpen(false)
    router.push('/')
  }

  const roleLabel = scope === 'admin' ? 'Super admin' : 'Store owner'

  return (
    <div id="top" className="flex min-h-dvh flex-col bg-background text-foreground lg:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:border-2 focus:border-line focus:bg-gold focus:px-4 focus:py-2.5 focus:text-sm focus:font-extrabold focus:text-ink"
      >
        Skip to content
      </a>

      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:border-r-2 lg:border-line lg:bg-surface">
        <div className="border-b-2 border-line/10 p-4">
          <Logo href={rootPath} />
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border-2 border-line bg-gold px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-ink">
            {roleLabel}
          </p>
          <p className="mt-1.5 text-xs font-semibold text-muted-foreground">
            {scope === 'admin' ? 'Full platform administration' : 'Single-owner store desk'}
          </p>
        </div>

        <nav aria-label={`${roleLabel} navigation`} className="flex-1 overflow-y-auto p-3">
          {renderNav()}
        </nav>

        <div className="space-y-2 border-t-2 border-line/10 p-3">
          {session && (
            <div className="rounded-lg border-2 border-line/20 bg-surface-raised px-3 py-2">
              <p className="truncate text-sm font-extrabold">{session.name}</p>
              <p className="truncate text-xs font-semibold text-muted-foreground">{session.email}</p>
            </div>
          )}
          {hasBothRoles && (
            <Link
              href={switchWorkspaceHref}
              className="flex items-center gap-2 rounded-lg border-2 border-line/20 bg-surface-raised px-3 py-2 text-sm font-bold text-foreground transition-colors hover:border-line hover:bg-gold hover:text-ink"
            >
              <Store className="size-4" aria-hidden="true" />
              {switchWorkspaceLabel}
            </Link>
          )}
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-foreground transition-colors hover:bg-line/10"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            View the shop
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-foreground transition-colors hover:bg-red-500/10 hover:text-red-text"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b-2 border-line bg-background lg:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <HeaderBrandOrBack />
            <div className="flex items-center gap-2">
              <Link
                href={scope === 'admin' ? '/admin/messages' : '/owner/messages'}
                aria-label={
                  unreadCustomerMessages > 0
                    ? `Messages, ${unreadCustomerMessages} unread`
                    : 'Messages'
                }
                className="relative inline-flex h-10 items-center gap-1.5 rounded-lg border-2 border-line bg-surface px-2.5 text-sm font-bold text-foreground transition-colors hover:bg-gold hover:text-ink"
              >
                <MessageCircle className="size-[18px]" aria-hidden="true" />
                <CountBadge count={unreadCustomerMessages} />
              </Link>
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open dashboard menu"
                className="grid size-10 place-items-center rounded-lg border-2 border-line bg-surface text-foreground transition-colors hover:bg-gold hover:text-ink"
              >
                <Menu className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <header className="hidden items-center justify-between gap-4 border-b-2 border-line bg-background px-6 py-3 lg:flex">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-green-text">
              {scope === 'admin' ? 'Super admin dashboard' : 'Store owner dashboard'}
            </p>
            <p className="font-display text-lg font-extrabold tracking-[-0.01em]">
              {scope === 'admin' ? 'THRIFTED HQ' : 'THRIFTED stall'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {hasBothRoles && (
              <Link
                href={switchWorkspaceHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border-2 border-line bg-surface px-3 text-xs font-extrabold text-foreground transition-colors hover:bg-gold hover:text-ink"
              >
                <Store className="size-3.5" aria-hidden="true" />
                {switchWorkspaceLabel}
              </Link>
            )}
            <span className="inline-flex items-center rounded-full border border-line/40 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              {scope === 'admin' ? 'Admin oversight' : 'Owner access'}
            </span>
            <ThemeToggle />
          </div>
        </header>

        <main id="main" className="flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-12 lg:px-8 lg:pt-7">
          <div className="mx-auto w-full max-w-6xl">
            {authorized ? children : <AuthGate scope={scope} />}
          </div>
        </main>
      </div>

      <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/65 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 lg:hidden" />
          <Dialog.Popup className="fixed inset-y-0 left-0 z-50 flex w-[min(86vw,19rem)] flex-col overflow-y-auto border-r-2 border-line bg-surface p-4 text-foreground shadow-hard-lg transition-transform duration-300 ease-out data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full lg:hidden">
            <div className="flex items-center justify-between gap-3">
              <Logo href={rootPath} size="sm" onClick={() => setDrawerOpen(false)} />
              <Dialog.Close
                aria-label="Close dashboard menu"
                className="grid size-10 place-items-center rounded-full border-2 border-line bg-surface text-foreground transition-colors hover:bg-gold hover:text-ink"
              >
                <X className="size-5" aria-hidden="true" />
              </Dialog.Close>
            </div>
            <Dialog.Title className="mt-4 font-display text-xl font-extrabold tracking-[-0.02em]">
              {scope === 'admin' ? 'Super admin' : 'Store owner'}
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              Navigate the {roleLabel.toLowerCase()} dashboard.
            </Dialog.Description>

            <nav aria-label={`${roleLabel} navigation`} className="mt-4">
              {renderNav(() => setDrawerOpen(false))}
            </nav>

            <div className="mt-auto space-y-2 border-t-2 border-line/10 pt-4">
              {session && (
                <div className="rounded-lg border-2 border-line/20 bg-surface-raised px-3 py-2">
                  <p className="truncate text-sm font-extrabold">{session.name}</p>
                  <p className="truncate text-xs font-semibold text-muted-foreground">{session.email}</p>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 px-1">
                <span className="text-sm font-bold text-muted-foreground">Appearance</span>
                <ThemeToggle />
              </div>
              {hasBothRoles && (
                <Link
                  href={switchWorkspaceHref}
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-2 rounded-lg border-2 border-line/20 bg-surface-raised px-3 py-2 text-sm font-bold text-foreground transition-colors hover:border-line hover:bg-gold hover:text-ink"
                >
                  <Store className="size-4" aria-hidden="true" />
                  {switchWorkspaceLabel}
                </Link>
              )}
              <Link
                href="/"
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-foreground transition-colors hover:bg-line/10"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Back to the shop
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-foreground transition-colors hover:bg-red-500/10 hover:text-red-text"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <MobileTabBar />
    </div>
  )
}
