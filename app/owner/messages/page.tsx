import type { Metadata } from 'next'

import { MessagesWorkspace } from '@/components/messages/messages-workspace'

export const metadata: Metadata = {
  title: 'Customer messages',
  description: 'Read and answer authorised customer conversations at THRIFTED.',
}

export default function OwnerMessagesPage() {
  return <MessagesWorkspace scope="owner" />
}
