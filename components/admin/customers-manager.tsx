'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Search, Users } from 'lucide-react'

import { cn } from '@/lib/utils'
import { formatDate, formatPrice } from '@/lib/format'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { Pill } from '@/components/ui-kit/badge'
import { Button, buttonStyles } from '@/components/ui-kit/button'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { SelectShell, inputClass, selectClass } from '@/components/ui-kit/field'
import { PageHeading } from '@/components/dashboard/page-heading'

type StatusFilter = 'all' | 'active' | 'suspended'

export function CustomersManager() {
  const { state } = useMarketplace()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')

  const customers = useMemo(() => {
    return state.customers.map((customer) => {
      const orders = state.orders.filter((order) => order.customerId === customer.id)
      const spent = orders
        .filter((order) => order.status !== 'cancelled')
        .reduce((sum, order) => sum + order.total, 0)
      return { customer, orderCount: orders.length, spent }
    })
  }, [state.customers, state.orders])

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return customers
      .filter(({ customer }) => {
        if (status !== 'all' && customer.status !== status) return false
        if (tokens.length === 0) return true
        const haystack = [customer.name, customer.email, customer.phone, customer.city, customer.region]
          .join(' ')
          .toLowerCase()
        return tokens.every((token) => haystack.includes(token))
      })
      .sort((a, b) => a.customer.name.localeCompare(b.customer.name))
  }, [customers, query, status])

  const hasFilters = query.trim() !== '' || status !== 'all'
  const activeCount = state.customers.filter((customer) => customer.status === 'active').length

  return (
    <div>
      <PageHeading
        eyebrow="Customer management"
        title="Customers"
        description="Every customer account, their order history and total spend. Open a customer to see their profile, orders and offers, or to suspend/reactivate the account."
      />

      <div className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="customers-search" className="sr-only">
            Search customers
          </label>
          <input
            id="customers-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, email, phone or city…"
            className={`${inputClass} pl-9`}
          />
        </div>
        <SelectShell>
          <label htmlFor="customers-status" className="sr-only">
            Filter by account status
          </label>
          <select
            id="customers-status"
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
            className={selectClass}
          >
            <option value="all">All accounts ({state.customers.length})</option>
            <option value="active">Active ({activeCount})</option>
            <option value="suspended">Suspended ({state.customers.length - activeCount})</option>
          </select>
        </SelectShell>
      </div>

      <p aria-live="polite" className="mt-4 text-sm font-semibold text-muted-foreground">
        Showing {filtered.length} of {state.customers.length} customers
        {hasFilters ? ' (filtered)' : ''}
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers match those filters"
          description="Try another account status or search term."
          className="mt-4"
          action={
            <Button
              variant="outline"
              onClick={() => {
                setQuery('')
                setStatus('all')
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="mt-4 hidden overflow-x-auto rounded-xl border-2 border-line/20 bg-surface md:block">
            <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
              <caption className="sr-only">Customer directory</caption>
              <thead className="border-b-2 border-line/15 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-extrabold">Customer</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Phone</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Location</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Joined</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Orders</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Spend</th>
                  <th scope="col" className="px-3 py-3 font-extrabold">Status</th>
                  <th scope="col" className="px-4 py-3 text-right font-extrabold">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-line/10">
                {filtered.map(({ customer, orderCount, spent }) => (
                  <tr key={customer.id}>
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/customers/${customer.id}`}
                        className="block font-bold hover:underline"
                      >
                        {customer.name}
                      </Link>
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {customer.email}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-semibold">{customer.phone}</td>
                    <td className="px-3 py-3 font-semibold">
                      {customer.city}, {customer.region}
                    </td>
                    <td className="px-3 py-3 font-semibold">{formatDate(customer.joinedAt)}</td>
                    <td className="px-3 py-3 font-semibold tabular-nums">{orderCount}</td>
                    <td className="px-3 py-3 font-extrabold tabular-nums">{formatPrice(spent)}</td>
                    <td className="px-3 py-3">
                      <Pill
                        className={cn(
                          'uppercase tracking-[0.06em]',
                          customer.status === 'active'
                            ? 'border-line bg-green text-green-foreground'
                            : 'border-line bg-red text-red-foreground',
                        )}
                      >
                        {customer.status}
                      </Pill>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/customers/${customer.id}`}
                        aria-label={`Open customer ${customer.name}`}
                        className="inline-flex size-9 items-center justify-center rounded-md border-2 border-line bg-surface transition-colors hover:bg-gold hover:text-ink"
                      >
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="mt-4 space-y-3 md:hidden">
            {filtered.map(({ customer, orderCount, spent }) => (
              <li
                key={customer.id}
                className="rounded-xl border-2 border-line/20 bg-surface p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-display text-lg font-extrabold leading-tight">
                      {customer.name}
                    </p>
                    <p className="truncate text-xs font-semibold text-muted-foreground">
                      {customer.email}
                    </p>
                  </div>
                  <Pill
                    className={cn(
                      'shrink-0 uppercase tracking-[0.06em]',
                      customer.status === 'active'
                        ? 'border-line bg-green text-green-foreground'
                        : 'border-line bg-red text-red-foreground',
                    )}
                  >
                    {customer.status}
                  </Pill>
                </div>
                <p className="mt-2 text-sm font-semibold text-muted-foreground">
                  {customer.phone} · {customer.city}
                </p>
                <div className="mt-3 flex items-center justify-between gap-2 border-t-2 border-line/10 pt-3">
                  <span className="text-xs font-semibold text-muted-foreground">
                    {orderCount} {orderCount === 1 ? 'order' : 'orders'} ·{' '}
                    <strong className="text-foreground">{formatPrice(spent)}</strong>
                  </span>
                  <Link
                    href={`/admin/customers/${customer.id}`}
                    className={buttonStyles({ variant: 'outline', size: 'sm' })}
                  >
                    Open
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-5 text-xs font-semibold text-muted-foreground">
        Demo customers — the directory shows the sample customer records in this browser. Spending
        excludes cancelled orders and counts cash-on-delivery totals; production reads from Supabase
        customer profiles.
      </p>
    </div>
  )
}
