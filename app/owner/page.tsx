import type { Metadata } from 'next'

import { OwnerOverview } from '@/components/owner/owner-overview'

export const metadata: Metadata = {
  title: 'Store owner dashboard',
  description: 'THRIFTED store owner overview: inventory, orders, offers and customer messages.',
}

export default function OwnerPage() {
  return <OwnerOverview />
}
