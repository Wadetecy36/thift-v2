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
import { Button, buttonStyles } from '@/v0/components/ui-kit/button'
import { Modal } from '@/v0/components/ui-kit/dialog'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { Field, inputClass, textareaClass } from '@/v0/components/ui-kit/field'

const FILTERS: (OfferStatus | 'all')[] = [
  'all',
  'pending',
  'countered',
  'accepted',
  'rejected',
  'withdrawn',
  'expired',
]

export function OffersView() {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const session = state.session
  const [filter, setFilter] = useState<OfferStatus | 'all'>('all')
  const [busy, setBusy] = useState<string | null>(null)
  const [counterTarget, setCounterTarget] = useState<Offer | null>(null)
  const [counterAmount, setCounterAmount] = useState('')
  const [counterMessage, setCounterMessage] = useState('')
  const [counterError, setCounterError] = useState<string | undefined>(undefined)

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

  async function run(key: string, action: () => Promise<unknown>, success: string) {
    setBusy(key)
    try {
      await action()
      toast(success)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not update this offer.', 'error')
    } finally {
      setBusy(null)
    }
  }

  function openCounter(offer: Offer) {
    setCounterTarget(offer)
    setCounterAmount(String(Math.max(5, Math.round((offer.amount * 0.95) / 5) * 5)))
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
        `Your counter must be below the asking price of ${formatPrice(counterTarget.askingPrice)}.`,
      )
      return
    }
    setCounterError(undefined)
    setBusy(`counter-${counterTarget.id}`)
    try {
      await backend.counterOffer(counterTarget.id, value, counterMessage || undefined)
      toast('Counteroffer sent to the store')
      setCounterTarget(null)
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Could not send your counteroffer.'
      setCounterError(text)
      toast(text, 'error')
    } finally {
      setBusy(null)
    }
  }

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
            Offers you have sent on pieces. The store can accept, decline or counter each one — you
            can accept a counter, counter again, withdraw or reject, and accepted offers can be
            checked out at the agreed price.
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
                            {offer.status === 'countered'
                              ? 'countered price'
                              : offer.status === 'accepted'
                                ? 'agreed price'
                                : 'offered'}{' '}
                            · asking {formatPrice(offer.askingPrice)}
                          </span>
                        </p>
                        {offer.message && (
                          <p className="mt-1.5 rounded-md border-2 border-line/15 bg-surface-raised px-2.5 py-2 text-sm font-medium leading-relaxed text-muted-foreground">
                            “{offer.message}”
                          </p>
                        )}

                        <p className="mt-2 text-xs font-semibold text-muted-foreground">
                          {offer.status === 'pending' &&
                            'Waiting for the store to accept, decline or counter your offer.'}
                          {offer.status === 'countered' &&
                            `The store countered at ${formatPrice(offer.amount)}. Accept it, counter again or reject it.`}
                          {offer.status === 'accepted' &&
                            `Accepted at ${formatPrice(offer.amount)}. Add it to your cart to check out at the agreed price (one unit).`}
                          {offer.status === 'rejected' &&
                            'Not accepted this time. The piece is still available at the asking price.'}
                          {offer.status === 'withdrawn' && 'You withdrew this offer.'}
                          {offer.status === 'expired' &&
                            'This offer expired without an answer.'}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t-2 border-line/10 pt-3">
                          {offer.status === 'pending' && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy !== null}
                              onClick={() =>
                                void run(
                                  `withdraw-${offer.id}`,
                                  () => backend.withdrawOffer(offer.id),
                                  'Offer withdrawn',
                                )
                              }
                            >
                              {busy === `withdraw-${offer.id}` ? 'Withdrawing…' : 'Withdraw offer'}
                            </Button>
                          )}
                          {offer.status === 'countered' && (
                            <>
                              <Button
                                variant="green"
                                size="sm"
                                disabled={busy !== null}
                                onClick={() =>
                                  void run(
                                    `accept-${offer.id}`,
                                    () => backend.respondToOffer(offer.id, 'accepted', 'customer'),
                                    'Counteroffer accepted',
                                  )
                                }
                              >
                                {busy === `accept-${offer.id}`
                                  ? 'Accepting…'
                                  : `Accept ${formatPrice(offer.amount)}`}
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={busy !== null}
                                onClick={() => openCounter(offer)}
                              >
                                Counter again
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={busy !== null}
                                onClick={() =>
                                  void run(
                                    `reject-${offer.id}`,
                                    () => backend.respondToOffer(offer.id, 'rejected', 'customer'),
                                    'Offer rejected',
                                  )
                                }
                              >
                                {busy === `reject-${offer.id}` ? 'Rejecting…' : 'Reject'}
                              </Button>
                            </>
                          )}
                          {offer.status === 'accepted' && (
                            <>
                              <Button
                                variant="green"
                                size="sm"
                                disabled={busy !== null || !product || !product.published || product.archived}
                                onClick={() =>
                                  void run(
                                    `cart-${offer.id}`,
                                    () => backend.addOfferToCart(offer.id),
                                    'Accepted offer added to your cart',
                                  )
                                }
                              >
                                {busy === `cart-${offer.id}` ? 'Adding…' : 'Add to cart'}
                              </Button>
                              <Link href="/cart" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
                                Go to cart
                              </Link>
                            </>
                          )}
                          {product && product.published && !product.archived && (
                            <Link
                              href={`/product/${product.id}`}
                              className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
                            >
                              View the piece
                            </Link>
                          )}
                          <Link
                            href="/account/messages"
                            className="text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
                          >
                            Messages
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

      <Modal
        open={counterTarget !== null}
        onOpenChange={(open) => {
          if (!open) setCounterTarget(null)
        }}
        title="Send another counteroffer"
        description={
          counterTarget
            ? `The store countered at ${formatPrice(counterTarget.amount)} on a piece asking ${formatPrice(counterTarget.askingPrice)}.`
            : ''
        }
        size="sm"
      >
        <form onSubmit={submitCounter} noValidate>
          <Field
            label="Your counteroffer (GH₵)"
            htmlFor="counter-amount"
            error={counterError}
            errorId="counter-amount-error"
          >
            <input
              id="counter-amount"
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
              aria-describedby={counterError ? 'counter-amount-error' : undefined}
              className={inputClass}
            />
          </Field>
          <Field label="Message to the store" htmlFor="counter-message" optional className="mt-4">
            <textarea
              id="counter-message"
              value={counterMessage}
              onChange={(event) => setCounterMessage(event.target.value)}
              placeholder="e.g. I can pay this today."
              className={textareaClass}
            />
          </Field>
          <Button type="submit" size="lg" className="mt-4 w-full" disabled={busy !== null}>
            {busy?.startsWith('counter-') ? 'Sending…' : 'Send counteroffer'}
          </Button>
        </form>
      </Modal>
    </div>
  )
}
