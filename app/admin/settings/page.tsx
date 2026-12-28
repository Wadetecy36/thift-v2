import type { Metadata } from 'next'

import { StoreSettingsForm } from '@/components/dashboard/store-settings-form'

export const metadata: Metadata = {
  title: 'Store settings',
  description: 'THRIFTED store details, delivery, policies and platform facts.',
}

export default function AdminSettingsPage() {
  return <StoreSettingsForm scope="admin" />
}
