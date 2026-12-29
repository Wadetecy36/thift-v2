
import { useEffect, useState, type FormEvent } from 'react'
import Link from '@/v0/shims/link'
import { Check } from 'lucide-react'

import { formatPrice } from '@/v0/lib/format'
import type { Product } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { Button, buttonStyles } from '@/v0/components/ui-kit/button'
import { Modal } from '@/v0/components/ui-kit/dialog'
import { Field, inputClass, textareaClass } from '@/v0/components/ui-kit/field'

export function OfferDialog({
  product,
  open,
  onOpenChange,
}: {
  product: Product
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const session = state.session
  const isCustomer = session?.role === 'customer'

  const [amount, setAmount] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | undefined>(undefined)
  const [sent, setSent] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount(String(Math.max(5, Math.round((product.price * 0.9) / 5) * 5)))
    setMessage('')
    setError(undefined)
    setSent(null)
    setSubmitting(false)
  }, [open, product.price])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = Number(amount)
    if (!amount.trim() || Number.isNaN(value) || !Number.isInteger(value) || value < 5) {
      setError('Enter a whole amount of at least GH₵ 5.')
      return
    }
    if (value >= product.price) {
      setError(`Your offer must be below the asking price of ${formatPrice(product.price)}.`)
      return
    }
    setError(undefined)
    setSubmitting(true)
    try {
      const offer = await backend.makeOffer({ productId: product.id, amount: value, message })
      setSent(offer.amount)
      toast('Offer sent to the store')
    } catch (err) {
      const messageText = err instanceof Error ? err.message : 'Could not send your offer.'
      setError(messageText)
      toast(messageText, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={isCustomer ? 'Make an offer' : 'Sign in to make an offer'}
      description={
        isCustomer
          ? `${product.name} is listed at ${formatPrice(product.price)}. Offers are free to send and the store replies from your messages.`
          : 'Offers are tied to your account so the store can reply and hold the piece for you.'
      }
      size="sm"
    >
      {!isCustomer ? (
        <div>
          <p className="rounded-lg border-2 border-line/20 bg-surface-raised p-3.5 text-sm font-medium leading-relaxed text-muted-foreground">
            Sign in with a customer account to send an offer. The store can accept, decline or
            counter it, and you will see the response in your offers and notifications.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Link
              href={`/sign-in?next=/product/${product.id}`}
              className={buttonStyles({ size: 'lg', className: 'flex-1' })}
            >
              Sign in
            </Link>
            <Button variant="outline" size="lg" className="flex-1" onClick={() => onOpenChange(false)}>
              Keep browsing
            </Button>
          </div>
        </div>
      ) : sent !== null ? (
        <div>
          <span className="inline-grid size-12 place-items-center rounded-full border-2 border-line bg-gold text-ink">
            <Check className="size-6" aria-hidden="true" />
          </span>
          <p className="mt-4 font-display text-xl font-extrabold">Offer sent — {formatPrice(sent)}</p>
          <p className="mt-1.5 text-[15px] font-medium leading-relaxed text-muted-foreground">
            We have your offer for {product.name}. The store usually replies within a few hours;
            you will see the answer in your notifications and offers.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Link
              href="/account/offers"
              className={buttonStyles({ variant: 'outline', className: 'flex-1' })}
              onClick={() => onOpenChange(false)}
            >
              View your offers
            </Link>
            <Button size="lg" className="flex-1" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <Field label="Your offer (GH₵)" htmlFor="offer-amount" error={error} errorId="offer-amount-error">
            <input
              id="offer-amount"
              type="number"
              inputMode="numeric"
              min={5}
              max={product.price - 1}
              step={1}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'offer-amount-error' : undefined}
              className={inputClass}
            />
          </Field>
          <p className="mt-1.5 text-xs font-semibold text-muted-foreground">
            Asking price: {formatPrice(product.price)}. Offers must be below the asking price.
          </p>

          <Field label="Message to the store" htmlFor="offer-message" optional className="mt-4">
            <textarea
              id="offer-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="e.g. Can you do this price for delivery to Accra?"
              className={textareaClass}
            />
          </Field>

          <Button type="submit" size="lg" className="mt-4 w-full" disabled={submitting}>
            {submitting ? 'Sending…' : 'Send offer'}
          </Button>
        </form>
      )}
    </Modal>
  )
}
