'use client'

import { ChevronDown, Plus, SlidersHorizontal, X } from 'lucide-react'

import { cn } from '@/lib/utils'
import { CATEGORY_LABELS, CONDITIONS, type Condition, type SortKey } from '@/lib/products'
import { ProductCard } from '@/components/storefront/product-card'
import { useStorefront } from '@/components/storefront/storefront-context'

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
]

export function NewArrivals() {
  const {
    query,
    category,
    condition,
    collection,
    sort,
    results,
    visibleCount,
    hasActiveFilters,
    setSort,
    chooseCondition,
    clearFilter,
    clearAllFilters,
    showMore,
  } = useStorefront()

  const trimmedQuery = query.trim()
  const visible = results.slice(0, visibleCount)
  const remaining = results.length - visible.length
  const activeFilterCount = [
    trimmedQuery !== '',
    category !== 'all',
    condition !== 'any',
    collection !== null,
  ].filter(Boolean).length

  return (
    <section
      id="new-arrivals"
      aria-labelledby="new-arrivals-heading"
      className="mx-auto max-w-6xl scroll-mt-[7.25rem] px-4 pt-10 sm:px-6 sm:pt-12"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-green">
            <span className="inline-block size-2 rounded-full bg-green" aria-hidden="true" />
            Just landed
          </p>
          <h2
            id="new-arrivals-heading"
            className="mt-1.5 font-display text-3xl font-extrabold tracking-[-0.025em] sm:text-4xl"
          >
            New arrivals
          </h2>
          <p className="mt-1.5 max-w-md text-[15px] font-medium text-ink/75">
            Sorted, washed and photographed by sellers across Ghana. New pieces every Friday.
          </p>
        </div>

        <div className="relative">
          <label htmlFor="sort-by" className="sr-only">
            Sort items
          </label>
          <select
            id="sort-by"
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="h-11 w-full min-w-[11.5rem] appearance-none rounded-lg border-2 border-ink bg-paper pl-3.5 pr-9 text-sm font-bold text-ink"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink"
            aria-hidden="true"
          />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by condition">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-ink/75">
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Condition
          </span>
          {(['any', ...CONDITIONS] as (Condition | 'any')[]).map((value) => {
            const active = condition === value
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => chooseCondition(value)}
                className={cn(
                  'inline-flex h-9 items-center rounded-full border-2 border-ink px-3.5 text-sm font-bold transition-colors',
                  active ? 'bg-ink text-paper' : 'bg-paper text-ink hover:bg-gold/60',
                )}
              >
                {value === 'any' ? 'Any condition' : value}
              </button>
            )
          })}
        </div>

        <p
          aria-live="polite"
          className="ml-auto text-sm font-bold text-ink/75 tabular-nums"
        >
          Showing {visible.length} of {results.length} {results.length === 1 ? 'item' : 'items'}
        </p>
      </div>

      {hasActiveFilters && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-[0.1em] text-ink/65">
            Filters
          </span>
          {trimmedQuery !== '' && (
            <FilterChip label={`Search: “${trimmedQuery}”`} onRemove={() => clearFilter('query')} />
          )}
          {collection !== null && (
            <FilterChip label="The Denim Drop" onRemove={() => clearFilter('collection')} />
          )}
          {category !== 'all' && (
            <FilterChip
              label={CATEGORY_LABELS[category]}
              onRemove={() => clearFilter('category')}
            />
          )}
          {condition !== 'any' && (
            <FilterChip label={condition} onRemove={() => clearFilter('condition')} />
          )}
          {activeFilterCount > 1 && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="ml-1 text-sm font-extrabold text-ink underline decoration-2 underline-offset-4 hover:decoration-gold hover:decoration-[3px]"
            >
              Clear all
            </button>
          )}
        </div>
      )}

      {results.length > 0 ? (
        <>
          <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4">
            {visible.map((product, index) => (
              <ProductCard key={product.id} product={product} priority={index < 2} />
            ))}
          </div>

          {remaining > 0 && (
            <div className="mt-9 flex justify-center">
              <button
                type="button"
                onClick={showMore}
                className="inline-flex h-12 items-center gap-2 rounded-lg border-2 border-ink bg-paper px-6 text-[15px] font-extrabold text-ink shadow-hard-sm transition-transform hover:bg-gold/60 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
              >
                <Plus className="size-4" aria-hidden="true" />
                Show {Math.min(remaining, 8)} more
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="mt-6 rounded-xl border-2 border-dashed border-ink/30 bg-ink/[0.03] px-6 py-12 text-center">
          <h3 className="font-display text-xl font-extrabold tracking-[-0.01em] sm:text-2xl">
            No pieces match that yet
          </h3>
          <p className="mx-auto mt-2 max-w-md text-[15px] font-medium leading-relaxed text-ink/75">
            {trimmedQuery !== ''
              ? `We couldn't find anything for “${trimmedQuery}” with these filters.`
              : 'Nothing is listed with these filters right now.'}{' '}
            Try a different brand, size or condition.
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-lg border-2 border-ink bg-gold px-5 text-sm font-extrabold text-ink shadow-hard-sm transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
          >
            Clear filters
          </button>
        </div>
      )}
    </section>
  )
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border-2 border-ink bg-gold py-0.5 pl-3 pr-1 text-sm font-bold text-ink">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter: ${label}`}
        className="grid size-6 place-items-center rounded-full transition-colors hover:bg-ink hover:text-paper"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </span>
  )
}
