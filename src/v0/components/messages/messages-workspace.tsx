
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import Link from '@/v0/shims/link'
import { ArrowLeft, ImagePlus, MessageCircle, Send, X } from 'lucide-react'

import { SignedMessageAttachment } from '@/components/SignedMessageAttachment'
import { validateMediaFile } from '@/lib/media/client'
import { cn } from '@/v0/lib/utils'
import { formatDateTime, formatDay } from '@/v0/lib/format'
import type { Conversation } from '@/v0/lib/types'
import { canAccessOwner } from '@/v0/lib/services/authorization'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { CountBadge } from '@/v0/components/ui-kit/badge'
import { Button, buttonStyles } from '@/v0/components/ui-kit/button'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { textareaClass } from '@/v0/components/ui-kit/field'
import { Skeleton } from '@/v0/components/ui-kit/skeleton'

type Scope = 'customer' | 'owner' | 'admin'

export function MessagesWorkspace({ scope, activeId }: { scope: Scope; activeId?: string }) {
  const { state, adminData, ownerData, backend, hydrated } = useMarketplace()
  const { toast } = useToast()
  const session = state.session
  const canSwitchToOwner = scope === 'admin' && canAccessOwner(session)
  const [body, setBody] = useState('')
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null)
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const endRef = useRef<HTMLLIElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const basePath =
    scope === 'customer'
      ? '/account/messages'
      : scope === 'owner'
        ? '/owner/messages'
        : '/admin/messages'
  const reader = scope === 'customer' ? 'customer' : 'store'
  const sender = scope === 'customer' ? 'customer' : 'store'

  const scopedConversations =
    scope === 'admin'
      ? adminData.conversations
      : scope === 'owner'
        ? ownerData.conversations
        : state.conversations
  const scopedOrders =
    scope === 'admin'
      ? adminData.orders
      : scope === 'owner'
        ? ownerData.orders
        : state.orders

  const visible = useMemo(() => {
    const all = [...scopedConversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    if (scope === 'customer') {
      return session?.role === 'customer' ? all.filter((c) => c.customerId === session.id) : []
    }
    return all
  }, [scopedConversations, scope, session])

  const active = activeId ? visible.find((conversation) => conversation.id === activeId) : undefined
  const activeMessageCount = active?.messages.length ?? 0

  useEffect(() => {
    if (!hydrated || !active) return
    void backend.loadConversationMessages(active.id).catch(() => undefined)
  }, [hydrated, active?.id, backend])

  useEffect(() => {
    if (!hydrated || !active || scope === 'admin') return
    void backend.markConversationRead(active.id, reader, scope)
    // Only re-run when the open thread or its message count changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, active?.id, activeMessageCount, reader, scope])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [active?.id, activeMessageCount])

  useEffect(() => {
    setBody('')
    setAttachmentFile(null)
    setAttachmentError(null)
  }, [activeId])

  function unreadFor(conversation: Conversation) {
    if (typeof conversation.unreadCount === 'number') {
      return conversation.unreadCount
    }
    return conversation.messages.filter(
      (message) =>
        (scope === 'customer' ? message.sender === 'store' : message.sender === 'customer') &&
        !message.read,
    ).length
  }

  function handleAttachmentChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    event.target.value = ''
    if (!file) return
    const validationErr = validateMediaFile(file)
    if (validationErr) {
      setAttachmentError(validationErr)
      return
    }
    setAttachmentError(null)
    setAttachmentFile(file)
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!active || scope === 'admin' || (body.trim().length === 0 && !attachmentFile)) return
    setSending(true)
    try {
      await backend.sendMessage(active.id, body, sender, { attachmentFile, scope })
      setBody('')
      setAttachmentFile(null)
      setAttachmentError(null)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not send your message.', 'error')
    } finally {
      setSending(false)
    }
  }

  const activeOrder = active?.orderId
    ? scopedOrders.find((order) => order.id === active.orderId)
    : undefined
  const orderHref = activeOrder
    ? scope === 'customer'
      ? `/account/orders/${activeOrder.id}`
      : scope === 'owner'
        ? `/owner/orders/${activeOrder.id}`
        : `/admin/orders/${activeOrder.id}`
    : undefined

  const header = (
    <header className={cn(activeId && 'hidden lg:block')}>
      <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
        {scope === 'customer'
          ? 'Messages'
          : scope === 'admin'
            ? 'Platform oversight'
            : 'Store owner inbox'}
      </p>
      <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
        {scope === 'customer' ? 'Messages' : 'Customer messages'}
      </h1>
      <p className="mt-2 max-w-xl text-[15px] font-medium leading-relaxed text-muted-foreground">
        {scope === 'customer'
          ? 'Ask about a piece, a delivery or an offer. The store replies from the THRIFTED stall.'
          : scope === 'admin'
            ? 'Read-only oversight of customer conversations across the store. Replies are sent from the Store Owner inbox.'
            : 'Authorised store conversations with customers. Replies appear in the customer’s account.'}
      </p>
    </header>
  )

  if (!hydrated) {
    return (
      <div aria-busy="true">
        <Skeleton className="h-4 w-24 rounded-md" />
        <Skeleton className="mt-3 h-9 w-52 rounded-lg" />
        <div className="mt-6 grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    )
  }

  return (
    <div>
      {header}

      <div className="mt-5 grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <section
          aria-labelledby="conversation-list-heading"
          className={cn(
            'rounded-xl border-2 border-line/20 bg-surface p-2 lg:sticky lg:top-6',
            activeId && 'hidden lg:block',
          )}
        >
          <h2
            id="conversation-list-heading"
            className="px-2 pb-2 pt-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground"
          >
            {scope === 'customer' ? 'Conversations' : 'Inbox'} · {visible.length}
          </h2>

          {visible.length === 0 ? (
            <EmptyState
              icon={MessageCircle}
              title={scope === 'customer' ? 'No messages yet' : 'No customer messages yet'}
              description={
                scope === 'customer'
                  ? 'Start a conversation from an order and the store will reply here.'
                  : 'When a customer writes about an order or a piece, the conversation lands here.'
              }
              className="border-0 bg-transparent px-3 py-6"
              action={
                scope === 'customer' ? (
                  <Link href="/account/orders" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
                    Go to your orders
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <ul className="space-y-1">
              {visible.map((conversation) => {
                const unread = unreadFor(conversation)
                const lastMessage = conversation.messages[conversation.messages.length - 1]
                const isActive = conversation.id === activeId
                const title =
                  scope === 'customer' ? conversation.subject : conversation.customerName
                const subtitle =
                  scope === 'customer'
                    ? conversation.listingId
                      ? 'About a listed piece'
                      : 'Listing enquiry'
                    : conversation.subject
                return (
                  <li key={conversation.id}>
                    <Link
                      href={`${basePath}/${conversation.id}`}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'block rounded-lg border-2 px-3 py-2.5 transition-colors',
                        isActive
                          ? 'border-line bg-gold text-ink'
                          : 'border-transparent hover:bg-line/10',
                      )}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-extrabold">{title}</span>
                          <span
                            className={cn(
                              'block truncate text-xs font-semibold',
                              isActive ? 'text-ink/75' : 'text-muted-foreground',
                            )}
                          >
                            {subtitle}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span
                            className={cn(
                              'text-[10px] font-bold',
                              isActive ? 'text-ink/70' : 'text-muted-foreground',
                            )}
                          >
                            {formatDay(conversation.updatedAt)}
                          </span>
                          {unread > 0 && <CountBadge count={unread} tone="inverse" />}
                        </span>
                      </span>
                      {lastMessage && (
                        <span
                          className={cn(
                            'mt-1.5 block truncate text-xs font-medium',
                            isActive ? 'text-ink/80' : 'text-muted-foreground',
                          )}
                        >
                          {lastMessage.sender === 'store' ? 'THRIFTED: ' : ''}
                          {lastMessage.body}
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section
          aria-label="Conversation"
          className={cn('min-w-0', !activeId && 'hidden lg:block')}
        >
          {active ? (
            <div className="rounded-xl border-2 border-line/20 bg-surface">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-line/10 p-4">
                <div className="min-w-0">
                  <Link
                    href={basePath}
                    className="mb-2 inline-flex items-center gap-1.5 text-xs font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold lg:hidden"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    All conversations
                  </Link>
                  <h2 className="truncate font-display text-xl font-extrabold tracking-[-0.01em]">
                    {scope === 'customer' ? active.subject : active.customerName}
                  </h2>
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                    {scope === 'customer'
                      ? active.listingId
                        ? `About ${active.subject}`
                        : 'Listing enquiry'
                      : active.subject}
                    {active.orderId && orderHref ? (
                      <>
                        {' · '}
                        <Link
                          href={orderHref}
                          className="font-extrabold text-foreground underline underline-offset-4 hover:decoration-gold"
                        >
                          {active.orderId}
                        </Link>
                      </>
                    ) : null}
                  </p>
                </div>
                {scope !== 'customer' && (
                  <p className="text-xs font-semibold text-muted-foreground">
                    {active.customerName}
                  </p>
                )}
              </div>

              <ol
                className="flex max-h-[26rem] flex-col gap-3 overflow-y-auto p-4"
                aria-label="Message history"
              >
                {active.messages.map((message) => {
                  const mine = (reader === 'customer') === (message.sender === 'customer')
                  return (
                    <li key={message.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                      <div
                        className={cn(
                          'max-w-[85%] rounded-xl border-2 px-3.5 py-2.5',
                          mine
                            ? 'border-line bg-gold text-ink'
                            : 'border-line/20 bg-surface-raised text-foreground',
                        )}
                      >
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] opacity-70">
                          {message.sender === 'customer'
                            ? scope === 'customer'
                              ? 'You'
                              : active.customerName
                            : 'THRIFTED'}
                        </p>
                        {(message.attachmentKey || message.localPreviewUrl) && (
                          <div className="mt-2">
                            <SignedMessageAttachment
                              attachmentKey={message.attachmentKey ?? null}
                              conversationId={active.id}
                              localPreviewUrl={message.localPreviewUrl ?? null}
                              isSending={Boolean(message.isSending)}
                              isOwn={mine}
                            />
                          </div>
                        )}
                        {message.body && (
                          <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium leading-relaxed">
                            {message.body}
                          </p>
                        )}
                        <p className="mt-1 text-[10px] font-bold tabular-nums opacity-65">
                          {formatDateTime(message.at)}
                        </p>
                      </div>
                    </li>
                  )
                })}
                <li ref={endRef} aria-hidden="true" />
              </ol>

              {scope === 'admin' ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-line/10 p-4">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Super Admin view is read-only. The buyer and authorised store owner reply in
                    this thread.
                  </p>
                  {canSwitchToOwner && (
                    <Link
                      href={`/owner/messages/${active.id}`}
                      className={buttonStyles({ variant: 'outline', size: 'sm' })}
                    >
                      Reply as Store Owner
                    </Link>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSend} className="border-t-2 border-line/10 p-4">
                  <label
                    htmlFor={`message-body-${active.id}`}
                    className="mb-1.5 block text-sm font-extrabold"
                  >
                    {scope === 'customer' ? 'Write a message' : 'Reply to the customer'}
                  </label>
                  <textarea
                    id={`message-body-${active.id}`}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    placeholder={
                      scope === 'customer'
                        ? 'Write a message to the store…'
                        : 'Write a reply to the customer…'
                    }
                    className={textareaClass}
                  />
                  {attachmentFile && (
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border-2 border-line/20 bg-surface-raised px-3 py-2 text-xs font-semibold">
                      <span className="truncate">{attachmentFile.name}</span>
                      <button
                        type="button"
                        onClick={() => setAttachmentFile(null)}
                        aria-label="Remove attached photo"
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-line/10"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  {attachmentError && (
                    <p role="alert" className="mt-2 text-xs font-bold text-red-text">
                      {attachmentError}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleAttachmentChange}
                        className="sr-only"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={sending}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <ImagePlus className="size-4" aria-hidden="true" />
                        Attach photo
                      </Button>
                      <p className="hidden text-xs font-semibold text-muted-foreground sm:block">
                        Photos are stored privately in R2.
                      </p>
                    </div>
                    <Button
                      type="submit"
                      disabled={sending || (body.trim().length === 0 && !attachmentFile)}
                    >
                      <Send className="size-4" aria-hidden="true" />
                      {sending ? 'Sending…' : 'Send'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ) : activeId ? (
            <EmptyState
              icon={MessageCircle}
              title="Conversation not found"
              description="This conversation does not exist or does not belong to your account."
              action={
                <Link href={basePath} className={buttonStyles()}>
                  All conversations
                </Link>
              }
            />
          ) : (
            <div className="hidden min-h-64 flex-col items-center justify-center rounded-xl border-2 border-dashed border-line/30 bg-surface p-6 text-center lg:flex">
              <MessageCircle className="size-5 text-muted-foreground" aria-hidden="true" />
              <p className="mt-2 font-display text-lg font-extrabold">Pick a conversation</p>
              <p className="mt-1 max-w-xs text-sm font-medium leading-relaxed text-muted-foreground">
                Choose a thread to read the history and reply.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
