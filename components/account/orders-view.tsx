'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Package } from 'lucide-react'

import { cn } from '@/lib/utils'
import { ORDER_STATUS_LABELS } from '@/lib/format'
import type { OrderStatus } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { buttonStyles } from '@/components/ui-kit/button'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { OrderCard } from './order-card'

const FILTERS: (OrderStatus | 'all')[] = [
  'all',
  'pending',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
]

export function OrdersView() {
  const { state } = useMarketplace()
  const session = state.session
  const [filter, setFilter] = useState<OrderStatus | 'all'>('all')

  const orders = useMemo(
    () =>
      state.orders
        .filter((order) => session?.role === 'customer' && order.customerId === session.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.orders, session],
  )

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: orders.length }
    for (const status of FILTERS) {
      if (status === 'all') continue
      result[status] = orders.filter((order) => order.status === status).length
    }
    return result
  }, [orders])

  const filtered = filter === 'all' ? orders : orders.filter((order) => order.status === filter)

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
            Your orders
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
            Orders
          </h1>
          <p className="mt-2 text-[15px] font-medium leading-relaxed text-muted-foreground">
            Follow every piece from the stall to your door — or to your pick-up point.
          </p>
        </div>
        <Link href="/shop" className={buttonStyles({ variant: 'outline', size: 'md' })}>
          Shop new arrivals
        </Link>
      </header>

      {orders.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No orders yet"
          description="When you place an order, you will be able to follow it here — confirmation, packing, delivery and cash on delivery."
          className="mt-6"
          action={
            <Link href="/shop" className={buttonStyles()}>
              Browse the stall
            </Link>
          }
        />
      ) : (
        <>
          <div
            className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0"
            role="group"
            aria-label="Filter orders by status"
          >
            {FILTERS.map((status) => {
              const count = counts[status] ?? 0
              const active = filter === status
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={active}
                  disabled={status !== 'all' && count === 0}
                  onClick={() => setFilter(status)}
                  className={cn(
                    'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border-2 px-3.5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                    active
                      ? 'border-line bg-inverse text-inverse-foreground'
                      : 'border-line bg-surface text-foreground hover:bg-gold hover:text-ink',
                  )}
                >
                  {status === 'all' ? 'All orders' : ORDER_STATUS_LABELS[status as OrderStatus]}
                  <span
                    className={cn(
                      'text-xs font-extrabold tabular-nums',
                      active ? 'text-gold' : 'text-muted-foreground',
                    )}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          <p aria-live="polite" className="mt-4 text-sm font-semibold text-muted-foreground">
            Showing {filtered.length} of {orders.length} {orders.length === 1 ? 'order' : 'orders'}
          </p>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No orders with that status"
              description="Try another status to see the rest of your order history."
              className="mt-4"
              action={
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={buttonStyles({ variant: 'outline' })}
                >
                  Show all orders
                </button>
              }
            />
          ) : (
            <ul className="mt-3 space-y-3">
              {filtered.map((order) => (
                <li key={order.id}>
                  <OrderCard order={order} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
