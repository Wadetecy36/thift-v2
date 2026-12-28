import type { Metadata } from 'next'

import { MessagesWorkspace } from '@/components/messages/messages-workspace'

export const metadata: Metadata = {
  title: 'Messages',
  description: 'Message THRIFTED about a piece, an offer or an order.',
}

export default function AccountMessagesPage() {
  return <MessagesWorkspace scope="customer" />
}
