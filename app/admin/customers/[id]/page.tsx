import type { Metadata } from 'next'

import { CustomerDetail } from '@/components/admin/customer-detail'

export const metadata: Metadata = {
  title: 'Customer profile',
  description: 'THRIFTED customer profile, order history, offers and account status.',
}

export default async function AdminCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <CustomerDetail customerId={id} />
}
