
import { useState, type FormEvent } from 'react'
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import { useRouter } from '@/v0/shims/navigation'
import { ArrowLeft, Banknote, MessageCircle, PackageSearch, Truck } from 'lucide-react'

import { ORDER_STATUS_LABELS, formatDateTime, formatPrice, formatSize } from '@/v0/lib/format'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { OrderStatusBadge, PaymentBadge } from '@/v0/components/ui-kit/badge'
import { Button, buttonStyles } from '@/v0/components/ui-kit/button'
import { Modal } from '@/v0/components/ui-kit/dialog'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { Field, textareaClass } from '@/v0/components/ui-kit/field'
import { Skeleton } from '@/v0/components/ui-kit/skeleton'

export function OrderDetailView({ orderId }: { orderId: string }) {
  const { state, backend, hydrated } = useMarketplace()
  const { toast } = useToast()
  const router = useRouter()
  const [messageOpen, setMessageOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [messageError, setMessageError] = useState<string | undefined>(undefined)
  const [sending, setSending] = useState(false)

  const session = state.session
  const order = state.orders.find((entry) => entry.id === orderId)
  const ownsOrder =
    Boolean(order) && session?.role === 'customer' && order?.customerId === session.id

  if (!order || !ownsOrder) {
    if (!hydrated) {
      return (
        <div aria-busy="true" className="space-y-3">
          <p className="sr-only" role="status">
            Loading your order…
          </p>
          <Skeleton className="h-8 w-48 rounded-lg" />
          <Skeleton className="h-56 w-full rounded-xl" />
        </div>
      )
    }
    return (
      <EmptyState
        icon={PackageSearch}
        title="We could not find that order"
        description="It may belong to another account. Your own orders are always listed under Orders."
        action={
          <Link href="/account/orders" className={buttonStyles()}>
            Back to your orders
          </Link>
        }
      />
    )
  }

  // Conversations are anchored to a listing. Use the first item in the order
  // that still resolves to a seller so the thread can be opened securely.
  const messageTarget =
    order.items.find((item) => item.productId && item.sellerId) ??
    order.items.find((item) => item.productId)

  const existingThread = messageTarget
    ? state.conversations.find(
        (conversation) =>
          conversation.customerId === order.customerId &&
          conversation.listingId === messageTarget.productId,
      )
    : undefined

  async function handleStartConversation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!messageTarget) {
      setMessageError('This order has no piece to start a conversation about.')
      return
    }
    if (message.trim().length < 2) {
      setMessageError('Write a short message about this piece.')
      return
    }
    setMessageError(undefined)
    setSending(true)
    try {
      const conversation = await backend.openListingConversation(
        messageTarget.productId,
        messageTarget.sellerId,
      )
      await backend.sendMessage(conversation.id, message.trim(), 'customer')
      toast('Message sent to the store')
      setMessageOpen(false)
      setMessage('')
      router.push(`/account/messages/${conversation.id}`)
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Could not send your message.'
      setMessageError(text)
      toast(text, 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div>
      <Link
        href="/account/orders"
        className="inline-flex items-center gap-1.5 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All orders
      </Link>

      <header className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
            Order details
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
            {order.reference || order.id}
          </h1>
          <p className="mt-1.5 text-sm font-semibold text-muted-foreground">
            Placed {formatDateTime(order.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentBadge status={order.paymentStatus} />
        </div>
      </header>

      {order.status === 'cancelled' && (
        <p className="mt-4 rounded-lg border-2 border-line/20 bg-surface-raised p-3.5 text-sm font-semibold leading-relaxed">
          This order was cancelled before dispatch. Nothing is owed — cash on delivery is only
          collected when an order is handed over.
        </p>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-5">
          <section
            aria-labelledby="order-items-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <h2 id="order-items-heading" className="font-display text-xl font-extrabold tracking-[-0.01em]">
              Pieces in this order
            </h2>
            <ul className="mt-3 space-y-3">
              {order.items.map((item) => (
                <li key={item.productId} className="flex items-start gap-3">
                  <Link
                    href={`/product/${item.productId}`}
                    className="relative block h-20 w-16 shrink-0 overflow-hidden rounded-md border-2 border-line/15 bg-line/5"
                    aria-label={`View ${item.name}`}
                  >
                    <Image src={item.image} alt="" fill sizes="64px" className="object-cover" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
                      {item.brand}
                    </p>
                    <p className="mt-0.5 text-sm font-bold leading-snug">
                      <Link href={`/product/${item.productId}`} className="hover:underline">
                        {item.name}
                      </Link>
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                      {formatSize(item.size)} · {item.condition} · Qty {item.quantity}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-extrabold tabular-nums">
                    {formatPrice(item.unitPrice * item.quantity)}
                  </p>
                </li>
              ))}
            </ul>

            <dl className="mt-4 space-y-2 border-t-2 border-line/10 pt-4 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="font-semibold text-muted-foreground">Subtotal</dt>
                <dd className="font-extrabold tabular-nums">{formatPrice(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="font-semibold text-muted-foreground">Delivery</dt>
                <dd className="font-extrabold tabular-nums">
                  {order.deliveryFee === 0 ? 'Free' : formatPrice(order.deliveryFee)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-t-2 border-line/10 pt-3">
                <dt className="font-display text-lg font-extrabold">Total</dt>
                <dd className="font-display text-xl font-extrabold tabular-nums">
                  {formatPrice(order.total)}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="order-timeline-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <h2 id="order-timeline-heading" className="font-display text-xl font-extrabold tracking-[-0.01em]">
              Order timeline
            </h2>
            <ol className="mt-4 space-y-0">
              {order.timeline.map((event, index) => {
                const last = index === order.timeline.length - 1
                return (
                  <li key={`${event.status}-${event.at}`} className="flex gap-3">
                    <span className="flex flex-col items-center">
                      <span
                        className={
                          last
                            ? 'mt-1 size-3 rounded-full border-2 border-line bg-gold'
                            : 'mt-1 size-3 rounded-full border-2 border-line/40 bg-line/20'
                        }
                        aria-hidden="true"
                      />
                      {!last && <span className="w-0.5 flex-1 bg-line/20" aria-hidden="true" />}
                    </span>
                    <div className={last ? 'pb-0' : 'pb-5'}>
                      <p className="text-sm font-extrabold">
                        {ORDER_STATUS_LABELS[event.status]}
                        {last && (
                          <span className="ml-2 text-[10px] font-extrabold uppercase tracking-[0.1em] text-green-text">
                            Latest
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                        {formatDateTime(event.at)}
                      </p>
                      {event.note && (
                        <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
                          {event.note}
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>
        </div>

        <div className="space-y-4">
          <section
            aria-labelledby="order-delivery-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4"
          >
            <h2 id="order-delivery-heading" className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              <Truck className="size-3.5" aria-hidden="true" />
              Delivery details
            </h2>
            <p className="mt-2 text-sm font-bold leading-relaxed">
              {order.customerName}
              <br />
              {order.address?.line1}
              {order.address?.landmark ? `, ${order.address.landmark}` : ''}
              <br />
              {order.address?.city}
              {order.address?.region ? `, ${order.address.region}` : ''}
            </p>
            <p className="mt-1 text-sm font-medium text-muted-foreground">Phone: {order.phone}</p>
            {order.note && (
              <p className="mt-2 rounded-md border-2 border-line/15 bg-surface-raised p-2.5 text-xs font-medium leading-relaxed text-muted-foreground">
                Note: {order.note}
              </p>
            )}
          </section>

          <section
            aria-labelledby="order-payment-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4"
          >
            <h2 id="order-payment-heading" className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              <Banknote className="size-3.5" aria-hidden="true" />
              Payment
            </h2>
            <p className="mt-2 text-sm font-extrabold">Cash on delivery</p>
            <div className="mt-2">
              <PaymentBadge status={order.paymentStatus} />
            </div>
            <p className="mt-2 text-xs font-medium leading-relaxed text-muted-foreground">
              Pay {formatPrice(order.total)} in cash when your order is handed over. No online
              payment is taken.
            </p>
          </section>

          <section
            aria-labelledby="order-messages-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4"
          >
            <h2 id="order-messages-heading" className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              <MessageCircle className="size-3.5" aria-hidden="true" />
              Questions about this piece?
            </h2>
            {existingThread ? (
              <>
                <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">
                  You already have a conversation with the store about this piece.
                </p>
                <Link
                  href={`/account/messages/${existingThread.id}`}
                  className={buttonStyles({ variant: 'outline', size: 'sm', className: 'mt-3' })}
                >
                  Open conversation
                </Link>
              </>
            ) : (
              <>
                <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">
                  Message the store directly about the piece in this order.
                </p>
                {messageTarget ? (
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => setMessageOpen(true)}>
                    Message the store
                  </Button>
                ) : (
                  <p className="mt-2 text-xs font-semibold text-muted-foreground">
                    The pieces in this order are no longer listed, so a new conversation cannot be started.
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      <Modal
        open={messageOpen}
        onOpenChange={(open) => {
          setMessageOpen(open)
          if (!open) {
            setMessage('')
            setMessageError(undefined)
          }
        }}
        title="Message the store"
        description={`The store replies from your Messages page. This conversation is linked to ${messageTarget?.name ?? 'the piece in this order'}.`}
        size="sm"
      >
        <form onSubmit={handleStartConversation} noValidate>
          <Field label="Your message" htmlFor="order-message" error={messageError} errorId="order-message-error">
            <textarea
              id="order-message"
              value={message}
              onChange={(event) => {
                setMessage(event.target.value)
                setMessageError(undefined)
              }}
              placeholder="e.g. Can this be delivered before noon on Monday?"
              aria-invalid={Boolean(messageError)}
              aria-describedby={messageError ? 'order-message-error' : undefined}
              className={textareaClass}
            />
          </Field>
          <Button type="submit" size="lg" className="mt-4 w-full" disabled={sending}>
            {sending ? 'Sending…' : 'Send message'}
          </Button>
        </form>
      </Modal>
    </div>
  )
}
