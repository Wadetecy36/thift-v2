import { Heart, Home, LayoutGrid, ShoppingBag, Store, User, type LucideIcon } from 'lucide-react'

import { canAccessAdmin } from '../../lib/services/authorization'
import type { SessionUser } from '../../lib/types'

export type MobileNavTab = {
  href: string
  label: string
  icon: LucideIcon
  count: number
}

export function buildMobileNavTabs(params: {
  session: SessionUser | null
  cartCount: number
  savedCount: number
  hasAuthenticatedUser?: boolean
}): MobileNavTab[] {
  const { session, cartCount, savedCount, hasAuthenticatedUser = Boolean(session) } = params

  const accountHref = session
    ? session.role === 'admin'
      ? '/admin'
      : session.role === 'owner'
        ? '/owner'
        : '/account'
    : hasAuthenticatedUser
      ? '/account'
      : '/sign-in'

  const middleTab: MobileNavTab = canAccessAdmin(session)
    ? { href: '/seller/add', label: 'Sell', icon: Store, count: 0 }
    : { href: '/saved', label: 'Saved', icon: Heart, count: savedCount }

  return [
    { href: '/', label: 'Home', icon: Home, count: 0 },
    { href: '/shop', label: 'Shop', icon: LayoutGrid, count: 0 },
    middleTab,
    { href: '/cart', label: 'Cart', icon: ShoppingBag, count: cartCount },
    { href: accountHref, label: 'Account', icon: User, count: 0 },
  ]
}
