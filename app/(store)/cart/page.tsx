import type { Metadata } from 'next'

import { CartView } from '@/components/store/cart-view'

export const metadata: Metadata = {
  title: 'Your cart',
  description: 'Review the pieces in your THRIFTED cart. Cash on delivery only.',
}

export default function CartPage() {
  return <CartView />
}
