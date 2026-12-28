import type { Metadata } from 'next'

import { OrdersManager } from '@/components/dashboard/orders-manager'

export const metadata: Metadata = {
  title: 'Order management',
  description: 'Search, filter and manage every THRIFTED order and cash-on-delivery payment.',
}

export default function AdminOrdersPage() {
  return <OrdersManager scope="admin" />
}
