import type { Metadata } from 'next'

import { SellersManager } from '@/components/admin/sellers-manager'

export const metadata: Metadata = {
  title: 'Seller management',
  description: 'Seller records, status, authorisation visibility and inventory ownership.',
}

export default function AdminSellersPage() {
  return <SellersManager />
}
