import type { Metadata } from 'next'

import { MessagesWorkspace } from '@/components/messages/messages-workspace'

export const metadata: Metadata = {
  title: 'Messaging management',
  description: 'Review and answer authorised THRIFTED customer conversations.',
}

export default function AdminMessagesPage() {
  return <MessagesWorkspace scope="admin" />
}
