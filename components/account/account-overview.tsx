'use client'

import Link from 'next/link'
import { ArrowRight, Bell, Heart, MapPin, MessageCircle, Package, Tag } from 'lucide-react'

import { formatDate, formatPrice } from '@/lib/format'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { Pill } from '@/components/ui-kit/badge'
import { buttonStyles, textLinkClass } from '@/components/ui-kit/button'
import { StatCard } from '@/components/dashboard/stat-card'
import { OrderCard } from './order-card'

export function AccountOverview() {
  const { state } = useMarketplace()
  const session = state.session
  if (!session || session.role !== 'customer') return null

  const customer = state.customers.find((entry) => entry.id === session.id)
  const orders = state.orders
    .filter((order) => order.customerId === session.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const offers = state.offers.filter((offer) => offer.customerId === session.id)
  const pendingOffers = offers.filter((offer) => offer.status === 'pending')
  const conversations = state.conversations.filter(
    (conversation) => conversation.customerId === session.id,
  )
  const unreadMessages = conversations.reduce(
    (sum, conversation) =>
      sum + conversation.messages.filter((message) => message.sender === 'store' && !message.read).length,
    0,
  )
  const notifications = state.notifications
    .filter((notification) => notification.audience === 'customer' && notification.customerId === session.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const unreadNotifications = notifications.filter((notification) => !notification.read).length
  const defaultAddress = state.addresses.find((address) => address.isDefault) ?? state.addresses[0]
  const latestNotification = notifications[0]

  return (
    <div>
      <header>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
          Overview
        </p>
        <h1 className="mt-1 text-balance font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
          Good to see you, {session.name.split(' ')[0]}.
        </h1>
        <p className="mt-2 max-w-xl text-[15px] font-medium leading-relaxed text-muted-foreground">
          Your orders, offers and messages with THRIFTED, all in one place.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/shop" className={buttonStyles({ size: 'md' })}>
            Continue shopping
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link href="/account/messages" className={buttonStyles({ variant: 'outline', size: 'md' })}>
            <MessageCircle className="size-4" aria-hidden="true" />
            Message the store
          </Link>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Orders" value={orders.length} hint="All time" icon={Package} />
        <StatCard
          label="Pending offers"
          value={pendingOffers.length}
          hint={offers.length > 0 ? `${offers.length} offered in total` : 'No offers yet'}
          icon={Tag}
        />
        <StatCard
          label="Unread messages"
          value={unreadMessages}
          hint={conversations.length > 0 ? `${conversations.length} conversations` : 'No messages yet'}
          icon={MessageCircle}
        />
        <StatCard label="Saved pieces" value={state.savedIds.length} hint="Waiting for you" icon={Heart} />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <section aria-labelledby="overview-orders-heading">
          <div className="flex items-end justify-between gap-3">
            <h2
              id="overview-orders-heading"
              className="font-display text-xl font-extrabold tracking-[-0.01em]"
            >
              Recent orders
            </h2>
            <Link href="/account/orders" className="inline-flex items-center gap-1 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold">
              View all orders
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {orders.length === 0 ? (
            <div className="mt-3 rounded-xl border-2 border-dashed border-line/30 bg-surface p-5">
              <p className="font-display text-lg font-extrabold">No orders yet</p>
              <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
                When you place your first order it will appear here with live delivery updates.
              </p>
              <Link href="/shop" className={`${textLinkClass} mt-3 inline-flex text-sm`}>
                Browse new arrivals
              </Link>
            </div>
          ) : (
            <ul className="mt-3 space-y-3">
              {orders.slice(0, 3).map((order) => (
                <li key={order.id}>
                  <OrderCard order={order} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          <section
            aria-labelledby="overview-details-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4"
          >
            <h2
              id="overview-details-heading"
              className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground"
            >
              Your details
            </h2>
            <p className="mt-2 font-display text-lg font-extrabold leading-tight">{session.name}</p>
            <p className="mt-1 break-words text-sm font-medium text-muted-foreground">{session.email}</p>
            <p className="text-sm font-medium text-muted-foreground">
              {customer?.phone ?? 'No phone saved'}
            </p>
            {customer && (
              <p className="mt-2 text-xs font-semibold text-muted-foreground">
                Member since {formatDate(customer.joinedAt)}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              <Link href="/account/settings" className={`${textLinkClass} text-sm`}>
                Edit profile
              </Link>
              <Link href="/account/addresses" className={`${textLinkClass} text-sm`}>
                Manage addresses
              </Link>
            </div>
          </section>

          <section
            aria-labelledby="overview-address-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4"
          >
            <h2
              id="overview-address-heading"
              className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground"
            >
              <MapPin className="size-3.5" aria-hidden="true" />
              Default delivery address
            </h2>
            {defaultAddress ? (
              <>
                <p className="mt-2 flex items-center gap-2 text-sm font-extrabold">
                  {defaultAddress.label}
                  {defaultAddress.isDefault && <Pill className="border-green-text bg-green text-green-foreground">Default</Pill>}
                </p>
                <p className="mt-1 text-sm font-medium leading-relaxed text-muted-foreground">
                  {defaultAddress.recipient}
                  <br />
                  {defaultAddress.line1}
                  {defaultAddress.landmark ? `, ${defaultAddress.landmark}` : ''}
                  <br />
                  {defaultAddress.city}, {defaultAddress.region}
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">
                No saved address yet. Add one to check out faster.
              </p>
            )}
            <Link href="/account/addresses" className={`${textLinkClass} mt-3 inline-flex text-sm`}>
              {defaultAddress ? 'Edit addresses' : 'Add an address'}
            </Link>
          </section>

          <section
            aria-labelledby="overview-notifications-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4"
          >
            <h2
              id="overview-notifications-heading"
              className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground"
            >
              <Bell className="size-3.5" aria-hidden="true" />
              Latest notification
            </h2>
            {latestNotification ? (
              <>
                <p className="mt-2 text-sm font-extrabold leading-snug">{latestNotification.title}</p>
                <p className="mt-1 line-clamp-2 text-sm font-medium leading-relaxed text-muted-foreground">
                  {latestNotification.body}
                </p>
                <Link
                  href="/account/notifications"
                  className={`${textLinkClass} mt-3 inline-flex text-sm`}
                >
                  All notifications{unreadNotifications > 0 ? ` (${unreadNotifications} unread)` : ''}
                </Link>
              </>
            ) : (
              <p className="mt-2 text-sm font-medium text-muted-foreground">
                Order updates and offer replies will show up here.
              </p>
            )}
          </section>
        </div>
      </div>

      <p className="mt-8 text-xs font-semibold text-muted-foreground">
        Demo account — totals reflect sample orders stored in this browser, not live purchases.
      </p>
    </div>
  )
}
