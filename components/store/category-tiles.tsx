'use client'

import Link from 'next/link'
import { ArrowRight, Baby, Flower2, Handbag, LayoutGrid, Shirt, SportShoe, type LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import type { Category } from '@/lib/types'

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
    id: 'women',
    label: 'Women',
    icon: Flower2,
    href: '/shop?category=women',
    tileClass: 'bg-gold text-ink',
    iconClass: 'bg-ink text-gold',
    focusClass: 'focus-visible:outline-ink',
  },
  {
    id: 'men',
    label: 'Men',
    icon: Shirt,
    href: '/shop?category=men',
    tileClass: 'bg-green text-green-foreground',
    iconClass: 'bg-background text-green-text',
    focusClass: 'focus-visible:outline-paper',
  },
  {
    id: 'kids',
    label: 'Kids',
    icon: Baby,
    href: '/shop?category=kids',
    tileClass: 'bg-red text-red-foreground',
    iconClass: 'bg-background text-red-text',
    focusClass: 'focus-visible:outline-paper',
  },
  {
    id: 'shoes',
    label: 'Shoes',
    icon: SportShoe,
    href: '/shop?category=shoes',
    tileClass: 'bg-gold text-ink',
    iconClass: 'bg-ink text-gold',
    focusClass: 'focus-visible:outline-ink',
  },
  {
    id: 'bags',
    label: 'Bags',
    icon: Handbag,
    href: '/shop?category=bags',
    tileClass: 'bg-green text-green-foreground',
    iconClass: 'bg-background text-green-text',
    focusClass: 'focus-visible:outline-paper',
  },
]

export function CategoryTiles() {
  const { state } = useMarketplace()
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

      <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
        {TILES.map((tile) => {
          const Icon = tile.icon
          const count =
            tile.id === 'all'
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
