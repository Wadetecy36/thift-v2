
import Link from '@/v0/shims/link'
import { usePathname } from '@/v0/shims/navigation'
import { Heart, Menu, MessageCircle, ShoppingBag, User } from 'lucide-react'

import { useMessaging } from '@/context/MessagingContext'
import { cn } from '@/v0/lib/utils'
import { CATEGORIES, CATEGORY_LABELS } from '@/v0/lib/format'
import { canAccessAdmin, canAccessOwner } from '@/v0/lib/services/authorization'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { ThemeToggle } from '@/v0/components/providers/theme-toggle'
import { CountBadge } from '@/v0/components/ui-kit/badge'
import { HeaderBrandOrBack } from '@/v0/components/brand/header-brand-or-back'
import { SearchBox } from './search-box'
import { useStoreChrome } from './store-chrome'

const actionLink =
  'relative inline-flex h-10 items-center gap-1.5 rounded-lg border-2 border-line bg-surface px-2.5 font-bold text-foreground transition-colors hover:bg-gold hover:text-ink'

export function StoreHeader() {
  const pathname = usePathname()
  const { state, adminData, ownerData, hasAuthenticatedUser, catalogLoading, catalogError } =
    useMarketplace()
  const { unreadMessagesCount } = useMessaging()
  const { setMenuOpen } = useStoreChrome()
  const session = state.session
  const isAdmin = canAccessAdmin(session)
  const isOwner = canAccessOwner(session)

  const liveProducts = state.products.filter((product) => product.published && !product.archived)
  const hideCounts = (catalogLoading || Boolean(catalogError)) && liveProducts.length === 0
  const cartCount = state.cart.reduce((sum, item) => sum + item.quantity, 0)
  const savedCount = state.savedIds.length
  const staffConversations = isOwner
    ? ownerData.conversations
    : isAdmin
      ? adminData.conversations
      : null
  const unreadMessages = !session
    ? 0
    : staffConversations
      ? staffConversations.reduce(
          (sum, conversation) =>
            sum +
            (typeof conversation.unreadCount === 'number'
              ? conversation.unreadCount
              : conversation.messages.filter((m) => m.sender === 'customer' && !m.read).length),
          0,
        )
      : unreadMessagesCount

  const messagesHref = isOwner
    ? '/owner/messages'
    : isAdmin
      ? '/admin/messages'
      : session || hasAuthenticatedUser
        ? '/account/messages'
        : '/sign-in?next=%2Faccount%2Fmessages'

  const accountHref = isAdmin
    ? '/admin'
    : isOwner
      ? '/owner'
      : session || hasAuthenticatedUser
        ? '/account'
        : '/sign-in'
  const accountLabel = session
    ? session.name.split(' ')[0]
    : hasAuthenticatedUser
      ? 'Account'
      : 'Sign in'

  return (
    <>
      <div className="bg-inverse text-inverse-foreground">
        <div className="mx-auto flex h-9 max-w-6xl items-center justify-between gap-4 px-4 text-xs font-semibold sm:px-6">
          <p className="flex items-center gap-2 truncate">
            <span className="inline-block size-1.5 shrink-0 rounded-full bg-gold" aria-hidden="true" />
            <span className="truncate">
              {state.settings.announcement ||
                'Curated pre-loved pieces · Delivered across Ghana'}
            </span>
          </p>
          <ul className="hidden items-center gap-5 text-inverse-foreground/85 md:flex">
            <li>Cash on delivery</li>
            <li className="hidden lg:block">Rider delivery across Ghana · cash on delivery</li>
            <li>Delivery from GH₵ {state.settings.deliveryFee}</li>
          </ul>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b-2 border-line bg-background">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2.5 py-2.5 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-x-5 md:py-0">
            <HeaderBrandOrBack responsive className="col-start-1 row-start-1 md:py-2.5" />

            <SearchBox className="col-span-2 row-start-2 md:col-span-1 md:col-start-2 md:row-start-1 md:py-2.5" />

            <div className="col-start-2 row-start-1 flex items-center gap-1.5 sm:gap-2 md:col-start-3 md:py-2.5">
              <ThemeToggle className="hidden md:inline-flex" />

              <Link
                href={messagesHref}
                aria-label={
                  unreadMessages > 0 ? `Messages, ${unreadMessages} unread` : 'Messages'
                }
                className={actionLink}
              >
                <MessageCircle className="size-[18px]" aria-hidden="true" />
                <span className="hidden lg:inline">Messages</span>
                <CountBadge count={unreadMessages} />
              </Link>

              <Link
                href="/saved"
                aria-label={`Saved pieces, ${savedCount} saved`}
                className={cn(actionLink, 'hidden md:inline-flex')}
              >
                <Heart
                  className={cn('size-[18px]', savedCount > 0 && 'fill-red-text text-red-text')}
                  aria-hidden="true"
                />
                <span className="hidden lg:inline">Saved</span>
                <CountBadge count={savedCount} />
              </Link>

              <Link
                href="/cart"
                aria-label={`Cart, ${cartCount} items`}
                className={cn(actionLink, 'hidden md:inline-flex')}
              >
                <ShoppingBag className="size-[18px]" aria-hidden="true" />
                <span className="hidden lg:inline">Cart</span>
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
              className="hidden md:col-span-3 md:row-start-2 md:flex md:h-11 md:items-center md:gap-0.5 md:overflow-x-auto md:border-t-2 md:border-line/10 no-scrollbar"
            >
              <Link
                href="/shop"
                aria-current={pathname === '/shop' ? 'page' : undefined}
                className={cn(
                  'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm font-bold transition-colors',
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
                  {hideCounts ? '—' : liveProducts.length}
                </span>
              </Link>
              {CATEGORIES.map((category) => (
                <Link
                  key={category}
                  href={`/shop?category=${encodeURIComponent(category)}`}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm font-bold text-foreground transition-colors hover:bg-line/10"
                >
                  {CATEGORY_LABELS[category]}
                  <span className="text-xs font-bold tabular-nums text-muted-foreground">
                    {hideCounts
                      ? '—'
                      : liveProducts.filter((product) => product.category === category).length}
                  </span>
                </Link>
              ))}
              <span className="ml-auto hidden shrink-0 items-center gap-2 whitespace-nowrap text-[12px] font-semibold text-muted-foreground xl:flex">
                <span className="inline-block size-2 rounded-full bg-green-text" aria-hidden="true" />
                Accra &amp; Kumasi
              </span>
            </nav>
          </div>
        </div>
      </header>
    </>
  )
}
