import Link from '@/v0/shims/link'
import {
  ArrowRight,
  Dumbbell,
  Flame,
  Flower2,
  Footprints,
  Handbag,
  LayoutGrid,
  Shirt,
  Sparkles,
  Watch,
  type LucideIcon,
} from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import { CATEGORY_LABELS } from '@/v0/lib/format'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import type { Category } from '@/v0/lib/types'

type Tile = {
  id: Category | 'all'
  label: string
  icon: LucideIcon
  href: string
  tileClass: string
  iconClass: string
  focusClass: string
}

const TILES: Tile[] = [
  {
    id: 'all',
    label: 'All items',
    icon: LayoutGrid,
    href: '/shop',
    tileClass: 'bg-surface text-foreground',
    iconClass: 'bg-gold text-ink',
    focusClass: '',
  },
  {
    id: "Women's Clothing",
    label: CATEGORY_LABELS["Women's Clothing"],
    icon: Flower2,
    href: `/shop?category=${encodeURIComponent("Women's Clothing")}`,
    tileClass: 'bg-gold text-ink',
    iconClass: 'bg-ink text-gold',
    focusClass: 'focus-visible:outline-ink',
  },
  {
    id: "Men's Clothing",
    label: CATEGORY_LABELS["Men's Clothing"],
    icon: Shirt,
    href: `/shop?category=${encodeURIComponent("Men's Clothing")}`,
    tileClass: 'bg-green text-green-foreground',
    iconClass: 'bg-background text-green-text',
    focusClass: 'focus-visible:outline-paper',
  },
  {
    id: 'Shoes',
    label: CATEGORY_LABELS.Shoes,
    icon: Footprints,
    href: `/shop?category=${encodeURIComponent('Shoes')}`,
    tileClass: 'bg-red text-red-foreground',
    iconClass: 'bg-background text-red-text',
    focusClass: 'focus-visible:outline-paper',
  },
  {
    id: 'Bags',
    label: CATEGORY_LABELS.Bags,
    icon: Handbag,
    href: `/shop?category=${encodeURIComponent('Bags')}`,
    tileClass: 'bg-gold text-ink',
    iconClass: 'bg-ink text-gold',
    focusClass: 'focus-visible:outline-ink',
  },
  {
    id: 'Accessories',
    label: CATEGORY_LABELS.Accessories,
    icon: Watch,
    href: `/shop?category=${encodeURIComponent('Accessories')}`,
    tileClass: 'bg-green text-green-foreground',
    iconClass: 'bg-background text-green-text',
    focusClass: 'focus-visible:outline-paper',
  },
  {
    id: 'Streetwear',
    label: CATEGORY_LABELS.Streetwear,
    icon: Flame,
    href: `/shop?category=${encodeURIComponent('Streetwear')}`,
    tileClass: 'bg-surface text-foreground',
    iconClass: 'bg-gold text-ink',
    focusClass: '',
  },
  {
    id: 'Vintage',
    label: CATEGORY_LABELS.Vintage,
    icon: Sparkles,
    href: `/shop?category=${encodeURIComponent('Vintage')}`,
    tileClass: 'bg-red text-red-foreground',
    iconClass: 'bg-background text-red-text',
    focusClass: 'focus-visible:outline-paper',
  },
  {
    id: 'Sportswear',
    label: CATEGORY_LABELS.Sportswear,
    icon: Dumbbell,
    href: `/shop?category=${encodeURIComponent('Sportswear')}`,
    tileClass: 'bg-gold text-ink',
    iconClass: 'bg-ink text-gold',
    focusClass: 'focus-visible:outline-ink',
  },
]

export function CategoryTiles() {
  const { state, catalogLoading, catalogError } = useMarketplace()
  const live = state.products.filter((product) => product.published && !product.archived)

  return (
    <section
      aria-labelledby="categories-heading"
      className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-10"
    >
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
            Find your fit
          </p>
          <h2
            id="categories-heading"
            className="mt-1 font-display text-2xl font-extrabold tracking-[-0.02em] sm:text-[1.75rem]"
          >
            Shop by category
          </h2>
        </div>
        <Link
          href="/shop"
          className="inline-flex shrink-0 items-center gap-1.5 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
        >
          View all pieces
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        {TILES.map((tile) => {
          const Icon = tile.icon
          const count =
            (catalogLoading || catalogError) && live.length === 0
              ? '—'
              : tile.id === 'all'
                ? live.length
                : live.filter((product) => product.category === tile.id).length
          return (
            <li key={tile.id}>
              <Link
                href={tile.href}
                className={cn(
                  'group flex min-h-28 flex-col justify-between gap-4 rounded-lg border-2 border-line p-3.5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-hard active:translate-y-0 active:shadow-hard-sm sm:p-4',
                  tile.tileClass,
                  tile.focusClass,
                )}
              >
                <span className="flex items-start justify-between gap-2">
                  <span
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-[8px] border-2 border-current/10',
                      tile.iconClass,
                    )}
                  >
                    <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
                  </span>
                  <span className="rounded-full border-2 border-current/20 px-2 py-0.5 text-[11px] font-extrabold tabular-nums">
                    {count}
                  </span>
                </span>
                <span className="font-display text-lg font-extrabold leading-tight tracking-[-0.01em]">
                  {tile.label}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
