
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import { ArrowLeft, Banknote, Minus, Plus, ShoppingBag, Trash2, Truck } from 'lucide-react'

import { formatPrice, formatSize } from '@/v0/lib/format'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { buttonStyles, textLinkClass } from '@/v0/components/ui-kit/button'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { Skeleton } from '@/v0/components/ui-kit/skeleton'

export function CartView() {
  const { state, backend, hydrated } = useMarketplace()
  const { toast } = useToast()
  const settings = state.settings

  const lines = state.cart
    .map((item) => {
      const product = state.products.find((entry) => entry.id === item.productId)
      return product ? { item, product } : null
    })
    .filter((line): line is NonNullable<typeof line> => Boolean(line))

  const unitPrice = (item: { agreedPrice?: number }, price: number) => item.agreedPrice ?? price
  const subtotal = lines.reduce(
    (sum, line) => sum + unitPrice(line.item, line.product.price) * line.item.quantity,
    0,
  )
  const deliveryEstimate = subtotal >= settings.freeDeliveryOver ? 0 : settings.deliveryFee
  const total = subtotal + deliveryEstimate
  const totalQtyByProduct = new Map<string, number>()
  for (const line of lines) {
    totalQtyByProduct.set(
      line.product.id,
      (totalQtyByProduct.get(line.product.id) ?? 0) + line.item.quantity,
    )
  }
  const hasStockIssue = lines.some(
    (line) => line.product.stock < (totalQtyByProduct.get(line.product.id) ?? line.item.quantity),
  )

  async function changeQuantity(productId: string, quantity: number, selectedSize?: string) {
    try {
      await backend.setCartQuantity(productId, quantity, selectedSize)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not update the quantity.', 'error')
    }
  }

  async function removeItem(productId: string, name: string, selectedSize?: string) {
    await backend.removeFromCart(productId, selectedSize)
    toast(
      selectedSize ? `Removed ${name} (${selectedSize}) from your cart` : `Removed ${name} from your cart`,
      'info',
    )
  }

  if (lines.length === 0) {
    if (!hydrated) {
      return (
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6" aria-busy="true">
          <Skeleton className="h-9 w-48 rounded-lg" />
          <Skeleton className="mt-6 h-40 w-full rounded-xl" />
        </div>
      )
    }
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
          Your cart
        </h1>
        <EmptyState
          icon={ShoppingBag}
          title="Your cart is empty"
          description="Good clothes deserve a second outing — and a place in your cart. Start with what just landed."
          className="mt-6"
          action={
            <Link href="/shop" className={buttonStyles()}>
              Shop new arrivals
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-7 sm:px-6 sm:pt-9">
      <header>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
          Almost yours
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
          Your cart
        </h1>
        <p className="mt-2 text-sm font-semibold text-muted-foreground">
          {lines.length} {lines.length === 1 ? 'piece' : 'pieces'} · paid in cash on delivery
        </p>
      </header>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section aria-label="Pieces in your cart">
          <ul className="space-y-4">
            {lines.map(({ item, product }) => {
              const combinedQty = totalQtyByProduct.get(product.id) ?? item.quantity
              const stockIssue = product.stock < combinedQty
              const price = unitPrice(item, product.price)
              const lineKey = `${product.id}::${item.selectedSize ?? ''}`
              return (
                <li
                  key={lineKey}
                  className="flex gap-3 rounded-lg border-2 border-line/20 bg-surface p-3 sm:gap-4 sm:p-4"
                >
                  <Link
                    href={`/product/${product.id}`}
                    className="relative block aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-md border-2 border-line/15 bg-line/5 sm:w-24"
                    aria-label={`View ${product.name}`}
                  >
                    <Image src={product.image} alt="" fill sizes="96px" className="object-cover" />
                  </Link>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
                          {product.brand}
                        </p>
                        <h2 className="mt-0.5 font-display text-[17px] font-bold leading-snug tracking-[-0.01em]">
                          <Link
                            href={`/product/${product.id}`}
                            className="decoration-gold decoration-[3px] underline-offset-[3px] hover:underline"
                          >
                            {product.name}
                          </Link>
                        </h2>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-muted-foreground">
                          <span>{formatSize(item.selectedSize ?? product.size)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{product.condition}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatPrice(price)} each{item.offerId ? ' · accepted offer' : ''}</span>
                        </p>
                      </div>
                      <p className="shrink-0 font-display text-lg font-extrabold tracking-[-0.01em] tabular-nums">
                        {formatPrice(price * item.quantity)}
                      </p>
                    </div>

                    {stockIssue && (
                      <p className="mt-2 text-xs font-bold text-red-text">
                        Only {product.stock} left — reduce the quantity to continue.
                      </p>
                    )}

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => changeQuantity(product.id, item.quantity - 1, item.selectedSize)}
                          disabled={item.quantity <= 1}
                          aria-label={`Decrease quantity of ${product.name}`}
                          className="grid size-9 place-items-center rounded-md border-2 border-line bg-surface text-foreground transition-colors hover:bg-gold hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Minus className="size-4" aria-hidden="true" />
                        </button>
                        <span
                          aria-label={`Quantity: ${item.quantity}`}
                          className="grid h-9 min-w-9 place-items-center rounded-md border-2 border-line/20 px-2 text-sm font-extrabold tabular-nums"
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => changeQuantity(product.id, item.quantity + 1, item.selectedSize)}
                          disabled={combinedQty >= product.stock || Boolean(item.offerId)}
                          aria-label={`Increase quantity of ${product.name}`}
                          className="grid size-9 place-items-center rounded-md border-2 border-line bg-surface text-foreground transition-colors hover:bg-gold hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="size-4" aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(product.id, product.name, item.selectedSize)}
                        className="inline-flex items-center gap-1.5 text-xs font-extrabold text-muted-foreground underline decoration-2 underline-offset-4 transition-colors hover:text-red-text hover:decoration-red-text"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>

          <Link
            href="/shop"
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Keep shopping
          </Link>
        </section>

        <aside
          aria-labelledby="cart-summary-heading"
          className="rounded-xl border-2 border-line bg-surface p-5 shadow-hard-sm lg:sticky lg:top-36"
        >
          <h2
            id="cart-summary-heading"
            className="font-display text-xl font-extrabold tracking-[-0.01em]"
          >
            Order summary
          </h2>

          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="font-semibold text-muted-foreground">Subtotal</dt>
              <dd className="font-extrabold tabular-nums">{formatPrice(subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="font-semibold text-muted-foreground">Delivery (estimate)</dt>
              <dd className="font-extrabold tabular-nums">
                {deliveryEstimate === 0 ? 'Free' : formatPrice(deliveryEstimate)}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-t-2 border-line/10 pt-3">
              <dt className="font-display text-lg font-extrabold">Total</dt>
              <dd className="font-display text-xl font-extrabold tabular-nums">
                {formatPrice(total)}
              </dd>
            </div>
          </dl>

          <p className="mt-2 flex items-start gap-2 text-xs font-medium leading-relaxed text-muted-foreground">
            <Truck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Rider delivery across Ghana — free over {formatPrice(settings.freeDeliveryOver)}.
          </p>

          {hasStockIssue ? (
            <p className="mt-4 rounded-lg border-2 border-line/20 bg-surface-raised p-3 text-sm font-bold text-red-text">
              Update the quantities above before checking out.
            </p>
          ) : (
            <Link href="/checkout" className={buttonStyles({ size: 'lg', className: 'mt-4 w-full' })}>
              Proceed to checkout
            </Link>
          )}

          <div className="mt-4 flex items-start gap-2.5 rounded-lg border-2 border-line/20 bg-surface-raised p-3">
            <Banknote className="mt-0.5 size-4 shrink-0 text-green-text" aria-hidden="true" />
            <p className="text-xs font-semibold leading-relaxed text-muted-foreground">
              <span className="text-foreground">Cash on delivery only.</span> Pay the rider when
              your order arrives — no online payment.
            </p>
          </div>

          <p className="mt-3 text-xs font-semibold text-muted-foreground">
            Changed your mind?{' '}
            <Link href="/saved" className={textLinkClass}>
              See your saved pieces
            </Link>
            .
          </p>
        </aside>
      </div>

      <div className="sr-only" aria-live="polite">
        {lines.length} items in cart, subtotal {formatPrice(subtotal)}
      </div>
    </div>
  )
}
