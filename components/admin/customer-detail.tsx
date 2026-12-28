'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Ban, CircleCheck, MapPin, Tag, Users } from 'lucide-react'

import { cn } from '@/lib/utils'
import { formatDate, formatPrice, initials } from '@/lib/format'
import type { Customer } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { OfferStatusBadge, Pill } from '@/components/ui-kit/badge'
import { Button, buttonStyles } from '@/components/ui-kit/button'
import { ConfirmDialog } from '@/components/ui-kit/dialog'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { Skeleton } from '@/components/ui-kit/skeleton'
import { OrderCard } from '@/components/account/order-card'
import { StatCard } from '@/components/dashboard/stat-card'

export function CustomerDetail({ customerId }: { customerId: string }) {
  const { state, backend, hydrated } = useMarketplace()
  const { toast } = useToast()
  const [suspendOpen, setSuspendOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const customer = state.customers.find((entry) => entry.id === customerId)

  if (!customer) {
    if (!hydrated) {
      return (
        <div aria-busy="true" className="space-y-4">
          <p className="sr-only" role="status">
            Loading customer…
          </p>
          <Skeleton className="h-8 w-48 rounded-lg" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      )
    }
    return (
      <div>
        <Link
          href="/admin/customers"
          className="inline-flex items-center gap-1.5 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          All customers
        </Link>
        <EmptyState
          icon={Users}
          title="That customer does not exist"
          description="The account may have been removed with a demo reset. Head back to the directory to find the rest."
          className="mt-5"
          action={
            <Link href="/admin/customers" className={buttonStyles()}>
              Back to customers
            </Link>
          }
        />
      </div>
    )
  }

  const orders = state.orders
    .filter((order) => order.customerId === customer.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const delivered = orders.filter((order) => order.status === 'delivered')
  const spent = orders
    .filter((order) => order.status !== 'cancelled')
    .reduce((sum, order) => sum + order.total, 0)
  const offers = state.offers
    .filter((offer) => offer.customerId === customer.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const addresses = customer.id === 'cust-1' ? state.addresses : []
  const active = customer.status === 'active'

  async function setStatus(next: Customer['status']) {
    if (!customer) return
    setBusy(true)
    try {
      await backend.setCustomerStatus(customer.id, next, 'admin')
      toast(
        next === 'active'
          ? `${customer.name} can shop again — account reactivated`
          : `${customer.name} suspended — sign-in is blocked until reactivated`,
      )
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not update this account.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Link
        href="/admin/customers"
        className="inline-flex items-center gap-1.5 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All customers
      </Link>

      <header className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-14 shrink-0 place-items-center rounded-full border-2 border-line bg-gold font-display text-lg font-extrabold text-ink">
            {initials(customer.name)}
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
              Customer profile
            </p>
            <h1 className="mt-0.5 text-balance font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
              {customer.name}
            </h1>
            <p className="mt-1 break-words text-sm font-semibold text-muted-foreground">
              {customer.email} · {customer.phone}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill
            className={cn(
              'uppercase tracking-[0.06em]',
              active
                ? 'border-line bg-green text-green-foreground'
                : 'border-line bg-red text-red-foreground',
            )}
          >
            {customer.status}
          </Pill>
          {active ? (
            <Button variant="outline" size="sm" className="text-red-text" disabled={busy} onClick={() => setSuspendOpen(true)}>
              <Ban className="size-4" aria-hidden="true" />
              Suspend account
            </Button>
          ) : (
            <Button variant="green" size="sm" disabled={busy} onClick={() => setStatus('active')}>
              <CircleCheck className="size-4" aria-hidden="true" />
              {busy ? 'Updating…' : 'Reactivate account'}
            </Button>
          )}
        </div>
      </header>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Orders" value={orders.length} hint="All time" />
        <StatCard label="Delivered" value={delivered.length} hint="Cash collected on delivery" />
        <StatCard label="Total spend" value={formatPrice(spent)} hint="Excludes cancelled orders" />
        <StatCard label="Offers sent" value={offers.length} hint="Accepted, rejected or pending" />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-5">
          <section aria-labelledby="customer-orders-heading">
            <div className="flex items-end justify-between gap-2">
              <h2
                id="customer-orders-heading"
                className="font-display text-xl font-extrabold tracking-[-0.01em]"
              >
                Order history
              </h2>
              <Link href="/admin/orders" className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold">
                All orders
              </Link>
            </div>
            {orders.length === 0 ? (
              <p className="mt-3 rounded-xl border-2 border-dashed border-line/30 bg-surface p-4 text-sm font-medium text-muted-foreground">
                This customer has not placed an order yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {orders.map((order) => (
                  <li key={order.id}>
                    <OrderCard order={order} href={`/admin/orders/${order.id}`} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="customer-offers-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <h2
              id="customer-offers-heading"
              className="flex items-center gap-2 font-display text-xl font-extrabold tracking-[-0.01em]"
            >
              <Tag className="size-5 text-green-text" aria-hidden="true" />
              Offers
            </h2>
            {offers.length === 0 ? (
              <p className="mt-3 text-sm font-medium text-muted-foreground">
                No offers from this customer yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {offers.map((offer) => {
                  const product = state.products.find((item) => item.id === offer.productId)
                  return (
                    <li
                      key={offer.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-line/20 bg-surface-raised px-3.5 py-3"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">
                          {product?.name ?? 'Piece no longer listed'}
                        </span>
                        <span className="block text-xs font-semibold text-muted-foreground">
                          {formatPrice(offer.amount)} offered · asking {formatPrice(offer.askingPrice)} ·{' '}
                          {formatDate(offer.createdAt)}
                        </span>
                      </span>
                      <OfferStatusBadge status={offer.status} />
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-4">
          <section
            aria-labelledby="customer-profile-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4"
          >
            <h2
              id="customer-profile-heading"
              className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground"
            >
              Account
            </h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div>
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
                  Customer ID
                </dt>
                <dd className="font-semibold">{customer.id}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
                  Joined
                </dt>
                <dd className="font-semibold">{formatDate(customer.joinedAt)}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
                  Location
                </dt>
                <dd className="font-semibold">
                  {customer.city}, {customer.region}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
                  Phone
                </dt>
                <dd className="font-semibold">{customer.phone}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs font-medium leading-relaxed text-muted-foreground">
              Account status blocks demo sign-in while suspended. In production, Firebase
              Authentication and backend authorisation remain the source of truth.
            </p>
          </section>

          <section
            aria-labelledby="customer-addresses-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4"
          >
            <h2
              id="customer-addresses-heading"
              className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground"
            >
              <MapPin className="size-3.5" aria-hidden="true" />
              Saved addresses
            </h2>
            {addresses.length === 0 ? (
              <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">
                No saved addresses for this customer in the demo dataset.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {addresses.map((address) => (
                  <li key={address.id} className="text-sm">
                    <p className="font-extrabold">
                      {address.label}
                      {address.isDefault && (
                        <span className="ml-2 rounded-md border-2 border-line bg-gold px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.06em] text-ink">
                          Default
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 font-medium leading-relaxed text-muted-foreground">
                      {address.recipient}
                      <br />
                      {address.line1}
                      {address.landmark ? `, ${address.landmark}` : ''}
                      <br />
                      {address.city}, {address.region}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={suspendOpen}
        onOpenChange={setSuspendOpen}
        title={`Suspend ${customer.name}?`}
        description="A suspended account cannot sign in or place new orders in this demo. Existing orders and messages are kept, and you can reactivate the account at any time."
        confirmLabel="Suspend account"
        cancelLabel="Keep active"
        onConfirm={() => {
          void setStatus('suspended')
        }}
      />
    </div>
  )
}
