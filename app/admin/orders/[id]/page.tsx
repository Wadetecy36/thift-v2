import type { Metadata } from 'next'

import { StaffOrderDetail } from '@/components/dashboard/order-detail'

export const metadata: Metadata = {
  title: 'Order details',
  description: 'THRIFTED super admin order details, fulfilment and COD payment state.',
}

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <StaffOrderDetail scope="admin" orderId={id} />
}
