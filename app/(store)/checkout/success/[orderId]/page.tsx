import type { Metadata } from 'next'

import { OrderSuccessView } from '@/components/store/order-success-view'

export const metadata: Metadata = {
  title: 'Order received',
  description: 'Your THRIFTED order confirmation — pay cash on delivery or at pick-up.',
}

export default async function CheckoutSuccessPage({
  params,
}: {
  params: Promise<{ orderId: string }>
}) {
  const { orderId } = await params
  return <OrderSuccessView orderId={orderId} />
}
