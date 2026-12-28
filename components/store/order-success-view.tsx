'use client'

import Image from 'next/image'
import Link from 'next/link'
import { Banknote, Check, CircleAlert, PackageSearch } from 'lucide-react'

import { formatDateTime, formatPrice, formatSize } from '@/lib/format'
import type { OrderStatus } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { OrderStatusBadge, PaymentBadge } from '@/components/ui-kit/badge'
import { buttonStyles } from '@/components/ui-kit/button'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { Skeleton } from '@/components/ui-kit/skeleton'

const STEP_INDEX: Record<OrderStatus, number> = {
  pending: 0,
  confirmed: 1,
  packed: 2,
  shipped: 2,
  delivered: 3,
  cancelled: -1,
}

export function OrderSuccessView({ orderId }: { orderId: string }) {
  const { state, hydrated } = useMarketplace()
  const order = state.orders.find((entry) => entry.id === orderId)

  if (!order) {
    if (!hydrated) {
      return (
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6" aria-busy="true">
          <p className="sr-only" role="status">
            Loading your order…
          </p>
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      )
    }
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <EmptyState
          icon={PackageSearch}
          title="We could not find that order"
          description="Demo orders live in this browser. If site data was cleared or the demo was reset, the order is gone — placing a new one takes a minute."
          action={
            <>
              <Link href="/shop" className={buttonStyles()}>
                Keep shopping
              </Link>
              <Link href="/account/orders" className={buttonStyles({ variant: 'outline' })}>
                Your orders
              </Link>
            </>
          }
        />
      </div>
    )
  }

  const session = state.session
  const ownsOrder = session?.role === 'customer' && session.id === order.customerId
  const firstName = order.customerName.split(' ')[0]
  const steps =
    order.fulfilment === 'pickup'
      ? ['Received', 'Confirmed', 'Ready to collect', 'Collected']
      : ['Received', 'Confirmed', 'On the way', 'Delivered']
  const currentIndex = STEP_INDEX[order.status]
  const payText =
    order.fulfilment === 'pickup'
      ? `Pay ${formatPrice(order.total)} in cash when you collect from ${order.pickupPoint}.`
      : `Pay ${formatPrice(order.total)} in cash when the rider arrives at ${order.address?.line1 ?? 'your address'}, ${order.address?.city ?? ''}.`

  return (
    <div className="mx-auto max-w-3xl px-4 pb-14 pt-8 sm:px-6">
      <div className="rounded-xl border-2 border-line bg-surface p-5 shadow-hard sm:p-7">
        <span className="inline-grid size-12 place-items-center rounded-full border-2 border-line bg-gold text-ink">
          <Check className="size-6" aria-hidden="true" />
        </span>
        <p className="mt-4 text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
          {order.status === 'cancelled' ? 'Order cancelled' : 'Order received'}
        </p>
        <h1 className="mt-1 text-balance font-display text-3xl font-extrabold leading-[1.05] tracking-[-0.025em] sm:text-4xl">
          {order.status === 'cancelled'
            ? `Order ${order.id} was cancelled.`
            : `Thanks, ${firstName} — order ${order.id} is in.`}
        </h1>

        {order.status === 'cancelled' ? (
          <p className="mt-3 flex items-start gap-2 rounded-lg border-2 border-line/20 bg-surface-raised p-3.5 text-sm font-semibold leading-relaxed">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-text" aria-hidden="true" />
            Nothing is owed — cash on delivery is only collected when an order arrives. Take a look
            at the other pieces in the stall.
          </p>
        ) : (
          <p className="mt-3 text-[15px] font-medium leading-relaxed text-muted-foreground">
            {payText} We sent the order to the stall and will message you as it moves.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          <PaymentBadge status={order.paymentStatus} />
          <span className="text-xs font-semibold text-muted-foreground">
            Placed {formatDateTime(order.createdAt)}
          </span>
        </div>

        {currentIndex >= 0 && (
          <ol className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Order progress">
            {steps.map((label, index) => {
              const done = index <= currentIndex
              return (
                <li
                  key={label}
                  aria-current={index === currentIndex ? 'step' : undefined}
                  className={
                    done
                      ? 'rounded-lg border-2 border-line bg-gold px-2.5 py-2 text-xs font-extrabold text-ink'
                      : 'rounded-lg border-2 border-line/15 px-2.5 py-2 text-xs font-bold text-muted-foreground'
                  }
                >
                  <span className="block text-[10px] font-extrabold uppercase tracking-[0.1em] opacity-70">
                    Step {index + 1}
                  </span>
                  {label}
                </li>
              )
            })}
          </ol>
        )}

        <section aria-labelledby="success-items-heading" className="mt-6">
          <h2 id="success-items-heading" className="font-display text-xl font-extrabold tracking-[-0.01em]">
            What you ordered
          </h2>
          <ul className="mt-3 space-y-3">
            {order.items.map((item) => (
              <li key={item.productId} className="flex items-start gap-3">
                <span className="relative block h-16 w-13 shrink-0 overflow-hidden rounded-md border-2 border-line/15 bg-line/5">
                  <Image src={item.image} alt="" fill sizes="52px" className="object-cover" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{item.name}</span>
                  <span className="block text-xs font-semibold text-muted-foreground">
                    {formatSize(item.size)} · {item.condition} · Qty {item.quantity}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-extrabold tabular-nums">
                  {formatPrice(item.unitPrice * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="mt-4 space-y-2 border-t-2 border-line/10 pt-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="font-semibold text-muted-foreground">Subtotal</dt>
              <dd className="font-extrabold tabular-nums">{formatPrice(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-semibold text-muted-foreground">
                {order.fulfilment === 'pickup' ? 'Pick-up' : 'Delivery'}
              </dt>
              <dd className="font-extrabold tabular-nums">
                {order.deliveryFee === 0 ? 'Free' : formatPrice(order.deliveryFee)}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-t-2 border-line/10 pt-3">
              <dt className="font-display text-lg font-extrabold">Total due in cash</dt>
              <dd className="font-display text-xl font-extrabold tabular-nums">
                {formatPrice(order.total)}
              </dd>
            </div>
          </dl>
        </section>

        <section
          aria-labelledby="success-delivery-heading"
          className="mt-6 grid gap-3 rounded-lg border-2 border-line/20 bg-surface-raised p-4 text-sm sm:grid-cols-2"
        >
          <h2 id="success-delivery-heading" className="sr-only">
            Delivery details
          </h2>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              {order.fulfilment === 'pickup' ? 'Pick-up point' : 'Delivering to'}
            </p>
            <p className="mt-1 font-bold leading-snug">
              {order.fulfilment === 'pickup' ? (
                order.pickupPoint
              ) : (
                <>
                  {order.customerName}
                  <br />
                  {order.address?.line1}
                  {order.address?.landmark ? `, ${order.address.landmark}` : ''}
                  <br />
                  {order.address?.city}, {order.address?.region}
                </>
              )}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              Contact &amp; payment
            </p>
            <p className="mt-1 font-bold leading-snug">
              {order.phone}
              <br />
              Cash on delivery
            </p>
            {order.note && (
              <p className="mt-1.5 text-xs font-medium text-muted-foreground">Note: {order.note}</p>
            )}
          </div>
        </section>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {ownsOrder ? (
            <>
              <Link
                href={`/account/orders/${order.id}`}
                className={buttonStyles({ size: 'lg', className: 'justify-center' })}
              >
                Track this order
              </Link>
              <Link
                href="/account/messages"
                className={buttonStyles({ variant: 'outline', size: 'lg', className: 'justify-center' })}
              >
                Message the store
              </Link>
            </>
          ) : (
            <>
              <Link
                href={`/sign-in?next=/account/orders/${order.id}`}
                className={buttonStyles({ size: 'lg', className: 'justify-center' })}
              >
                Sign in to track this order
              </Link>
              <Link
                href="/shop"
                className={buttonStyles({ variant: 'outline', size: 'lg', className: 'justify-center' })}
              >
                Keep shopping
              </Link>
            </>
          )}
        </div>

        <p className="mt-4 flex items-start gap-2 text-xs font-semibold leading-relaxed text-muted-foreground">
          <Banknote className="mt-0.5 size-3.5 shrink-0 text-green-text" aria-hidden="true" />
          Demo order — stored in this browser. No payment was taken and nothing will be shipped.
        </p>
      </div>
    </div>
  )
}
