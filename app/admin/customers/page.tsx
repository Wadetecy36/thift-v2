import type { Metadata } from 'next'

import { CustomersManager } from '@/components/admin/customers-manager'

export const metadata: Metadata = {
  title: 'Customer management',
  description: 'THRIFTED customer directory with order history, spend and account status.',
}

export default function AdminCustomersPage() {
  return <CustomersManager />
}
