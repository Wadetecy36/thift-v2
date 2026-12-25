'use client'

import Image from 'next/image'
import { Heart, MapPin } from 'lucide-react'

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

export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
  const { savedIds, toggleSaved, openQuickView } = useStorefront()
  const saved = savedIds.includes(product.id)

  return (
    <article className="group relative flex flex-col">
      <div className="relative overflow-hidden rounded-lg border-2 border-ink/10 bg-ink/5 transition-colors duration-200 group-hover:border-ink">
        <button
          type="button"
          onClick={() => openQuickView(product.id)}
          aria-label={`Quick view: ${product.name}, ${formatPrice(product.price)}`}
          className="block w-full"
        >
          <span className="relative block aspect-[4/5] overflow-hidden">
            <Image
              src={product.image}
              alt={product.name}
              fill
              priority={priority}
              sizes="(min-width: 1024px) 280px, (min-width: 640px) 32vw, 48vw"
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />
          </span>
        </button>

        <span
          className={cn(
            'pointer-events-none absolute left-2.5 top-2.5 rounded-md border-2 border-ink px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em]',
            CONDITION_STYLES[product.condition],
          )}
        >
          {product.condition}
        </span>

        <button
          type="button"
          onClick={() => toggleSaved(product.id)}
          aria-pressed={saved}
          aria-label={
            saved
              ? `Remove ${product.name} from saved items`
              : `Save ${product.name} to your saved items`
          }
          className="absolute right-2.5 top-2.5 grid size-10 place-items-center rounded-full border-2 border-ink bg-paper text-ink transition-colors hover:bg-gold active:scale-95"
        >
          <Heart
            className={cn('size-[18px]', saved && 'fill-red text-red')}
            strokeWidth={2.25}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="flex flex-1 flex-col pt-2.5">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-ink/65">
          {product.brand} · {CATEGORY_LABELS[product.category]}
        </p>
        <h3 className="mt-0.5 font-display text-[17px] font-bold leading-snug tracking-[-0.01em]">
          <button
            type="button"
            onClick={() => openQuickView(product.id)}
            className="text-left decoration-gold decoration-[3px] underline-offset-[3px] hover:underline"
          >
            {product.name}
          </button>
        </h3>

        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="font-display text-xl font-extrabold tracking-[-0.02em]">
            {formatPrice(product.price)}
          </p>
          <span className="inline-flex shrink-0 items-center rounded-md border-2 border-ink/15 px-2 py-0.5 text-xs font-bold text-ink">
            {formatSize(product.size)}
          </span>
        </div>

        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink/70">
          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {product.location} · {product.listed}
          </span>
        </p>
      </div>
    </article>
  )
}
