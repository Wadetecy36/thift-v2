'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Heart, Menu, ShoppingBag, Tag, User } from 'lucide-react'

import { cn } from '@/lib/utils'
import { CATEGORIES, CATEGORY_LABELS } from '@/lib/format'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { ThemeToggle } from '@/components/providers/theme-toggle'
import { CountBadge } from '@/components/ui-kit/badge'
import { Button } from '@/components/ui-kit/button'
import { Logo } from '@/components/brand/brand-logo'
import { SearchBox } from './search-box'
import { useStoreChrome } from './store-chrome'

const actionLink =
  'relative inline-flex h-10 items-center gap-1.5 rounded-lg border-2 border-line bg-surface px-2.5 font-bold text-foreground transition-colors hover:bg-gold hover:text-ink'

export function StoreHeader() {
  const pathname = usePathname()
  const { state } = useMarketplace()
  const { setMenuOpen, openSell } = useStoreChrome()
  const session = state.session

  const liveProducts = state.products.filter((product) => product.published && !product.archived)
  const cartCount = state.cart.reduce((sum, item) => sum + item.quantity, 0)
  const savedCount = state.savedIds.length

  const accountHref =
    session?.role === 'admin'
      ? '/admin'
      : session?.role === 'owner'
        ? '/owner'
        : session
          ? '/account'
          : '/sign-in'
  const accountLabel = session ? session.name.split(' ')[0] : 'Sign in'

  return (
    <>
      <div className="bg-inverse text-inverse-foreground">
        <div className="mx-auto flex h-9 max-w-6xl items-center justify-between gap-4 px-4 text-xs font-semibold sm:px-6">
          <p className="flex items-center gap-2 truncate">
            <span className="inline-block size-1.5 shrink-0 rounded-full bg-gold" aria-hidden="true" />
            <span className="truncate">{state.settings.announcement}</span>
          </p>
          <ul className="hidden items-center gap-5 text-inverse-foreground/85 md:flex">
            <li>Cash on delivery</li>
            <li className="hidden lg:block">Free pick-up in Accra &amp; Kumasi</li>
            <li>Delivery from GH₵ {state.settings.deliveryFee}</li>
          </ul>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b-2 border-line bg-background">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2.5 py-2.5 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-x-5 md:py-0">
            <Logo responsive className="col-start-1 row-start-1 md:py-2.5" />

            <SearchBox className="col-span-2 row-start-2 md:col-span-1 md:col-start-2 md:row-start-1 md:py-2.5" />

            <div className="col-start-2 row-start-1 flex items-center gap-1.5 sm:gap-2 md:col-start-3 md:py-2.5">
              <ThemeToggle className="hidden md:inline-flex" />

              <Link href="/saved" aria-label={`Saved pieces, ${savedCount} saved`} className={actionLink}>
                <Heart
                  className={cn('size-[18px]', savedCount > 0 && 'fill-red-text text-red-text')}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Saved</span>
                <CountBadge count={savedCount} />
              </Link>

              <Link href="/cart" aria-label={`Cart, ${cartCount} items`} className={actionLink}>
                <ShoppingBag className="size-[18px]" aria-hidden="true" />
                <span className="hidden sm:inline">Cart</span>
                <CountBadge count={cartCount} />
              </Link>

              <Link
                href={accountHref}
                aria-label={session ? `Account: ${session.name}` : 'Sign in to your account'}
                className={cn(actionLink, 'hidden md:inline-flex')}
              >
                <User className="size-[18px]" aria-hidden="true" />
                <span className="max-w-24 truncate">{accountLabel}</span>
              </Link>

              <Button
                variant="gold"
                size="md"
                onClick={openSell}
                className="hidden lg:inline-flex"
              >
                <Tag className="size-4" aria-hidden="true" />
                Sell to us
              </Button>

              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open menu"
                className="grid size-10 place-items-center rounded-lg border-2 border-line bg-surface text-foreground transition-colors hover:bg-gold hover:text-ink md:hidden"
              >
                <Menu className="size-5" aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label="Clothing categories"
              className="hidden md:col-span-3 md:row-start-2 md:flex md:h-11 md:items-center md:gap-1 md:border-t-2 md:border-line/10"
            >
              <Link
                href="/shop"
                aria-current={pathname === '/shop' ? 'page' : undefined}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-bold transition-colors',
                  pathname === '/shop'
                    ? 'bg-inverse text-inverse-foreground'
                    : 'text-foreground hover:bg-line/10',
                )}
              >
                All items
                <span
                  className={cn(
                    'text-xs font-bold tabular-nums',
                    pathname === '/shop' ? 'text-gold' : 'text-muted-foreground',
                  )}
                >
                  {liveProducts.length}
                </span>
              </Link>
              {CATEGORIES.map((category) => (
                <Link
                  key={category}
                  href={`/shop?category=${category}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-bold text-foreground transition-colors hover:bg-line/10"
                >
                  {CATEGORY_LABELS[category]}
                  <span className="text-xs font-bold tabular-nums text-muted-foreground">
                    {liveProducts.filter((product) => product.category === category).length}
                  </span>
                </Link>
              ))}
              <span className="ml-auto hidden items-center gap-2 text-[13px] font-semibold text-muted-foreground lg:flex">
                <span className="inline-block size-2 rounded-full bg-green-text" aria-hidden="true" />
                Sorted and listed in Accra &amp; Kumasi
              </span>
            </nav>
          </div>
        </div>
      </header>
    </>
  )
}
