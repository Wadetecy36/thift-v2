'use client'

import { useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Tag } from 'lucide-react'

import { cn } from '@/lib/utils'
import { OFFER_STATUS_LABELS, formatDate, formatPrice } from '@/lib/format'
import type { Offer, OfferStatus } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { OfferStatusBadge } from '@/components/ui-kit/badge'
import { Button } from '@/components/ui-kit/button'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { PageHeading } from './page-heading'

const FILTERS: (OfferStatus | 'all')[] = ['all', 'pending', 'accepted', 'rejected', 'expired']

export function OffersManager({ scope }: { scope: 'owner' | 'admin' }) {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const [filter, setFilter] = useState<OfferStatus | 'all'>('all')
  const [busy, setBusy] = useState<string | null>(null)

  const offers = useMemo(
    () => [...state.offers].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.offers],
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

  async function respond(offer: Offer, decision: 'accepted' | 'rejected') {
    setBusy(`${offer.id}-${decision}`)
    try {
      await backend.respondToOffer(offer.id, decision, scope)
      toast(
        decision === 'accepted'
          ? `Offer accepted — ${offer.customerName} was notified`
          : `Offer declined — ${offer.customerName} was notified`,
      )
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not answer this offer.', 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <PageHeading
        eyebrow={scope === 'admin' ? 'Offer management' : 'Offers'}
        title={scope === 'admin' ? 'Offer directory' : 'Customer offers'}
        description={
          scope === 'admin'
            ? 'Every offer sent on a THRIFTED piece, with its amount, status and history. Accept or decline pending offers here.'
            : 'Customers can offer below the ticket price. Accept or decline each one — the customer gets a notification straight away.'
        }
      />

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
        Showing {filtered.length} of {offers.length} offers
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Tag}
          title={offers.length === 0 ? 'No offers yet' : 'No offers with that status'}
          description={
            offers.length === 0
              ? 'When a customer sends an offer from a product page, it arrives here for you to accept or decline.'
              : 'Try another status to see the rest of the offer history.'
          }
          className="mt-4"
          action={
            offers.length > 0 ? (
              <Button variant="outline" onClick={() => setFilter('all')}>
                Show all offers
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="mt-4 space-y-3">
          {filtered.map((offer) => {
            const product = state.products.find((item) => item.id === offer.productId)
            const percent = Math.round((offer.amount / offer.askingPrice) * 100)
            return (
              <li key={offer.id} className="rounded-xl border-2 border-line/20 bg-surface p-4">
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
                          {formatDate(offer.createdAt)} · {offer.customerName}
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
                      <span className="font-display text-2xl font-extrabold tabular-nums">
                        {formatPrice(offer.amount)}
                      </span>
                      <span className="font-semibold text-muted-foreground">
                        offered · asking {formatPrice(offer.askingPrice)} ({percent}% of the ticket)
                      </span>
                    </p>

                    {offer.message && (
                      <p className="mt-2 rounded-md border-2 border-line/15 bg-surface-raised px-3 py-2 text-sm font-medium leading-relaxed text-muted-foreground">
                        “{offer.message}”
                      </p>
                    )}

                    {offer.respondedAt && (
                      <p className="mt-1.5 text-xs font-semibold text-muted-foreground">
                        Answered {formatDate(offer.respondedAt)}
                      </p>
                    )}

                    {offer.status === 'pending' ? (
                      <div className="mt-3 flex flex-wrap gap-2 border-t-2 border-line/10 pt-3">
                        <Button
                          variant="green"
                          size="sm"
                          disabled={busy !== null}
                          onClick={() => respond(offer, 'accepted')}
                        >
                          {busy === `${offer.id}-accepted` ? 'Accepting…' : 'Accept offer'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy !== null}
                          onClick={() => respond(offer, 'rejected')}
                        >
                          {busy === `${offer.id}-rejected` ? 'Declining…' : 'Decline'}
                        </Button>
                        <Link
                          href={product ? `/product/${product.id}` : '/admin/offers'}
                          className="inline-flex h-9 items-center px-2 text-xs font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
                        >
                          View the piece
                        </Link>
                      </div>
                    ) : (
                      <p className="mt-3 border-t-2 border-line/10 pt-3 text-xs font-semibold text-muted-foreground">
                        {offer.status === 'accepted' &&
                          'Accepted — the customer was notified to message the store and arrange cash on delivery at this price.'}
                        {offer.status === 'rejected' &&
                          'Declined — the customer was told the piece is still available at the asking price.'}
                        {offer.status === 'expired' &&
                          'Expired after 48 hours without an answer.'}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <p className="mt-5 text-xs font-semibold text-muted-foreground">
        Demo offers — accepting or declining sends a notification to the customer in this browser.
        Offer expiry in production needs a scheduled backend job.
      </p>
    </div>
  )
}
