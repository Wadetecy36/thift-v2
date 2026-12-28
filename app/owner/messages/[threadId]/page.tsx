import type { Metadata } from 'next'

import { MessagesWorkspace } from '@/components/messages/messages-workspace'

export const metadata: Metadata = {
  title: 'Conversation',
  description: 'Reply to a THRIFTED customer conversation.',
}

export default async function OwnerMessageThreadPage({
  params,
}: {
  params: Promise<{ threadId: string }>
}) {
  const { threadId } = await params
  return <MessagesWorkspace scope="owner" activeId={threadId} />
}
