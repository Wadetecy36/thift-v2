import type { Metadata } from 'next'

import { MessagesWorkspace } from '@/components/messages/messages-workspace'

export const metadata: Metadata = {
  title: 'Conversation',
  description: 'Your conversation with THRIFTED.',
}

export default async function AccountMessageThreadPage({
  params,
}: {
  params: Promise<{ threadId: string }>
}) {
  const { threadId } = await params
  return <MessagesWorkspace scope="customer" activeId={threadId} />
}
