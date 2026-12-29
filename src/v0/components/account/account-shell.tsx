
import type { ReactNode } from 'react'
import Link from '@/v0/shims/link'
import { usePathname } from '@/v0/shims/navigation'
import {
  Bell,
  Heart,
  MapPin,
  MessageCircle,
  Package,
  Settings,
  ShoppingBag,
  Tag,
  User,
  type LucideIcon,
} from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { ThemeToggle } from '@/v0/components/providers/theme-toggle'
import { HeaderBrandOrBack } from '@/v0/components/brand/header-brand-or-back'
import { MobileTabBar } from '@/v0/components/store/mobile-tab-bar'
import { CountBadge } from '@/v0/components/ui-kit/badge'
import { AuthGate } from '@/v0/components/dashboard/auth-gate'

type NavItem = {
  href: string
  label: string
  icon: LucideIcon
  count?: number
}

export function AccountShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { state, hydrated } = useMarketplace()
  const session = state.session
  const customerId = session?.role === 'customer' ? session.id : null
  const authorized = hydrated && customerId !== null

  const unreadMessages = customerId
    ? state.conversations
        .filter((conversation) => conversation.customerId === customerId)
        .reduce(
          (sum, conversation) =>
            sum +
            (typeof conversation.unreadCount === 'number'
              ? conversation.unreadCount
              : conversation.messages.filter((m) => m.sender === 'store' && !m.read).length),
          0,
        )
    : 0
  const unreadNotifications = customerId
    ? state.notifications.filter(
        (notification) =>
          notification.audience === 'customer' &&
          notification.customerId === customerId &&
          !notification.read,
      ).length
    : 0

  const items: NavItem[] = [
    { href: '/account', label: 'Overview', icon: User },
    { href: '/account/orders', label: 'Orders', icon: Package },
    { href: '/account/offers', label: 'Offers', icon: Tag },
    { href: '/account/messages', label: 'Messages', icon: MessageCircle, count: unreadMessages },
    {
      href: '/account/notifications',
      label: 'Notifications',
      icon: Bell,
      count: unreadNotifications,
    },
    { href: '/saved', label: 'Saved pieces', icon: Heart, count: state.savedIds.length },
    { href: '/account/addresses', label: 'Addresses', icon: MapPin },
    { href: '/account/settings', label: 'Settings', icon: Settings },
  ]

  return (
    <div id="top" className="flex min-h-dvh flex-col bg-background text-foreground">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:border-2 focus:border-line focus:bg-gold focus:px-4 focus:py-2.5 focus:text-sm focus:font-extrabold focus:text-ink"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b-2 border-line bg-background">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <HeaderBrandOrBack />
          <div className="flex items-center gap-2">
            <Link
              href="/account/messages"
              aria-label={
                unreadMessages > 0 ? `Messages, ${unreadMessages} unread` : 'Messages'
              }
              className="relative inline-flex h-10 items-center gap-1.5 rounded-lg border-2 border-line bg-surface px-2.5 text-sm font-bold text-foreground transition-colors hover:bg-gold hover:text-ink"
            >
              <MessageCircle className="size-[18px]" aria-hidden="true" />
              <span className="hidden lg:inline">Messages</span>
              <CountBadge count={unreadMessages} />
            </Link>
            <Link
              href="/shop"
              className="hidden h-10 items-center gap-1.5 rounded-lg border-2 border-line bg-surface px-3 text-sm font-bold text-foreground transition-colors hover:bg-gold hover:text-ink md:inline-flex"
            >
              <ShoppingBag className="size-4" aria-hidden="true" />
              Shop
            </Link>
            <Link
              href="/cart"
              aria-label="Cart"
              className="relative hidden size-10 place-items-center rounded-lg border-2 border-line bg-surface text-foreground transition-colors hover:bg-gold hover:text-ink md:grid"
            >
              <ShoppingBag className="size-[18px]" aria-hidden="true" />
              {state.cart.length > 0 && (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border border-line bg-inverse px-1 text-[10px] font-extrabold text-inverse-foreground">
                  {state.cart.reduce((sum, item) => sum + item.quantity, 0)}
                </span>
              )}
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 pb-24 pt-5 sm:px-6 sm:pt-7 md:pb-14 lg:flex-row lg:gap-8">
        <aside className="lg:w-56 lg:shrink-0">
          <div className="mb-3 lg:mb-4">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              My account
            </p>
            <p className="truncate font-display text-xl font-extrabold tracking-[-0.01em]">
              {session?.role === 'customer' ? session.name : 'Your THRIFTED'}
            </p>
          </div>
          <nav
            aria-label="Account navigation"
            className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b-2 border-line/10 px-4 pb-2 lg:mx-0 lg:sticky lg:top-6 lg:block lg:space-y-1 lg:overflow-visible lg:rounded-xl lg:border-2 lg:border-line/20 lg:bg-surface lg:p-2"
          >
            {items.map((item) => {
              const Icon = item.icon
              const active =
                item.href === '/account'
                  ? pathname === '/account'
                  : pathname === item.href || pathname.startsWith(`${item.href}/`)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold transition-colors lg:justify-between',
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
              )
            })}
          </nav>
        </aside>

        <main id="main" className="min-w-0 flex-1">
          {authorized ? children : <AuthGate scope="account" />}
        </main>
      </div>

      <footer className="border-t-2 border-line/15 px-4 pb-24 pt-5 text-center text-xs font-semibold text-muted-foreground md:pb-5">
        Signed in as a THRIFTED customer ·{' '}
        <Link href="/help" className="underline underline-offset-4 hover:text-foreground">
          Help &amp; policies
        </Link>
      </footer>
      <MobileTabBar />
    </div>
  )
}
