import type { Metadata } from 'next'

import { CheckoutView } from '@/components/store/checkout-view'

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Complete your THRIFTED order with cash on delivery or free pick-up.',
}

export default function CheckoutPage() {
  return <CheckoutView />
}
