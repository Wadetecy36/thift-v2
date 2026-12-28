import type { Metadata } from 'next'

import { AdminNotifications } from '@/components/admin/admin-notifications'

export const metadata: Metadata = {
  title: 'Platform notifications',
  description: 'THRIFTED platform notifications, administrative alerts and customer announcements.',
}

export default function AdminNotificationsPage() {
  return <AdminNotifications />
}
