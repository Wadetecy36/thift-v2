'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { Dialog } from '@base-ui/react/dialog'
import { Check, Heart, MapPin, ShieldCheck, Star, X } from 'lucide-react'

import { cn } from '@/lib/utils'
import {
  CATEGORY_LABELS,
  formatPrice,
  formatSize,
  type Condition,
  type Product,
} from '@/lib/products'
import { useStorefront } from '@/components/storefront/storefront-context'

const CONDITION_STYLES: Record<Condition, string> = {
  'Like new': 'bg-green text-paper',
  Great: 'bg-gold text-ink',
  Good: 'bg-paper text-ink',
}

function initials(name: string) {
  return name
    .replace(/\./g, '')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function QuickViewDialog() {
  const { quickViewProduct, closeQuickView, savedIds, toggleSaved } = useStorefront()
  const lastProductRef = useRef<Product | null>(null)

  if (quickViewProduct) lastProductRef.current = quickViewProduct
  const product = quickViewProduct ?? lastProductRef.current

  return (
    <Dialog.Root
      open={quickViewProduct !== null}
      onOpenChange={(open) => {
        if (!open) closeQuickView()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/60 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 max-h-[min(94dvh,46rem)] w-[calc(100vw-1.5rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border-2 border-ink bg-paper text-ink shadow-hard-lg transition-[opacity,scale] duration-200 ease-out data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
          {product && (
            <QuickViewContent
              key={product.id}
              product={product}
              saved={savedIds.includes(product.id)}
              onToggleSaved={() => toggleSaved(product.id)}
              onClose={closeQuickView}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function QuickViewContent({
  product,
  saved,
  onToggleSaved,
  onClose,
}: {
  product: Product
  saved: boolean
  onToggleSaved: () => void
  onClose: () => void
}) {
  const [reserved, setReserved] = useState(false)

  return (
    <div className="relative grid sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <Dialog.Close
        aria-label="Close quick view"
        className="absolute right-3 top-3 z-10 grid size-10 place-items-center rounded-full border-2 border-ink bg-paper text-ink shadow-hard-sm transition-colors hover:bg-gold"
      >
        <X className="size-5" aria-hidden="true" />
      </Dialog.Close>

      <div className="relative aspect-[16/10] border-b-2 border-ink bg-ink/5 sm:aspect-auto sm:min-h-[27rem] sm:border-b-0 sm:border-r-2">
        <Image
          src={product.image}
          alt={product.name}
          fill
          sizes="(min-width: 640px) 360px, 92vw"
          className="object-cover"
        />
        <span
          className={cn(
            'absolute left-3 top-3 rounded-md border-2 border-ink px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em]',
            CONDITION_STYLES[product.condition],
          )}
        >
          {product.condition}
        </span>
      </div>

      <div className="flex flex-col p-5 sm:p-6">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink/65">
          {product.brand} · {CATEGORY_LABELS[product.category]}
        </p>
        <Dialog.Title className="mt-1 font-display text-2xl font-extrabold leading-tight tracking-[-0.02em] sm:text-[1.75rem]">
          {product.name}
        </Dialog.Title>

        <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="font-display text-3xl font-extrabold tracking-[-0.02em]">
            {formatPrice(product.price)}
          </p>
          <p className="text-xs font-bold text-ink/65">Listed {product.listed.toLowerCase()}</p>
        </div>

        <dl className="mt-4 grid grid-cols-3 divide-x-2 divide-ink/10 overflow-hidden rounded-lg border-2 border-ink/15">
          <Spec label="Size" value={formatSize(product.size)} />
          <Spec label="Condition" value={product.condition} />
          <Spec label="Pick-up" value={product.location} />
        </dl>

        <Dialog.Description className="mt-3.5 text-[15px] font-medium leading-relaxed text-ink/80 sm:mt-4">
          {product.description}
        </Dialog.Description>

        <div className="mt-4 flex items-center gap-3 rounded-lg border-2 border-ink/15 p-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-ink bg-gold font-display text-sm font-extrabold text-ink">
            {initials(product.seller.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold">{product.seller.name}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs font-semibold text-ink/70">
              <span className="inline-flex items-center gap-1">
                <Star className="size-3.5 fill-gold text-ink" strokeWidth={1.5} aria-hidden="true" />
                {product.seller.rating.toFixed(1)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{product.seller.sales} sales</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5">
                <MapPin className="size-3.5" aria-hidden="true" />
                {product.location}
              </span>
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-ink px-2 py-0.5 text-[11px] font-extrabold">
            <ShieldCheck className="size-3.5 text-green" aria-hidden="true" />
            Verified
          </span>
        </div>

        {reserved ? (
          <div className="mt-4 rounded-lg border-2 border-ink bg-gold/40 p-4">
            <p className="flex items-center gap-2 font-display text-lg font-extrabold">
              <span className="grid size-6 place-items-center rounded-full border-2 border-ink bg-paper">
                <Check className="size-3.5" aria-hidden="true" />
              </span>
              Reserved for 15 minutes
            </p>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-ink/80">
              We sent a {formatPrice(product.price)} MoMo prompt to your number. Approve it on your
              phone, or pay cash when you pick up in {product.location}.
            </p>
            <p className="mt-2 text-xs font-bold text-ink/65">
              Prototype demo — no real payment was taken.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-11 items-center justify-center rounded-lg border-2 border-ink bg-ink px-5 text-sm font-extrabold text-paper transition-transform focus-visible:outline-gold active:translate-x-0.5 active:translate-y-0.5"
              >
                Keep browsing
              </button>
              <button
                type="button"
                onClick={() => setReserved(false)}
                className="text-sm font-extrabold text-ink underline decoration-2 underline-offset-4 hover:decoration-gold"
              >
                Cancel request
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReserved(true)}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-lg border-2 border-ink bg-ink px-4 text-[15px] font-extrabold text-paper shadow-hard-sm transition-transform focus-visible:outline-gold active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
            >
              Buy with MoMo · {formatPrice(product.price)}
            </button>
            <button
              type="button"
              onClick={onToggleSaved}
              aria-pressed={saved}
              aria-label={saved ? 'Remove from saved items' : 'Save for later'}
              className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border-2 border-ink bg-paper text-ink transition-colors hover:bg-gold"
            >
              <Heart
                className={cn('size-5', saved && 'fill-red text-red')}
                strokeWidth={2.25}
                aria-hidden="true"
              />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-2.5 py-2.5 sm:px-3">
      <dt className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-ink/65">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-extrabold leading-tight">{value}</dd>
    </div>
  )
}
