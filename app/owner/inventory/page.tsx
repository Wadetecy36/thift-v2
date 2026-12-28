import type { Metadata } from 'next'

import { InventoryManager } from '@/components/dashboard/inventory-manager'

export const metadata: Metadata = {
  title: 'Inventory',
  description: 'Manage THRIFTED listings: prices, stock, photos, publishing and archiving.',
}

export default function OwnerInventoryPage() {
  return <InventoryManager scope="owner" />
}
