
import Link from '@/v0/shims/link'
import { usePathname } from '@/v0/shims/navigation'

import { cn } from '@/v0/lib/utils'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { buildMobileNavTabs } from './mobile-nav-tabs'

export function MobileTabBar() {
  const pathname = usePathname()
  const { state, hasAuthenticatedUser } = useMarketplace()
  const session = state.session
  const cartCount = state.cart.reduce((sum, item) => sum + item.quantity, 0)
  const savedCount = state.savedIds.length

  const tabs = buildMobileNavTabs({ session, cartCount, savedCount, hasAuthenticatedUser })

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
              : tab.href === '/seller/add'
                ? pathname === '/seller/add' || pathname.startsWith('/seller/')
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
