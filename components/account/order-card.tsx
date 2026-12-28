import Image from 'next/image'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { formatDate, formatPrice, pluralize } from '@/lib/format'
import type { Order } from '@/lib/types'
import { OrderStatusBadge, PaymentBadge } from '@/components/ui-kit/badge'

export function OrderCard({ order, href }: { order: Order; href?: string }) {
  const detailHref = href ?? `/account/orders/${order.id}`
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <article className="rounded-xl border-2 border-line/20 bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-display text-lg font-extrabold tracking-[-0.01em]">{order.id}</p>
          <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
            Placed {formatDate(order.createdAt)} · {count} {pluralize(count, 'piece')} ·{' '}
            {order.fulfilment === 'pickup' ? 'Pick-up' : 'Delivery'}
          </p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <ul className="flex shrink-0 gap-1.5" aria-hidden="true">
          {order.items.slice(0, 3).map((item) => (
            <li
              key={item.productId}
              className="relative h-14 w-11 overflow-hidden rounded-md border-2 border-line/15 bg-line/5"
            >
              <Image src={item.image} alt="" fill sizes="44px" className="object-cover" />
            </li>
          ))}
        </ul>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-muted-foreground">
          {order.items.map((item) => item.name).join(', ')}
        </p>
        <p className="font-display text-xl font-extrabold tabular-nums">
          {formatPrice(order.total)}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t-2 border-line/10 pt-3">
        <PaymentBadge status={order.paymentStatus} />
        <Link
          href={detailHref}
          className="inline-flex items-center gap-1 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
        >
          View order
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  )
}
