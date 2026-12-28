'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, PackageSearch, Search } from 'lucide-react'

import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  formatDate,
  formatPrice,
} from '@/lib/format'
import type { OrderStatus, PaymentStatus } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { OrderStatusBadge, PaymentBadge } from '@/components/ui-kit/badge'
import { Button, buttonStyles } from '@/components/ui-kit/button'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { SelectShell, inputClass, selectClass } from '@/components/ui-kit/field'
import { PageHeading } from './page-heading'

const STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
]
const PAYMENTS: PaymentStatus[] = ['unpaid', 'paid_on_delivery']

export function OrdersManager({ scope }: { scope: 'owner' | 'admin' }) {
  const { state } = useMarketplace()
  const basePath = scope === 'admin' ? '/admin/orders' : '/owner/orders'

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<OrderStatus | 'all'>('all')
  const [payment, setPayment] = useState<PaymentStatus | 'all'>('all')

  const orders = useMemo(
    () => [...state.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.orders],
  )

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return orders.filter((order) => {
      if (status !== 'all' && order.status !== status) return false
      if (payment !== 'all' && order.paymentStatus !== payment) return false
      if (tokens.length === 0) return true
      const haystack = [
        order.id,
        order.customerName,
        order.phone,
        ...order.items.map((item) => item.name),
      ]
        .join(' ')
        .toLowerCase()
      return tokens.every((token) => haystack.includes(token))
    })
  }, [orders, query, status, payment])

  const hasFilters = query.trim() !== '' || status !== 'all' || payment !== 'all'

  function clearFilters() {
    setQuery('')
    setStatus('all')
    setPayment('all')
  }

  return (
    <div>
      <PageHeading
        eyebrow={scope === 'admin' ? 'Order management' : 'Orders'}
        title={scope === 'admin' ? 'All orders' : 'Orders'}
        description={
          scope === 'admin'
            ? 'Search, filter and open any order. Fulfilment status and cash-on-delivery payment status are tracked separately.'
            : 'Every order across the store. Open one to confirm it, pack it, hand it to the rider and record the cash collected on delivery.'
        }
      />

      <div className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_13rem]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="orders-search" className="sr-only">
            Search orders
          </label>
          <input
            id="orders-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search order number, customer, phone or piece…"
            className={`${inputClass} pl-9`}
          />
        </div>
        <SelectShell>
          <label htmlFor="orders-status" className="sr-only">
            Filter by fulfilment status
          </label>
          <select
            id="orders-status"
            value={status}
            onChange={(event) => setStatus(event.target.value as OrderStatus | 'all')}
            className={selectClass}
          >
            <option value="all">All fulfilments</option>
            {STATUSES.map((item) => (
              <option key={item} value={item}>
                {ORDER_STATUS_LABELS[item]}
              </option>
            ))}
          </select>
        </SelectShell>
        <SelectShell>
          <label htmlFor="orders-payment" className="sr-only">
            Filter by payment status
          </label>
          <select
            id="orders-payment"
            value={payment}
            onChange={(event) => setPayment(event.target.value as PaymentStatus | 'all')}
            className={selectClass}
          >
            <option value="all">All payments</option>
            {PAYMENTS.map((item) => (
              <option key={item} value={item}>
                {PAYMENT_STATUS_LABELS[item]}
              </option>
            ))}
          </select>
        </SelectShell>
      </div>

      <p aria-live="polite" className="mt-4 text-sm font-semibold text-muted-foreground">
        Showing {filtered.length} of {orders.length} orders{hasFilters ? ' (filtered)' : ''}
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title={orders.length === 0 ? 'No orders yet' : 'No orders match those filters'}
          description={
            orders.length === 0
              ? 'When a customer checks out, the order lands here with the address, items and cash-on-delivery total.'
              : 'Try another status, payment state or search term.'
          }
          className="mt-4"
          action={
            hasFilters ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="mt-4 hidden overflow-x-auto rounded-xl border-2 border-line/20 bg-surface md:block">
            <table className="w-full min-w-[58rem] border-collapse text-left text-sm">
              <caption className="sr-only">Orders</caption>
              <thead className="border-b-2 border-line/15 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-extrabold">Order</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Customer</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Pieces</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Fulfilment</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Total</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Payment</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Status</th>
                  <th scope="col" className="px-4 py-3 text-right font-extrabold">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-line/10">
                {filtered.map((order) => {
                  const pieces = order.items.reduce((sum, item) => sum + item.quantity, 0)
                  return (
                    <tr key={order.id}>
                      <td className="px-4 py-3">
                        <Link href={`${basePath}/${order.id}`} className="font-display font-extrabold hover:underline">
                          {order.id}
                        </Link>
                        <span className="block text-xs font-semibold text-muted-foreground">
                          {formatDate(order.createdAt)}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="block font-bold">{order.customerName}</span>
                        <span className="block text-xs font-semibold text-muted-foreground">
                          {order.phone}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="block max-w-44 truncate font-semibold">
                          {order.items[0]?.name ?? '—'}
                        </span>
                        <span className="block text-xs font-semibold text-muted-foreground">
                          {pieces} {pieces === 1 ? 'piece' : 'pieces'}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="block font-semibold">
                          {order.fulfilment === 'pickup' ? 'Pick-up' : 'Delivery'}
                        </span>
                        <span className="block max-w-36 truncate text-xs font-semibold text-muted-foreground">
                          {order.fulfilment === 'pickup'
                            ? order.pickupPoint
                            : `${order.address?.city ?? ''}, ${order.address?.region ?? ''}`}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-extrabold tabular-nums">
                        {formatPrice(order.total)}
                      </td>
                      <td className="px-3 py-3">
                        <PaymentBadge status={order.paymentStatus} />
                      </td>
                      <td className="px-3 py-3">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`${basePath}/${order.id}`}
                          aria-label={`Open order ${order.id}`}
                          className="inline-flex size-9 items-center justify-center rounded-md border-2 border-line bg-surface transition-colors hover:bg-gold hover:text-ink"
                        >
                          <ChevronRight className="size-4" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <ul className="mt-4 space-y-3 md:hidden">
            {filtered.map((order) => {
              const pieces = order.items.reduce((sum, item) => sum + item.quantity, 0)
              return (
                <li key={order.id} className="rounded-xl border-2 border-line/20 bg-surface p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-lg font-extrabold tracking-[-0.01em]">
                        {order.id}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                        {formatDate(order.createdAt)} · {order.customerName}
                      </p>
                    </div>
                    <OrderStatusBadge status={order.status} />
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-muted-foreground">
                    {order.items.map((item) => item.name).join(', ')}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <PaymentBadge status={order.paymentStatus} />
                    <span className="font-display text-xl font-extrabold tabular-nums">
                      {formatPrice(order.total)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t-2 border-line/10 pt-3">
                    <span className="text-xs font-semibold text-muted-foreground">
                      {pieces} {pieces === 1 ? 'piece' : 'pieces'} ·{' '}
                      {order.fulfilment === 'pickup' ? 'Pick-up' : 'Delivery'}
                    </span>
                    <Link
                      href={`${basePath}/${order.id}`}
                      className={buttonStyles({ variant: 'outline', size: 'sm' })}
                    >
                      Open order
                      <ChevronRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}

      <p className="mt-5 text-xs font-semibold text-muted-foreground">
        Demo orders — status changes update the customer’s order timeline and notifications in this
        browser. Cash on delivery stays “Unpaid” until the order is marked delivered.
      </p>
    </div>
  )
}
