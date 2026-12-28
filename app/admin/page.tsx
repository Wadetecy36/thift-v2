import type { Metadata } from 'next'

import { AdminOverview } from '@/components/admin/admin-overview'

export const metadata: Metadata = {
  title: 'Super admin dashboard',
  description: 'THRIFTED super admin overview: revenue, orders, customers, inventory and activity.',
}

export default function AdminPage() {
  return <AdminOverview />
}
