'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, PackageSearch } from 'lucide-react'

import { cn } from '@/lib/utils'
import { CONDITIONS } from '@/lib/format'
import type { Condition, SortKey } from '@/lib/types'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { Button, textLinkClass } from '@/components/ui-kit/button'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { SelectShell, selectClass } from '@/components/ui-kit/field'
import { ProductCard } from './product-card'

const PAGE_SIZE = 8

const SORTERS: Record<SortKey, (a: { hoursAgo: number; price: number }, b: { hoursAgo: number; price: number }) => number> = {
  newest: (a, b) => a.hoursAgo - b.hoursAgo,
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
}

export function HomeArrivals() {
  const { state } = useMarketplace()
  const [condition, setCondition] = useState<Condition | 'all'>('all')
  const [sort, setSort] = useState<SortKey>('newest')
  const [visible, setVisible] = useState(PAGE_SIZE)

  const results = useMemo(() => {
    return state.products
      .filter(
        (product) =>
          product.published &&
          !product.archived &&
          product.stock > 0 &&
          (condition === 'all' || product.condition === condition),
      )
      .sort(SORTERS[sort])
  }, [state.products, condition, sort])

  const shown = results.slice(0, visible)

  return (
    <section
      id="new-arrivals"
      aria-labelledby="new-arrivals-heading"
      className="mx-auto max-w-6xl scroll-mt-32 px-4 pt-10 sm:px-6 sm:pt-12"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
            Fresh this week
          </p>
          <h2
            id="new-arrivals-heading"
            className="mt-1 font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl"
          >
            New arrivals
          </h2>
        </div>
        <Link href="/shop" className={cn(textLinkClass, 'inline-flex items-center gap-1.5 text-sm')}>
          View all pieces
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by condition">
          <button
            type="button"
            aria-pressed={condition === 'all'}
            onClick={() => {
              setCondition('all')
              setVisible(PAGE_SIZE)
            }}
            className={cn(
              'h-9 rounded-md border-2 px-3 text-sm font-bold transition-colors',
              condition === 'all'
                ? 'border-line bg-inverse text-inverse-foreground'
                : 'border-line bg-surface text-foreground hover:bg-gold hover:text-ink',
            )}
          >
            All conditions
          </button>
          {CONDITIONS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={condition === item}
              onClick={() => {
                setCondition(item)
                setVisible(PAGE_SIZE)
              }}
              className={cn(
                'h-9 rounded-md border-2 px-3 text-sm font-bold transition-colors',
                condition === item
                  ? 'border-line bg-inverse text-inverse-foreground'
                  : 'border-line bg-surface text-foreground hover:bg-gold hover:text-ink',
              )}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <label htmlFor="home-sort" className="text-xs font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
            Sort
          </label>
          <SelectShell className="w-44">
            <select
              id="home-sort"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              className={`${selectClass} h-10 text-sm`}
            >
              <option value="newest">Newest first</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </select>
          </SelectShell>
        </div>
      </div>

      <p aria-live="polite" className="mt-4 text-sm font-semibold text-muted-foreground">
        Showing {shown.length} of {results.length} pieces
      </p>

      {results.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title="No pieces match that condition"
          description="Try another condition or clear the filter to see everything that just landed."
          className="mt-5"
          action={
            <Button
              variant="outline"
              onClick={() => {
                setCondition('all')
                setVisible(PAGE_SIZE)
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4">
            {shown.map((product, index) => (
              <ProductCard key={product.id} product={product} priority={index < 2} />
            ))}
          </div>
          {visible < results.length && (
            <div className="mt-9 flex justify-center">
              <Button variant="outline" size="lg" onClick={() => setVisible((count) => count + PAGE_SIZE)}>
                Show {Math.min(PAGE_SIZE, results.length - visible)} more
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
