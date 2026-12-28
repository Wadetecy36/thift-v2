import type { Metadata } from 'next'

import { AddressesView } from '@/components/account/addresses-view'

export const metadata: Metadata = {
  title: 'Delivery addresses',
  description: 'Manage the delivery addresses saved to your THRIFTED account.',
}

export default function AccountAddressesPage() {
  return <AddressesView />
}
