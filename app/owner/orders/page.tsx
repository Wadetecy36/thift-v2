import type { Metadata } from 'next'

import { OrdersManager } from '@/components/dashboard/orders-manager'

export const metadata: Metadata = {
  title: 'Orders',
  description: 'Fulfil THRIFTED orders and record cash on delivery.',
}

export default function OwnerOrdersPage() {
  return <OrdersManager scope="owner" />
}
