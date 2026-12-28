import type { Metadata } from 'next'

import { StaffOrderDetail } from '@/components/dashboard/order-detail'

export const metadata: Metadata = {
  title: 'Order details',
  description: 'Manage one THRIFTED order — fulfilment status, customer details and COD payment.',
}

export default async function OwnerOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <StaffOrderDetail scope="owner" orderId={id} />
}
