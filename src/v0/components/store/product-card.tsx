
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import { Heart, MapPin } from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import { CATEGORY_LABELS, formatDate, formatPrice, formatSize } from '@/v0/lib/format'
import type { Product } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { ConditionBadge } from '@/v0/components/ui-kit/badge'

export function ProductCard({
  product,
  priority = false,
  className,
}: {
  product: Product
  priority?: boolean
  className?: string
}) {
  const { state, backend } = useMarketplace()
  const { toast } = useToast()
  const saved = state.savedIds.includes(product.id)
  const soldOut = product.stock < 1

  async function toggleSaved() {
    try {
      const next = await backend.toggleSaved(product.id)
      toast(
        next ? 'Saved — we will keep it here for you.' : 'Removed from saved pieces.',
        next ? 'success' : 'info',
      )
    } catch (error) {
      toast(
        error instanceof Error ? error.message : 'Could not update your saved pieces.',
        'error',
      )
    }
  }

  return (
    <article className={cn('group relative flex flex-col', className)}>
      <div className="relative overflow-hidden rounded-lg border-2 border-line/15 bg-line/5 transition-colors duration-200 group-hover:border-line">
        <Link
          href={`/product/${product.id}`}
          aria-label={`View ${product.name}, ${formatPrice(product.price)}`}
          className="block"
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
        </Link>

        {soldOut ? (
          <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-md border-2 border-line bg-inverse px-2 py-0.5 text-[11px] font-extrabold uppercase leading-5 tracking-[0.06em] text-inverse-foreground">
            Sold
          </span>
        ) : (
          <ConditionBadge
            condition={product.condition}
            className="pointer-events-none absolute left-2.5 top-2.5"
          />
        )}

        {product.originalPrice && !soldOut && (
          <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-md border-2 border-ink bg-gold px-2 py-0.5 text-[11px] font-extrabold text-ink">
            Save {formatPrice(product.originalPrice - product.price)}
          </span>
        )}

        <button
          type="button"
          onClick={toggleSaved}
          aria-pressed={saved}
          aria-label={
            saved ? `Remove ${product.name} from saved pieces` : `Save ${product.name} to your pieces`
          }
          className="absolute right-2.5 top-2.5 grid size-10 place-items-center rounded-full border-2 border-line bg-surface text-foreground transition-colors hover:bg-gold hover:text-ink active:scale-95"
        >
          <Heart
            className={cn('size-[18px]', saved && 'fill-red-text text-red-text')}
            strokeWidth={2.25}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="flex flex-1 flex-col pt-2.5">
        <p className="truncate text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
          {product.brand} · {CATEGORY_LABELS[product.category]}
        </p>
        <h3 className="mt-0.5 font-display text-[17px] font-bold leading-snug tracking-[-0.01em]">
          <Link
            href={`/product/${product.id}`}
            className="decoration-gold decoration-[3px] underline-offset-[3px] hover:underline"
          >
            {product.name}
          </Link>
        </h3>

        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="flex items-baseline gap-2">
            <span className="font-display text-xl font-extrabold tracking-[-0.02em]">
              {formatPrice(product.price)}
            </span>
            {product.originalPrice && (
              <span className="text-xs font-bold text-muted-foreground line-through">
                {formatPrice(product.originalPrice)}
              </span>
            )}
          </p>
          <span className="inline-flex shrink-0 items-center rounded-md border-2 border-line/20 px-2 py-0.5 text-xs font-bold">
            {formatSize(product.size)}
          </span>
        </div>

        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {product.location} · {formatDate(product.listed)}
          </span>
        </p>
      </div>
    </article>
  )
}
