import { useMemo, useState, type FormEvent } from 'react'
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import { Tag } from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import { OFFER_STATUS_LABELS, formatDate, formatPrice } from '@/v0/lib/format'
import type { Offer, OfferStatus } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { OfferStatusBadge } from '@/v0/components/ui-kit/badge'
import { Button } from '@/v0/components/ui-kit/button'
import { Modal } from '@/v0/components/ui-kit/dialog'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { Field, inputClass, textareaClass } from '@/v0/components/ui-kit/field'
import { PageHeading } from './page-heading'

const FILTERS: (OfferStatus | 'all')[] = [
  'all',
  'pending',
  'countered',
  'accepted',
  'rejected',
  'withdrawn',
  'expired',
]

export function OffersManager({ scope }: { scope: 'owner' | 'admin' }) {
  const { adminData, ownerData, backend } = useMarketplace()
  const { toast } = useToast()
  const [filter, setFilter] = useState<OfferStatus | 'all'>('all')
  const [busy, setBusy] = useState<string | null>(null)
  const [counterTarget, setCounterTarget] = useState<Offer | null>(null)
  const [counterAmount, setCounterAmount] = useState('')
  const [counterMessage, setCounterMessage] = useState('')
  const [counterError, setCounterError] = useState<string | undefined>(undefined)

  const scoped = scope === 'admin' ? adminData : ownerData

  const offers = useMemo(
    () => [...scoped.offers].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [scoped.offers],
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

  function openCounter(offer: Offer) {
    setCounterTarget(offer)
    setCounterAmount(String(Math.min(offer.askingPrice - 1, Math.max(offer.amount + 5, offer.askingPrice))))
    setCounterMessage('')
    setCounterError(undefined)
  }

  async function submitCounter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!counterTarget) return
    const value = Number(counterAmount)
    if (!counterAmount.trim() || Number.isNaN(value) || !Number.isInteger(value) || value < 5) {
      setCounterError('Enter a whole amount of at least GH₵ 5.')
      return
    }
    if (value >= counterTarget.askingPrice) {
      setCounterError(
        `A counteroffer must be below the asking price of ${formatPrice(counterTarget.askingPrice)}.`,
      )
      return
    }
    setCounterError(undefined)
    setBusy(`counter-${counterTarget.id}`)
    try {
      await backend.counterOffer(counterTarget.id, value, counterMessage || undefined, scope)
      toast('Counteroffer sent to the customer')
      setCounterTarget(null)
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Could not send the counteroffer.'
      setCounterError(text)
      toast(text, 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <PageHeading
        eyebrow={scope === 'admin' ? 'Offer oversight' : 'Offers'}
        title={scope === 'admin' ? 'Offer directory' : 'Customer offers'}
        description={
          scope === 'admin'
            ? 'Read-only view of every offer on a THRIFTED piece. Offers are answered by the authorised store owner or the buyer — admins cannot accept, decline or counter them.'
            : 'Customers can offer below the ticket price. Accept, decline or counter pending offers — the customer is notified straight away.'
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
              ? 'When a customer sends an offer from a product page, it arrives here to review.'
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
            const product = scoped.products.find((item) => item.id === offer.productId)
            const percent = Math.round((offer.amount / offer.askingPrice) * 100)
            const canRespond = scope === 'owner' && offer.status === 'pending'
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
                        {offer.status === 'countered'
                          ? 'countered price'
                          : offer.status === 'accepted'
                            ? 'agreed price'
                            : 'offered'}{' '}
                        · asking {formatPrice(offer.askingPrice)} ({percent}% of the ticket)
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

                    {canRespond ? (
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
                          onClick={() => openCounter(offer)}
                        >
                          Counter
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy !== null}
                          onClick={() => respond(offer, 'rejected')}
                        >
                          {busy === `${offer.id}-rejected` ? 'Declining…' : 'Decline'}
                        </Button>
                      </div>
                    ) : (
                      <p className="mt-3 border-t-2 border-line/10 pt-3 text-xs font-semibold text-muted-foreground">
                        {scope === 'admin' && offer.status === 'pending' && 'Awaiting the store owner’s answer.'}
                        {offer.status === 'pending' && scope === 'owner' && 'Awaiting your answer.'}
                        {offer.status === 'countered' &&
                          'Countered — waiting for the buyer to accept, reject or counter again.'}
                        {offer.status === 'accepted' &&
                          'Accepted — the buyer can add it to their cart at the agreed price.'}
                        {offer.status === 'rejected' && 'Declined.'}
                        {offer.status === 'withdrawn' && 'Withdrawn by the buyer.'}
                        {offer.status === 'expired' && 'Expired without an answer.'}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {scope === 'owner' && (
        <Modal
          open={counterTarget !== null}
          onOpenChange={(open) => {
            if (!open) setCounterTarget(null)
          }}
          title="Counter this offer"
          description={
            counterTarget
              ? `${counterTarget.customerName} offered ${formatPrice(counterTarget.amount)} on a piece asking ${formatPrice(counterTarget.askingPrice)}.`
              : ''
          }
          size="sm"
        >
          <form onSubmit={submitCounter} noValidate>
            <Field
              label="Counteroffer (GH₵)"
              htmlFor="owner-counter-amount"
              error={counterError}
              errorId="owner-counter-amount-error"
            >
              <input
                id="owner-counter-amount"
                type="number"
                inputMode="numeric"
                min={5}
                step={1}
                value={counterAmount}
                onChange={(event) => {
                  setCounterAmount(event.target.value)
                  setCounterError(undefined)
                }}
                aria-invalid={Boolean(counterError)}
                aria-describedby={counterError ? 'owner-counter-amount-error' : undefined}
                className={inputClass}
              />
            </Field>
            <Field label="Message to the customer" htmlFor="owner-counter-message" optional className="mt-4">
              <textarea
                id="owner-counter-message"
                value={counterMessage}
                onChange={(event) => setCounterMessage(event.target.value)}
                placeholder="e.g. I can meet you at GH₵ 90 for this piece."
                className={textareaClass}
              />
            </Field>
            <Button type="submit" size="lg" className="mt-4 w-full" disabled={busy !== null}>
              {busy?.startsWith('counter-') ? 'Sending…' : 'Send counteroffer'}
            </Button>
          </form>
        </Modal>
      )}
    </div>
  )
}
