import { useCallback, useMemo } from 'react'
import { useRouter } from '@/lib/router'

const AUTH_ROUTES = new Set(['/sign-in', '/login', '/register', '/forgot-password'])

/**
 * Resolves the sensible parent route for any nested page when browser history
 * is unavailable or would return to an unrelated/transient screen.
 */
export function getParentRoute(pathname: string): string {
  const path = pathname === '' ? '/' : pathname
  if (path === '/') return '/'

  // Storefront
  if (path === '/shop' || path === '/saved' || path === '/cart' || path === '/help') return '/'
  if (path.startsWith('/product/')) return '/shop'
  if (path === '/checkout') return '/cart'
  if (path.startsWith('/checkout/success/')) return '/account/orders'

  // Auth
  if (path === '/forgot-password') return '/sign-in'
  if (AUTH_ROUTES.has(path)) return '/'

  // Customer account
  if (path === '/account') return '/'
  if (path.startsWith('/account/orders/')) return '/account/orders'
  if (path.startsWith('/account/messages/')) return '/account/messages'
  if (path.startsWith('/account/')) return '/account'

  // Store owner dashboard
  if (path === '/owner') return '/'
  if (path.startsWith('/owner/inventory/')) return '/owner/inventory'
  if (path.startsWith('/owner/orders/')) return '/owner/orders'
  if (path.startsWith('/owner/messages/')) return '/owner/messages'
  if (path.startsWith('/owner/')) return '/owner'

  // Super admin dashboard
  if (path === '/admin') return '/'
  if (path.startsWith('/admin/products/')) return '/admin/products'
  if (path.startsWith('/admin/orders/')) return '/admin/orders'
  if (path.startsWith('/admin/customers/')) return '/admin/customers'
  if (path.startsWith('/admin/messages/')) return '/admin/messages'
  if (path.startsWith('/admin/')) return '/admin'

  // Legacy routes
  if (path.startsWith('/seller-profile/')) return '/shop'
  if (path.startsWith('/order-confirmation/')) return '/orders'
  if (path === '/seller/add' || path.startsWith('/seller/edit/')) return '/seller/dashboard'

  return '/'
}

function shouldUseFallbackInsteadOfHistory(
  previousFull: string | null,
  currentPath: string,
): boolean {
  if (!previousFull) return true
  const prevPath = previousFull.split('?')[0] || '/'
  if (prevPath === currentPath) return true

  // Never bounce back to an auth screen from a non-auth page.
  if (!AUTH_ROUTES.has(currentPath) && AUTH_ROUTES.has(prevPath)) {
    return true
  }
  // Never bounce back into checkout success from orders/account.
  if (prevPath.startsWith('/checkout/success/') && !currentPath.startsWith('/checkout/success/')) {
    return true
  }
  return false
}

export function useBackNavigation() {
  const { pathname, previousPath, navigate, goBack: routerGoBack } = useRouter()
  const isNested = pathname !== '' && pathname !== '/'
  const fallbackRoute = useMemo(() => getParentRoute(pathname), [pathname])

  const goBack = useCallback(() => {
    if (!isNested) {
      navigate('/')
      return
    }
    if (shouldUseFallbackInsteadOfHistory(previousPath, pathname)) {
      navigate(fallbackRoute)
      return
    }
    routerGoBack(fallbackRoute)
  }, [isNested, previousPath, pathname, fallbackRoute, navigate, routerGoBack])

  return {
    isNested,
    fallbackRoute,
    goBack,
  }
}
