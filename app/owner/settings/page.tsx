import type { Metadata } from 'next'

import { StoreSettingsForm } from '@/components/dashboard/store-settings-form'

export const metadata: Metadata = {
  title: 'Store settings',
  description: 'THRIFTED store details, delivery fees, pick-up points and policies.',
}

export default function OwnerSettingsPage() {
  return <StoreSettingsForm scope="owner" />
}
