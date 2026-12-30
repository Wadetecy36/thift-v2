
import { useState } from 'react'
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import {
  ArrowLeft,
  Banknote,
  MessageCircle,
  PackageSearch,
  Truck,
  User,
} from 'lucide-react'

import { ORDER_STATUS_LABELS, formatDateTime, formatPrice, formatSize } from '@/v0/lib/format'
import type { OrderStatus } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { OrderStatusBadge, PaymentBadge } from '@/v0/components/ui-kit/badge'
import { Button, buttonStyles } from '@/v0/components/ui-kit/button'
import { ConfirmDialog } from '@/v0/components/ui-kit/dialog'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { Skeleton } from '@/v0/components/ui-kit/skeleton'

type Scope = 'owner' | 'admin'

const NEXT_ADMIN: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
}

// The backend only lets an authorised seller move fulfilment through
// confirmed → processing (packed) → dispatched (shipped). Delivery, cash
// collection and cancellation are admin-only transitions.
const NEXT_OWNER: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed'],
  confirmed: ['packed'],
  packed: ['shipped'],
  shipped: [],
  delivered: [],
  cancelled: [],
}

export function StaffOrderDetail({ scope, orderId }: { scope: Scope; orderId: string }) {
  const { state, adminData, ownerData, backend, hydrated } = useMarketplace()
  const { toast } = useToast()
  const [busy, setBusy] = useState<OrderStatus | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)

  const scoped = scope === 'admin' ? adminData : ownerData
  const basePath = scope === 'admin' ? '/admin/orders' : '/owner/orders'
  const messagesBase = scope === 'admin' ? '/admin/messages' : '/owner/messages'
  const order = scoped.orders.find((entry) => entry.id === orderId)

  if (!order) {
    if (!hydrated) {
      return (
        <div aria-busy="true" className="space-y-4">
          <p className="sr-only" role="status">
            Loading order…
          </p>
          <Skeleton className="h-8 w-48 rounded-lg" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      )
    }
    return (
      <div>
        <Link
          href={basePath}
          className="inline-flex items-center gap-1.5 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          All orders
        </Link>
        <EmptyState
          icon={PackageSearch}
          title="That order does not exist"
          description="It may belong to another store or the account no longer has access. Head back to the order list to find the rest."
          className="mt-5"
          action={
            <Link href={basePath} className={buttonStyles()}>
              Back to orders
            </Link>
          }
        />
      </div>
    )
  }

  const customer = state.customers.find((entry) => entry.id === order.customerId)
  const conversation =
    scoped.conversations.find((entry) => entry.orderId === order.id) ??
    scoped.conversations.find((entry) => entry.customerId === order.customerId)
  const nextStatuses = (scope === 'admin' ? NEXT_ADMIN : NEXT_OWNER)[order.status] ?? []
  const closed = nextStatuses.length === 0
  const orderLabel = order.reference || order.id

  function actionLabel(next: OrderStatus) {
    switch (next) {
      case 'confirmed':
        return 'Confirm order'
      case 'packed':
        return 'Mark as packed'
      case 'shipped':
        return 'Hand to rider — on the way'
      case 'delivered':
        return 'Mark as delivered'
      case 'cancelled':
        return 'Cancel order'
      default:
        return ORDER_STATUS_LABELS[next]
    }
  }

  async function updateStatus(next: OrderStatus) {
    if (!order) return
    setBusy(next)
    try {
      await backend.updateOrderStatus(order.id, next, scope)
      const copy: Record<OrderStatus, string> = {
        pending: `Order ${orderLabel} received`,
        confirmed: `Order ${orderLabel} confirmed — customer notified`,
        packed: `Order ${orderLabel} packed — customer notified`,
        shipped: `Order ${orderLabel} is on the way — customer notified`,
        delivered: `Order ${orderLabel} delivered — cash collected, payment marked paid on delivery`,
        cancelled: `Order ${orderLabel} cancelled — stock returned and customer notified`,
      }
      toast(copy[next])
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not update this order.', 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <Link
        href={basePath}
        className="inline-flex items-center gap-1.5 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All orders
      </Link>

      <header className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
            Order
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
            {orderLabel}
          </h1>
          <p className="mt-1.5 text-sm font-semibold text-muted-foreground">
            Placed {formatDateTime(order.createdAt)} by {order.customerName}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentBadge status={order.paymentStatus} />
        </div>
      </header>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        <div className="space-y-5">
          <section
            aria-labelledby="staff-order-items-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <h2
              id="staff-order-items-heading"
              className="font-display text-xl font-extrabold tracking-[-0.01em]"
            >
              Pieces &amp; total
            </h2>
            <ul className="mt-3 space-y-3">
              {order.items.map((item) => (
                <li key={item.productId} className="flex items-start gap-3">
                  <span className="relative block h-16 w-13 shrink-0 overflow-hidden rounded-md border-2 border-line/15 bg-line/5">
                    <Image src={item.image} alt="" fill sizes="52px" className="object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold leading-snug">{item.name}</p>
                    <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                      {item.brand} · {formatSize(item.size)} · {item.condition} · Qty {item.quantity}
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
                <dt className="font-display text-lg font-extrabold">Total (cash on delivery)</dt>
                <dd className="font-display text-xl font-extrabold tabular-nums">
                  {formatPrice(order.total)}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="staff-order-timeline-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <h2
              id="staff-order-timeline-heading"
              className="font-display text-xl font-extrabold tracking-[-0.01em]"
            >
              History
            </h2>
            <ol className="mt-4">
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
                      <p className="text-sm font-extrabold">{ORDER_STATUS_LABELS[event.status]}</p>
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
            aria-labelledby="staff-order-actions-heading"
            className="rounded-xl border-2 border-line bg-surface p-4 shadow-hard-sm"
          >
            <h2
              id="staff-order-actions-heading"
              className="font-display text-xl font-extrabold tracking-[-0.01em]"
            >
              Fulfilment
            </h2>
            {closed ? (
              <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">
                {order.status === 'delivered'
                  ? 'This order is closed as delivered. Cash was collected on delivery and the payment status is paid on delivery.'
                  : order.status === 'cancelled'
                    ? 'This order is closed as cancelled. Nothing is owed and any stock was returned to inventory.'
                    : scope === 'owner'
                      ? 'The store owner steps are complete. Delivery hand-over and any cancellation are handled by THRIFTED admin.'
                      : 'This order has no further fulfilment steps.'}
              </p>
            ) : (
              <>
                <div className="mt-3 space-y-2">
                  {nextStatuses.map((next) => {
                    const variant =
                      next === 'delivered' ? 'green' : next === 'cancelled' ? 'outline' : 'primary'
                    return (
                      <Button
                        key={next}
                        variant={variant}
                        size="lg"
                        className={
                          next === 'cancelled'
                            ? 'w-full text-red-text'
                            : 'w-full'
                        }
                        disabled={busy !== null}
                        onClick={() => {
                          if (next === 'cancelled') setCancelOpen(true)
                          else void updateStatus(next)
                        }}
                      >
                        {busy === next ? 'Updating…' : actionLabel(next)}
                      </Button>
                    )
                  })}
                </div>
                <p className="mt-3 text-xs font-medium leading-relaxed text-muted-foreground">
                  Each step updates the customer’s order timeline and sends them a notification.
                  {scope === 'admin'
                    ? ' Flow: confirm → pack → hand to rider → delivered.'
                    : ' Store owner flow: confirm → pack → hand to rider. Delivery and cancellation are admin-only.'}
                </p>
              </>
            )}
          </section>

          <section
            aria-labelledby="staff-order-customer-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4"
          >
            <h2
              id="staff-order-customer-heading"
              className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground"
            >
              <User className="size-3.5" aria-hidden="true" />
              Customer &amp; delivery
            </h2>
            <p className="mt-2 text-sm font-extrabold">
              {order.customerName}
            </p>
            <p className="mt-0.5 text-sm font-medium text-muted-foreground">{order.phone}</p>
            {customer && (
              <p className="break-words text-sm font-medium text-muted-foreground">{customer.email}</p>
            )}
            <div className="mt-3 flex items-start gap-2 rounded-lg border-2 border-line/15 bg-surface-raised p-3">
              <Truck className="mt-0.5 size-4 shrink-0 text-green-text" aria-hidden="true" />
              <p className="text-sm font-semibold leading-relaxed">
                {order.address?.line1}
                {order.address?.landmark ? `, ${order.address.landmark}` : ''}
                <br />
                {order.address?.city}
                {order.address?.region ? `, ${order.address.region}` : ''}
              </p>
            </div>
            {order.note && (
              <p className="mt-2 text-xs font-medium leading-relaxed text-muted-foreground">
                Customer note: {order.note}
              </p>
            )}

            <div className="mt-3 border-t-2 border-line/10 pt-3">
              {conversation ? (
                <Link
                  href={`${messagesBase}/${conversation.id}`}
                  className={buttonStyles({ variant: 'outline', size: 'sm' })}
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  Open conversation
                </Link>
              ) : (
                <p className="text-xs font-medium leading-relaxed text-muted-foreground">
                  No conversation yet. The customer can start one from their order page and it
                  will appear in your inbox.
                </p>
              )}
            </div>
          </section>

          <section
            aria-labelledby="staff-order-payment-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4"
          >
            <h2
              id="staff-order-payment-heading"
              className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground"
            >
              <Banknote className="size-3.5" aria-hidden="true" />
              Payment (cash on delivery)
            </h2>
            <div className="mt-2">
              <PaymentBadge status={order.paymentStatus} />
            </div>
            <p className="mt-2 text-xs font-medium leading-relaxed text-muted-foreground">
              Collect {formatPrice(order.total)} in cash at hand-over. Payment status flips to
              “Paid on delivery” automatically when you mark the order delivered — it is never
              mixed with fulfilment status.
            </p>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Cancel order ${orderLabel}?`}
        description="The customer is notified, any stock is returned to inventory, and nothing is owed. Cancelling cannot be undone."
        confirmLabel="Cancel order"
        cancelLabel="Keep the order"
        onConfirm={() => {
          void updateStatus('cancelled')
        }}
      />
    </div>
  )
}
