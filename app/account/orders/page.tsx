import type { Metadata } from 'next'

import { OrdersView } from '@/components/account/orders-view'

export const metadata: Metadata = {
  title: 'My orders',
  description: 'Follow your THRIFTED orders from confirmation to cash on delivery.',
}

export default function AccountOrdersPage() {
  return <OrdersView />
}
