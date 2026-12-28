import type { Metadata } from 'next'

import { SettingsView } from '@/components/account/settings-view'

export const metadata: Metadata = {
  title: 'Account settings',
  description: 'Update your THRIFTED profile, appearance and demo preferences.',
}

export default function AccountSettingsPage() {
  return <SettingsView />
}
