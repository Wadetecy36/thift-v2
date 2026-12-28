import type { Metadata } from 'next'

import { OffersManager } from '@/components/dashboard/offers-manager'

export const metadata: Metadata = {
  title: 'Offer management',
  description: 'Offer directory, status and history for THRIFTED pieces.',
}

export default function AdminOffersPage() {
  return <OffersManager scope="admin" />
}
