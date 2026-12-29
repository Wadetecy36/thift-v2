
import { useMemo, useState } from 'react'
import Link from '@/v0/shims/link'
import { ArrowRight, PackageSearch } from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import { CONDITIONS } from '@/v0/lib/format'
import type { Condition, SortKey } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { Button, textLinkClass } from '@/v0/components/ui-kit/button'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { SelectShell, selectClass } from '@/v0/components/ui-kit/field'
import { ProductCard } from './product-card'

const PAGE_SIZE = 8

const SORTERS: Record<SortKey, (a: { hoursAgo: number; price: number }, b: { hoursAgo: number; price: number }) => number> = {
  newest: (a, b) => a.hoursAgo - b.hoursAgo,
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
}

export function HomeArrivals() {
  const { state, catalogLoading, catalogError, catalogSource, refreshCatalog } = useMarketplace()
  const [condition, setCondition] = useState<Condition | 'all'>('all')
  const [sort, setSort] = useState<SortKey>('newest')
  const [visible, setVisible] = useState(PAGE_SIZE)

  const live = useMemo(
    () =>
      state.products.filter(
        (product) => product.published && !product.archived && product.stock > 0,
      ),
    [state.products],
  )
  const results = useMemo(() => {
    return live
      .filter((product) => condition === 'all' || product.condition === condition)
      .sort(SORTERS[sort])
  }, [live, condition, sort])
  const loadingCatalog = catalogLoading && live.length === 0
  const catalogFailed = Boolean(catalogError) && live.length === 0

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
        {loadingCatalog
          ? 'Loading pieces…'
          : catalogFailed
            ? 'Could not load listings'
            : `Showing ${shown.length} of ${results.length} pieces`}
      </p>

      {loadingCatalog ? (
        <div
          role="status"
          aria-label="Loading new arrivals"
          className="mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4"
        >
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="animate-pulse space-y-2.5">
              <div className="aspect-[4/5] rounded-lg border-2 border-line/15 bg-line/10" />
              <div className="h-3 w-24 rounded bg-line/15" />
              <div className="h-4 w-4/5 rounded bg-line/15" />
              <div className="h-5 w-20 rounded bg-line/15" />
            </div>
          ))}
        </div>
      ) : catalogFailed ? (
        <EmptyState
          icon={PackageSearch}
          title="We couldn’t load the rack right now"
          description={catalogError ?? 'Could not load listings from the catalogue.'}
          className="mt-5"
          action={
            <Button variant="outline" onClick={() => void refreshCatalog()}>
              Try again
            </Button>
          }
        />
      ) : live.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title="No listings published yet"
          description={
            catalogSource === 'supabase'
              ? 'Published pieces will appear here as soon as the store adds new drops.'
              : 'There are no pieces available right now. Please check back soon.'
          }
          className="mt-5"
        />
      ) : results.length === 0 ? (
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
