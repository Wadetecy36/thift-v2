
import { useMemo, useState } from 'react'
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import {
  ArrowLeft,
  ArrowRight,
  LayoutGrid,
  List,
  PackageSearch,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'

import { cn } from '@/v0/lib/utils'
import {
  CATEGORIES,
  CATEGORY_LABELS,
  CONDITIONS,
  SIZE_OPTIONS,
  formatDate,
  formatPrice,
  formatSize,
  matchesProductQuery,
} from '@/v0/lib/format'
import type { Category, Condition, SortKey } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { ConditionBadge } from '@/v0/components/ui-kit/badge'
import { Button, textLinkClass } from '@/v0/components/ui-kit/button'
import { Modal } from '@/v0/components/ui-kit/dialog'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import {
  Checkbox,
  SegmentedControl,
  SelectShell,
  inputClass,
  selectClass,
} from '@/v0/components/ui-kit/field'
import { ProductCard } from './product-card'

const PAGE_SIZE = 12

type PriceKey = 'all' | 'under-50' | '50-100' | '100-150' | 'over-150'
type ViewMode = 'grid' | 'list'

type ShopFilters = {
  query: string
  category: Category | 'all'
  condition: Condition | 'any'
  size: string
  price: PriceKey
  inStockOnly: boolean
  sort: SortKey
  view: ViewMode
}

const PRICE_OPTIONS: { value: PriceKey; label: string }[] = [
  { value: 'all', label: 'Any price' },
  { value: 'under-50', label: 'Under GH₵ 50' },
  { value: '50-100', label: 'GH₵ 50 – 100' },
  { value: '100-150', label: 'GH₵ 100 – 150' },
  { value: 'over-150', label: 'Over GH₵ 150' },
]

function inPriceRange(price: number, key: PriceKey): boolean {
  switch (key) {
    case 'under-50':
      return price < 50
    case '50-100':
      return price >= 50 && price < 100
    case '100-150':
      return price >= 100 && price <= 150
    case 'over-150':
      return price > 150
    default:
      return true
  }
}

const SORTERS: Record<SortKey, (a: { hoursAgo: number; price: number }, b: { hoursAgo: number; price: number }) => number> = {
  newest: (a, b) => a.hoursAgo - b.hoursAgo,
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
}

export function ShopView({
  initialQuery,
  initialCategory,
}: {
  initialQuery: string
  initialCategory: string
}) {
  const { state, backend, catalogLoading, catalogError, catalogSource, refreshCatalog } =
    useMarketplace()
  const { toast } = useToast()
  const [filters, setFilters] = useState<ShopFilters>({
    query: initialQuery,
    category: CATEGORIES.includes(initialCategory as Category)
      ? (initialCategory as Category)
      : 'all',
    condition: 'any',
    size: 'all',
    price: 'all',
    inStockOnly: false,
    sort: 'newest',
    view: 'grid',
  })
  const [page, setPage] = useState(1)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  const live = useMemo(
    () => state.products.filter((product) => product.published && !product.archived),
    [state.products],
  )
  const loadingCatalog = catalogLoading && live.length === 0
  const catalogFailed = Boolean(catalogError) && live.length === 0

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: live.length }
    for (const category of CATEGORIES) {
      counts[category] = live.filter((product) => product.category === category).length
    }
    return counts
  }, [live])

  const availableSizes = useMemo(() => {
    const present = new Set(live.map((product) => product.size))
    const ordered = SIZE_OPTIONS.filter((size) => present.has(size))
    const extras = Array.from(present).filter((size) => !SIZE_OPTIONS.includes(size))
    return [...ordered, ...extras]
  }, [live])

  const results = useMemo(() => {
    return live
      .filter((product) => {
        if (filters.query.trim() && !matchesProductQuery(product, filters.query)) return false
        if (filters.category !== 'all' && product.category !== filters.category) return false
        if (filters.condition !== 'any' && product.condition !== filters.condition) return false
        if (filters.size !== 'all' && product.size !== filters.size) return false
        if (!inPriceRange(product.price, filters.price)) return false
        if (filters.inStockOnly && product.stock < 1) return false
        return true
      })
      .sort(SORTERS[filters.sort])
  }, [live, filters])

  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageItems = results.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const activeCount =
    (filters.query.trim() ? 1 : 0) +
    (filters.category !== 'all' ? 1 : 0) +
    (filters.condition !== 'any' ? 1 : 0) +
    (filters.size !== 'all' ? 1 : 0) +
    (filters.price !== 'all' ? 1 : 0) +
    (filters.inStockOnly ? 1 : 0)

  function update(patch: Partial<ShopFilters>) {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(1)
  }

  function clearAll() {
    setFilters((current) => ({
      ...current,
      query: '',
      category: 'all',
      condition: 'any',
      size: 'all',
      price: 'all',
      inStockOnly: false,
    }))
    setPage(1)
  }

  async function addToCart(productId: string, name: string) {
    try {
      await backend.addToCart(productId)
      toast(`Added to cart — ${name}`)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not add this piece to your cart.', 'error')
    }
  }

  const chips: { key: string; label: string; clear: () => void }[] = []
  if (filters.query.trim()) {
    chips.push({ key: 'query', label: `“${filters.query.trim()}”`, clear: () => update({ query: '' }) })
  }
  if (filters.category !== 'all') {
    chips.push({
      key: 'category',
      label: CATEGORY_LABELS[filters.category],
      clear: () => update({ category: 'all' }),
    })
  }
  if (filters.condition !== 'any') {
    chips.push({
      key: 'condition',
      label: filters.condition,
      clear: () => update({ condition: 'any' }),
    })
  }
  if (filters.size !== 'all') {
    chips.push({ key: 'size', label: formatSize(filters.size), clear: () => update({ size: 'all' }) })
  }
  if (filters.price !== 'all') {
    chips.push({
      key: 'price',
      label: PRICE_OPTIONS.find((option) => option.value === filters.price)?.label ?? 'Price',
      clear: () => update({ price: 'all' }),
    })
  }
  if (filters.inStockOnly) {
    chips.push({ key: 'stock', label: 'In stock only', clear: () => update({ inStockOnly: false }) })
  }

  const filterPanel = (
    <FilterPanel
      filters={filters}
      update={update}
      categoryCounts={categoryCounts}
      hideCounts={loadingCatalog || catalogFailed}
      availableSizes={availableSizes}
      activeCount={activeCount}
      onClear={clearAll}
    />
  )

  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-7 sm:px-6 sm:pt-9">
      <nav aria-label="Breadcrumb" className="text-xs font-bold text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          Home
        </Link>
        <span aria-hidden="true" className="mx-1.5">
          /
        </span>
        <span className="text-foreground">Shop</span>
      </nav>

      <header className="mt-2">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
          The whole stall
        </p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-balance font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
            {filters.category === 'all'
              ? 'Shop all pieces'
              : `Shop ${CATEGORY_LABELS[filters.category].toLowerCase()}`}
          </h1>
          <p className="text-sm font-semibold text-muted-foreground">
            {loadingCatalog
              ? 'Loading catalogue…'
              : catalogFailed
                ? 'Catalogue unavailable right now'
                : `${live.length} ${live.length === 1 ? 'piece' : 'pieces'} · one of each · cash on delivery`}
          </p>
        </div>
      </header>

      <div className="mt-5 flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-8">
        <aside className="hidden w-56 shrink-0 lg:sticky lg:top-36 lg:block">{filterPanel}</aside>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <label htmlFor="shop-search" className="sr-only">
                Search pieces in the catalogue
              </label>
              <input
                id="shop-search"
                type="search"
                value={filters.query}
                onChange={(event) => update({ query: event.target.value })}
                placeholder="Search this catalogue…"
                className={`${inputClass} h-11 pl-9`}
              />
            </div>

            <div className="ml-auto flex items-center gap-2">
              <Button
                variant="outline"
                size="md"
                className="lg:hidden"
                onClick={() => setMobileFiltersOpen(true)}
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                Filters
                {activeCount > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-md bg-gold px-1 text-xs font-extrabold text-ink">
                    {activeCount}
                  </span>
                )}
              </Button>

              <SelectShell className="hidden w-40 sm:block lg:w-44">
                <label htmlFor="shop-sort" className="sr-only">
                  Sort pieces
                </label>
                <select
                  id="shop-sort"
                  value={filters.sort}
                  onChange={(event) => update({ sort: event.target.value as SortKey })}
                  className={`${selectClass} h-11 text-sm`}
                >
                  <option value="newest">Newest first</option>
                  <option value="price-asc">Price: low to high</option>
                  <option value="price-desc">Price: high to low</option>
                </select>
              </SelectShell>

              <div className="hidden sm:block">
                <SegmentedControl<ViewMode>
                  label="Choose layout"
                  value={filters.view}
                  onChange={(view) => update({ view })}
                  options={[
                    {
                      value: 'grid',
                      label: 'Grid',
                      icon: <LayoutGrid className="size-3.5" aria-hidden="true" />,
                    },
                    {
                      value: 'list',
                      label: 'List',
                      icon: <List className="size-3.5" aria-hidden="true" />,
                    },
                  ]}
                />
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 sm:hidden">
            <SelectShell className="min-w-0 flex-1">
              <label htmlFor="shop-sort-mobile" className="sr-only">
                Sort pieces
              </label>
              <select
                id="shop-sort-mobile"
                value={filters.sort}
                onChange={(event) => update({ sort: event.target.value as SortKey })}
                className={`${selectClass} h-11 text-sm`}
              >
                <option value="newest">Newest first</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
              </select>
            </SelectShell>
          </div>

          {chips.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {chips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1 rounded-full border-2 border-line bg-surface py-0.5 pl-2.5 pr-1 text-xs font-bold"
                >
                  {chip.label}
                  <button
                    type="button"
                    onClick={chip.clear}
                    aria-label={`Remove filter: ${chip.label}`}
                    className="grid size-7 place-items-center rounded-full hover:bg-gold hover:text-ink"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={clearAll}
                className="text-xs font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
              >
                Clear all
              </button>
            </div>
          )}

          <p aria-live="polite" className="mt-4 text-sm font-semibold text-muted-foreground">
            {loadingCatalog
              ? 'Loading pieces…'
              : catalogFailed
                ? 'Could not load listings'
                : results.length === 0
                  ? live.length === 0
                    ? 'No listings published yet'
                    : 'No pieces match those filters'
                  : `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, results.length)} of ${results.length} pieces`}
          </p>

          {loadingCatalog ? (
            <div
              role="status"
              aria-label="Loading pieces"
              className="mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3"
            >
              {Array.from({ length: 6 }).map((_, index) => (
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
              title="No pieces match those filters"
              description="Try a wider price range, another size, or clear everything to see the full stall."
              className="mt-5"
              action={
                <Button variant="outline" onClick={clearAll}>
                  Clear all filters
                </Button>
              }
            />
          ) : filters.view === 'grid' ? (
            <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3">
              {pageItems.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  priority={currentPage === 1 && index < 2}
                />
              ))}
            </div>
          ) : (
            <ul className="mt-5 space-y-4">
              {pageItems.map((product) => (
                <li
                  key={product.id}
                  className="flex gap-3 rounded-lg border-2 border-line/20 bg-surface p-3 sm:gap-4 sm:p-4"
                >
                  <Link
                    href={`/product/${product.id}`}
                    className="relative block aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-md border-2 border-line/15 bg-line/5 sm:w-28"
                    aria-label={`View ${product.name}`}
                  >
                    <Image
                      src={product.image}
                      alt=""
                      fill
                      sizes="112px"
                      className="object-cover"
                    />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-start sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
                        {product.brand} · {CATEGORY_LABELS[product.category]}
                      </p>
                      <h2 className="mt-0.5 font-display text-[17px] font-bold leading-snug tracking-[-0.01em]">
                        <Link
                          href={`/product/${product.id}`}
                          className="decoration-gold decoration-[3px] underline-offset-[3px] hover:underline"
                        >
                          {product.name}
                        </Link>
                      </h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                        <ConditionBadge condition={product.condition} />
                        <span>{formatSize(product.size)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{product.location}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDate(product.listed)}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <p className="font-display text-xl font-extrabold tracking-[-0.02em]">
                        {formatPrice(product.price)}
                      </p>
                      <Button
                        variant={product.stock > 0 ? 'primary' : 'outline'}
                        size="sm"
                        disabled={product.stock < 1}
                        onClick={() => addToCart(product.id, product.name)}
                      >
                        {product.stock > 0 ? 'Add to cart' : 'Sold out'}
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {pageCount > 1 && (
            <nav
              aria-label="Catalogue pages"
              className="mt-9 flex items-center justify-center gap-3"
            >
              <Button
                variant="outline"
                size="md"
                disabled={currentPage === 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Previous
              </Button>
              <span className="text-sm font-extrabold tabular-nums">
                Page {currentPage} of {pageCount}
              </span>
              <Button
                variant="outline"
                size="md"
                disabled={currentPage === pageCount}
                onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              >
                Next
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </nav>
          )}

          <p className="mt-8 text-center text-xs font-semibold text-muted-foreground">
            Looking for something specific?{' '}
            <Link href="/account/messages" className={textLinkClass}>
              Message the store
            </Link>{' '}
            and we will check the stall.
          </p>
        </div>
      </div>

      <Modal
        open={mobileFiltersOpen}
        onOpenChange={setMobileFiltersOpen}
        title="Filters"
        description="Narrow down the catalogue, then close to see the results."
        size="sm"
      >
        {filterPanel}
        <Button variant="primary" size="lg" className="mt-5 w-full" onClick={() => setMobileFiltersOpen(false)}>
          Show {results.length} {results.length === 1 ? 'piece' : 'pieces'}
        </Button>
      </Modal>
    </div>
  )
}

function FilterPanel({
  filters,
  update,
  categoryCounts,
  hideCounts,
  availableSizes,
  activeCount,
  onClear,
}: {
  filters: ShopFilters
  update: (patch: Partial<ShopFilters>) => void
  categoryCounts: Record<string, number>
  hideCounts: boolean
  availableSizes: string[]
  activeCount: number
  onClear: () => void
}) {
  return (
    <div className="space-y-5 rounded-xl border-2 border-line/20 bg-surface p-4 lg:border-0 lg:bg-transparent lg:p-0">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold tracking-[-0.01em]">Refine</h2>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
          >
            Clear all ({activeCount})
          </button>
        )}
      </div>

      <fieldset>
        <legend className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
          Category
        </legend>
        <div className="mt-2 space-y-1">
          {(['all', ...CATEGORIES] as const).map((category) => {
            const active = filters.category === category
            return (
              <button
                key={category}
                type="button"
                aria-pressed={active}
                onClick={() => update({ category })}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-md border-2 px-2.5 py-2 text-left text-sm font-bold transition-colors',
                  active
                    ? 'border-line bg-inverse text-inverse-foreground'
                    : 'border-transparent text-foreground hover:bg-line/10',
                )}
              >
                <span>{category === 'all' ? 'All items' : CATEGORY_LABELS[category]}</span>
                <span
                  className={cn(
                    'text-xs font-bold tabular-nums',
                    active ? 'text-gold' : 'text-muted-foreground',
                  )}
                >
                  {hideCounts ? '—' : (categoryCounts[category] ?? 0)}
                </span>
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
          Condition
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(['any', ...CONDITIONS] as const).map((condition) => {
            const active = filters.condition === condition
            return (
              <button
                key={condition}
                type="button"
                aria-pressed={active}
                onClick={() => update({ condition })}
                className={cn(
                  'h-9 rounded-md border-2 px-3 text-sm font-bold transition-colors',
                  active
                    ? 'border-line bg-inverse text-inverse-foreground'
                    : 'border-line bg-surface text-foreground hover:bg-gold hover:text-ink',
                )}
              >
                {condition === 'any' ? 'Any' : condition}
              </button>
            )
          })}
        </div>
      </fieldset>

      <div>
        <label
          htmlFor="filter-size"
          className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground"
        >
          Size
        </label>
        <SelectShell className="mt-2">
          <select
            id="filter-size"
            value={filters.size}
            onChange={(event) => update({ size: event.target.value })}
            className={`${selectClass} h-10 text-sm`}
          >
            <option value="all">Any size</option>
            {availableSizes.map((size) => (
              <option key={size} value={size}>
                {formatSize(size)}
              </option>
            ))}
          </select>
        </SelectShell>
      </div>

      <div>
        <label
          htmlFor="filter-price"
          className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground"
        >
          Price
        </label>
        <SelectShell className="mt-2">
          <select
            id="filter-price"
            value={filters.price}
            onChange={(event) => update({ price: event.target.value as PriceKey })}
            className={`${selectClass} h-10 text-sm`}
          >
            {PRICE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </SelectShell>
      </div>

      <Checkbox
        id="filter-in-stock"
        label="In stock only"
        description="Hide pieces that have sold."
        checked={filters.inStockOnly}
        onChange={(inStockOnly) => update({ inStockOnly })}
      />
    </div>
  )
}
