import type { Metadata } from 'next'

import { NotificationsView } from '@/components/account/notifications-view'

export const metadata: Metadata = {
  title: 'Notifications',
  description: 'Order updates, offer answers and messages from THRIFTED.',
}

export default function AccountNotificationsPage() {
  return <NotificationsView />
}
