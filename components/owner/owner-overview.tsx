'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Banknote, MessageCircle, Package, ShoppingBag, Tag } from 'lucide-react'

import { formatDay, formatPrice } from '@/lib/format'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { PageHeading } from '@/components/dashboard/page-heading'
import { StatCard } from '@/components/dashboard/stat-card'
import { OfferStatusBadge, OrderStatusBadge } from '@/components/ui-kit/badge'
import { textLinkClass } from '@/components/ui-kit/button'

export function OwnerOverview() {
  const { state } = useMarketplace()
  const { products, orders, offers, conversations } = state

  const live = products.filter((product) => product.published && !product.archived)
  const drafts = products.filter((product) => !product.published && !product.archived).length
  const outOfStock = live.filter((product) => product.stock < 1).length
  const lowStock = live
    .filter((product) => product.stock > 0 && product.stock <= 1)
    .sort((a, b) => a.stock - b.stock)

  const toFulfil = orders
    .filter((order) => ['pending', 'confirmed', 'packed', 'shipped'].includes(order.status))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const delivered = orders.filter((order) => order.status === 'delivered')
  const collected = delivered.reduce((sum, order) => sum + order.total, 0)
  const awaitingCash = orders
    .filter((order) => order.status !== 'cancelled' && order.status !== 'delivered')
    .reduce((sum, order) => sum + order.total, 0)

  const pendingOffers = offers
    .filter((offer) => offer.status === 'pending')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const unreadThreads = conversations
    .map((conversation) => ({
      conversation,
      unread: conversation.messages.filter((message) => message.sender === 'customer' && !message.read)
        .length,
    }))
    .filter((entry) => entry.unread > 0)
    .sort((a, b) => b.conversation.updatedAt.localeCompare(a.conversation.updatedAt))

  return (
    <div>
      <PageHeading
        eyebrow="Store owner"
        title="Today at the stall"
        description="Inventory, orders, offers and customer messages for THRIFTED. Everything updates as you work through the demo store."
        actions={
          <Link
            href="/owner/inventory/new"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border-2 border-line bg-inverse px-4 text-sm font-extrabold text-inverse-foreground shadow-hard-sm transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
          >
            <Package className="size-4" aria-hidden="true" />
            Add a piece
          </Link>
        }
      />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Active products"
          value={live.length}
          hint={`${drafts} draft${drafts === 1 ? '' : 's'} · ${outOfStock} sold out`}
          icon={Package}
        />
        <StatCard
          label="Orders to fulfil"
          value={toFulfil.length}
          hint={`${awaitingCash > 0 ? `${formatPrice(awaitingCash)} cash to collect` : 'Nothing waiting for cash'}`}
          icon={ShoppingBag}
        />
        <StatCard
          label="Cash collected"
          value={formatPrice(collected)}
          hint={`${delivered.length} delivered order${delivered.length === 1 ? '' : 's'} paid on delivery`}
          icon={Banknote}
          tone="green"
        />
        <StatCard
          label="Offers awaiting you"
          value={pendingOffers.length}
          hint={pendingOffers.length > 0 ? 'Answer from the Offers page' : 'No pending offers'}
          icon={Tag}
          tone={pendingOffers.length > 0 ? 'gold' : 'default'}
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
        <section
          aria-labelledby="owner-to-fulfil-heading"
          className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2
                id="owner-to-fulfil-heading"
                className="font-display text-xl font-extrabold tracking-[-0.01em]"
              >
                Orders that need you
              </h2>
              <p className="mt-0.5 text-sm font-medium text-muted-foreground">
                Newest orders still moving through confirmation, packing or delivery.
              </p>
            </div>
            <Link href="/owner/orders" className={`${textLinkClass} inline-flex items-center gap-1 text-sm`}>
              All orders
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {toFulfil.length === 0 ? (
            <p className="mt-4 rounded-lg border-2 border-dashed border-line/30 p-4 text-sm font-medium text-muted-foreground">
              Nothing to fulfil right now. New orders will show up here straight away.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {toFulfil.slice(0, 5).map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/owner/orders/${order.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border-2 border-line/20 bg-surface-raised px-3.5 py-3 transition-colors hover:border-line"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-extrabold">
                        {order.id} · {order.customerName}
                      </span>
                      <span className="block truncate text-xs font-semibold text-muted-foreground">
                        {order.items.map((item) => item.name).join(', ')} · {formatDay(order.createdAt)}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <OrderStatusBadge status={order.status} />
                      <span className="text-sm font-extrabold tabular-nums">
                        {formatPrice(order.total)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-5">
          <section
            aria-labelledby="owner-low-stock-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2
                id="owner-low-stock-heading"
                className="font-display text-xl font-extrabold tracking-[-0.01em]"
              >
                Running low
              </h2>
              <Link href="/owner/inventory" className={`${textLinkClass} text-sm`}>
                Inventory
              </Link>
            </div>
            {lowStock.length === 0 && outOfStock === 0 ? (
              <p className="mt-3 text-sm font-medium text-muted-foreground">
                Every live listing has more than one piece left.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {lowStock.slice(0, 4).map((product) => (
                  <li key={product.id} className="flex items-center gap-3">
                    <span className="relative block h-14 w-11 shrink-0 overflow-hidden rounded-md border-2 border-line/15 bg-line/5">
                      <Image src={product.image} alt="" fill sizes="44px" className="object-cover" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <Link
                        href={`/owner/inventory/${product.id}`}
                        className="block truncate text-sm font-bold hover:underline"
                      >
                        {product.name}
                      </Link>
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {formatPrice(product.price)} · {product.size}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-md border-2 border-line bg-gold px-2 py-0.5 text-[11px] font-extrabold text-ink">
                      1 left
                    </span>
                  </li>
                ))}
                {outOfStock > 0 && (
                  <li className="rounded-lg border-2 border-line/20 bg-surface-raised px-3 py-2 text-xs font-semibold text-muted-foreground">
                    {outOfStock} live listing{outOfStock === 1 ? ' is' : 's are'} sold out — the shop
                    shows them with a “Sold” label. Unpublish or restock from Inventory.
                  </li>
                )}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="owner-messages-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2
                id="owner-messages-heading"
                className="flex items-center gap-2 font-display text-xl font-extrabold tracking-[-0.01em]"
              >
                <MessageCircle className="size-5 text-green-text" aria-hidden="true" />
                Unread messages
              </h2>
              <Link href="/owner/messages" className={`${textLinkClass} text-sm`}>
                Inbox
              </Link>
            </div>
            {unreadThreads.length === 0 ? (
              <p className="mt-3 text-sm font-medium text-muted-foreground">
                You are caught up on customer messages.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {unreadThreads.slice(0, 3).map(({ conversation, unread }) => {
                  const last = conversation.messages[conversation.messages.length - 1]
                  return (
                    <li key={conversation.id}>
                      <Link
                        href={`/owner/messages/${conversation.id}`}
                        className="block rounded-lg border-2 border-line/20 bg-surface-raised px-3.5 py-3 transition-colors hover:border-line"
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-extrabold">
                            {conversation.customerName}
                          </span>
                          <span className="shrink-0 rounded-full bg-gold px-2 py-0.5 text-[10px] font-extrabold text-ink">
                            {unread} new
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-xs font-semibold text-muted-foreground">
                          {conversation.subject}
                        </span>
                        {last && (
                          <span className="mt-1 block truncate text-xs font-medium text-muted-foreground">
                            “{last.body}”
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
            aria-labelledby="owner-offers-heading"
            className="rounded-xl border-2 border-line/20 bg-surface p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2
                id="owner-offers-heading"
                className="font-display text-xl font-extrabold tracking-[-0.01em]"
              >
                Offers awaiting an answer
              </h2>
              <Link href="/owner/offers" className={`${textLinkClass} text-sm`}>
                All offers
              </Link>
            </div>
            {pendingOffers.length === 0 ? (
              <p className="mt-3 text-sm font-medium text-muted-foreground">
                No offers are waiting for a reply.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {pendingOffers.slice(0, 3).map((offer) => (
                  <li
                    key={offer.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-line/20 bg-surface-raised px-3.5 py-3"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-extrabold">
                        {offer.customerName}
                      </span>
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {formatPrice(offer.amount)} offered · asking {formatPrice(offer.askingPrice)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <OfferStatusBadge status={offer.status} />
                      <Link
                        href="/owner/offers"
                        className="text-xs font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
                      >
                        Reply
                      </Link>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <p className="mt-6 text-xs font-semibold text-muted-foreground">
        Demo store — these figures come from the sample dataset in this browser and are not
        production statistics.
      </p>
    </div>
  )
}
