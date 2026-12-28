import type { Metadata } from 'next'

import { OffersManager } from '@/components/dashboard/offers-manager'

export const metadata: Metadata = {
  title: 'Offers',
  description: 'Accept or decline customer offers on THRIFTED pieces.',
}

export default function OwnerOffersPage() {
  return <OffersManager scope="owner" />
}
