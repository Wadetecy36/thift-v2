import type { Metadata } from 'next'

import { InventoryManager } from '@/components/dashboard/inventory-manager'

export const metadata: Metadata = {
  title: 'Product management',
  description: 'Create, edit, publish, archive or delete THRIFTED products.',
}

export default function AdminProductsPage() {
  return <InventoryManager scope="admin" />
}
