import type { Metadata } from 'next'

import { OrderDetailView } from '@/components/account/order-detail-view'

export const metadata: Metadata = {
  title: 'Order details',
  description: 'Track one THRIFTED order — timeline, delivery details and cash on delivery.',
}

export default async function AccountOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <OrderDetailView orderId={id} />
}
