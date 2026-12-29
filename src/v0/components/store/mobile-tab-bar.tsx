
import Link from '@/v0/shims/link'
import { usePathname } from '@/v0/shims/navigation'
import { Heart, Home, LayoutGrid, ShoppingBag, User } from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'

export function MobileTabBar() {
  const pathname = usePathname()
  const { state } = useMarketplace()
  const session = state.session
  const cartCount = state.cart.reduce((sum, item) => sum + item.quantity, 0)
  const savedCount = state.savedIds.length

  const accountHref = !session
    ? '/sign-in'
    : session.role === 'admin'
      ? '/admin'
      : session.role === 'owner'
        ? '/owner'
        : '/account'

  const tabs = [
    { href: '/', label: 'Home', icon: Home, count: 0 },
    { href: '/shop', label: 'Shop', icon: LayoutGrid, count: 0 },
    { href: '/saved', label: 'Saved', icon: Heart, count: savedCount },
    { href: '/cart', label: 'Cart', icon: ShoppingBag, count: cartCount },
    { href: accountHref, label: 'Account', icon: User, count: 0 },
  ]

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-5">
        {tabs.map((tab) => {
          const active =
            tab.href === '/'
              ? pathname === '/'
              : pathname === tab.href || pathname.startsWith(`${tab.href}/`)
          const Icon = tab.icon
          return (
            <li key={tab.label}>
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-extrabold"
              >
                <span
                  className={cn(
                    'relative grid h-7 w-11 place-items-center rounded-md transition-colors',
                    active ? 'bg-gold text-ink' : 'text-muted-foreground',
                  )}
                >
                  <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
                  {tab.count > 0 && (
                    <span className="absolute -right-1 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full border border-line bg-inverse px-1 text-[10px] font-extrabold tabular-nums text-inverse-foreground">
                      {tab.count}
                    </span>
                  )}
                </span>
                <span className={active ? 'text-foreground' : 'text-muted-foreground'}>
                  {tab.label}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
