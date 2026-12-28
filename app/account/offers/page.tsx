import type { Metadata } from 'next'

import { OffersView } from '@/components/account/offers-view'

export const metadata: Metadata = {
  title: 'My offers',
  description: 'Offers you have sent on THRIFTED pieces and the store’s answers.',
}

export default function AccountOffersPage() {
  return <OffersView />
}
