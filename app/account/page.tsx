import type { Metadata } from 'next'

import { AccountOverview } from '@/components/account/account-overview'

export const metadata: Metadata = {
  title: 'My account',
  description: 'Your THRIFTED orders, offers, messages and saved pieces.',
}

export default function AccountPage() {
  return <AccountOverview />
}
