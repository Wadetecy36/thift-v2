'use client'

import { useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Tag } from 'lucide-react'

import { cn } from '@/lib/utils'
import { OFFER_STATUS_LABELS, formatDate, formatPrice } from '@/lib/format'
import type { OfferStatus } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { OfferStatusBadge } from '@/components/ui-kit/badge'
import { buttonStyles } from '@/components/ui-kit/button'
import { EmptyState } from '@/components/ui-kit/empty-state'

const FILTERS: (OfferStatus | 'all')[] = ['all', 'pending', 'accepted', 'rejected', 'expired']

export function OffersView() {
  const { state } = useMarketplace()
  const session = state.session
  const [filter, setFilter] = useState<OfferStatus | 'all'>('all')

  const offers = useMemo(
    () =>
      state.offers
        .filter((offer) => session?.role === 'customer' && offer.customerId === session.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.offers, session],
  )

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: offers.length }
    for (const status of FILTERS) {
      if (status === 'all') continue
      result[status] = offers.filter((offer) => offer.status === status).length
    }
    return result
  }, [offers])

  const filtered = filter === 'all' ? offers : offers.filter((offer) => offer.status === filter)

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
            Your offers
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl">
            Offers
          </h1>
          <p className="mt-2 max-w-xl text-[15px] font-medium leading-relaxed text-muted-foreground">
            Offers you have sent on pieces. The store accepts or rejects each one, and you get a
            notification either way.
          </p>
        </div>
        <Link href="/shop" className={buttonStyles({ variant: 'outline', size: 'md' })}>
          Find something to offer on
        </Link>
      </header>

      {offers.length === 0 ? (
        <EmptyState
          icon={Tag}
          title="No offers yet"
          description="Found a piece you love? Open it and tap Make an offer — any amount below the ticket is worth a try."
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
            aria-label="Filter offers by status"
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
                  {status === 'all' ? 'All offers' : OFFER_STATUS_LABELS[status as OfferStatus]}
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
            Showing {filtered.length} of {offers.length} {offers.length === 1 ? 'offer' : 'offers'}
          </p>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Tag}
              title="No offers with that status"
              description="Try another status to see the rest of your offers."
              className="mt-4"
              action={
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={buttonStyles({ variant: 'outline' })}
                >
                  Show all offers
                </button>
              }
            />
          ) : (
            <ul className="mt-3 space-y-3">
              {filtered.map((offer) => {
                const product = state.products.find((item) => item.id === offer.productId)
                return (
                  <li
                    key={offer.id}
                    className="rounded-xl border-2 border-line/20 bg-surface p-4"
                  >
                    <div className="flex flex-wrap items-start gap-3">
                      {product && (
                        <Link
                          href={`/product/${product.id}`}
                          className="relative block h-20 w-16 shrink-0 overflow-hidden rounded-md border-2 border-line/15 bg-line/5"
                          aria-label={`View ${product.name}`}
                        >
                          <Image src={product.image} alt="" fill sizes="64px" className="object-cover" />
                        </Link>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
                              Offer · {formatDate(offer.createdAt)}
                            </p>
                            <p className="mt-0.5 font-display text-lg font-extrabold leading-snug tracking-[-0.01em]">
                              {product ? (
                                <Link href={`/product/${product.id}`} className="hover:underline">
                                  {product.name}
                                </Link>
                              ) : (
                                'Piece no longer listed'
                              )}
                            </p>
                          </div>
                          <OfferStatusBadge status={offer.status} />
                        </div>

                        <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
                          <span className="font-display text-xl font-extrabold tabular-nums">
                            {formatPrice(offer.amount)}
                          </span>
                          <span className="font-semibold text-muted-foreground">
                            offered · asking {formatPrice(offer.askingPrice)}
                          </span>
                        </p>
                        {offer.message && (
                          <p className="mt-1.5 rounded-md border-2 border-line/15 bg-surface-raised px-2.5 py-2 text-sm font-medium leading-relaxed text-muted-foreground">
                            “{offer.message}”
                          </p>
                        )}

                        <p className="mt-2 text-xs font-semibold text-muted-foreground">
                          {offer.status === 'pending' &&
                            'Waiting for the store — usually a reply within a few hours.'}
                          {offer.status === 'accepted' &&
                            `Accepted at ${formatPrice(offer.amount)}! Message the store to arrange cash on delivery at that price — they hold accepted offers for 24 hours.`}
                          {offer.status === 'rejected' &&
                            'Not accepted this time. The piece is still available at the asking price.'}
                          {offer.status === 'expired' &&
                            'This offer expired after 48 hours without an answer.'}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                          {product && product.published && !product.archived && (
                            <Link
                              href={`/product/${product.id}`}
                              className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
                            >
                              {offer.status === 'accepted' ? 'Go to the piece' : 'View the piece'}
                            </Link>
                          )}
                          <Link
                            href="/account/messages"
                            className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
                          >
                            Message the store
                          </Link>
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
