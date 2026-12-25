'use client'

import {
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  PRODUCTS,
  matchesQuery,
  type Category,
  type CollectionId,
  type Condition,
  type Product,
  type SortKey,
} from '@/lib/products'

export const PAGE_SIZE = 8

type FilterKey = 'query' | 'category' | 'condition' | 'collection'

type StorefrontValue = {
  query: string
  category: Category | 'all'
  condition: Condition | 'any'
  collection: CollectionId | null
  sort: SortKey
  results: Product[]
  visibleCount: number
  hasActiveFilters: boolean
  savedIds: string[]
  savedProducts: Product[]
  quickViewProduct: Product | null
  savedOpen: boolean
  sellOpen: boolean
  menuOpen: boolean
  searchInputRef: RefObject<HTMLInputElement | null>
  setQuery: (value: string) => void
  setSort: (value: SortKey) => void
  chooseCategory: (value: Category | 'all') => void
  chooseCondition: (value: Condition | 'any') => void
  chooseCollection: (value: CollectionId) => void
  clearFilter: (key: FilterKey) => void
  clearAllFilters: () => void
  submitSearch: () => void
  showMore: () => void
  focusSearch: () => void
  toggleSaved: (id: string) => void
  openQuickView: (id: string) => void
  closeQuickView: () => void
  openSaved: () => void
  setSavedOpen: (open: boolean) => void
  openSell: () => void
  setSellOpen: (open: boolean) => void
  setMenuOpen: (open: boolean) => void
}

const SORTERS: Record<SortKey, (a: Product, b: Product) => number> = {
  newest: (a, b) => a.hoursAgo - b.hoursAgo,
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
}

const StorefrontContext = createContext<StorefrontValue | null>(null)

function scrollToArrivals() {
  const run = () => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById('new-arrivals')?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }
  run()
  // Sheets lock page scroll while open, so try once more after they close.
  window.setTimeout(run, 380)
}

export function StorefrontProvider({ children }: { children: ReactNode }) {
  const [query, setQueryState] = useState('')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [condition, setCondition] = useState<Condition | 'any'>('any')
  const [collection, setCollection] = useState<CollectionId | null>(null)
  const [sort, setSort] = useState<SortKey>('newest')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [savedIds, setSavedIds] = useState<string[]>([])
  const [quickViewId, setQuickViewId] = useState<string | null>(null)
  const [savedOpen, setSavedOpen] = useState(false)
  const [sellOpen, setSellOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const results = useMemo(() => {
    const filtered = PRODUCTS.filter(
      (product) =>
        (category === 'all' || product.category === category) &&
        (condition === 'any' || product.condition === condition) &&
        (collection === null || product.collection === collection) &&
        matchesQuery(product, query),
    )
    return filtered.sort(SORTERS[sort])
  }, [query, category, condition, collection, sort])

  const savedProducts = useMemo(
    () =>
      savedIds
        .map((id) => PRODUCTS.find((product) => product.id === id))
        .filter((product): product is Product => Boolean(product)),
    [savedIds],
  )

  const quickViewProduct = quickViewId
    ? (PRODUCTS.find((product) => product.id === quickViewId) ?? null)
    : null

  const hasActiveFilters =
    query.trim() !== '' || category !== 'all' || condition !== 'any' || collection !== null

  function resetPaging() {
    setVisibleCount(PAGE_SIZE)
  }

  function setQuery(value: string) {
    setQueryState(value)
    resetPaging()
  }

  function chooseCategory(value: Category | 'all') {
    setCategory(value)
    setCollection(null)
    resetPaging()
    scrollToArrivals()
  }

  function chooseCondition(value: Condition | 'any') {
    setCondition(value)
    resetPaging()
  }

  function chooseCollection(value: CollectionId) {
    setCollection(value)
    setCategory('all')
    setCondition('any')
    setQueryState('')
    resetPaging()
    scrollToArrivals()
  }

  function clearFilter(key: FilterKey) {
    if (key === 'query') setQueryState('')
    if (key === 'category') setCategory('all')
    if (key === 'condition') setCondition('any')
    if (key === 'collection') setCollection(null)
    resetPaging()
  }

  function clearAllFilters() {
    setQueryState('')
    setCategory('all')
    setCondition('any')
    setCollection(null)
    resetPaging()
  }

  function submitSearch() {
    scrollToArrivals()
  }

  function showMore() {
    setVisibleCount((count) => count + PAGE_SIZE)
  }

  function focusSearch() {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
    searchInputRef.current?.focus({ preventScroll: true })
  }

  function toggleSaved(id: string) {
    setSavedIds((current) =>
      current.includes(id) ? current.filter((savedId) => savedId !== id) : [...current, id],
    )
  }

  function openQuickView(id: string) {
    setSavedOpen(false)
    setMenuOpen(false)
    setQuickViewId(id)
  }

  function closeQuickView() {
    setQuickViewId(null)
  }

  function openSaved() {
    setMenuOpen(false)
    setSavedOpen(true)
  }

  function openSell() {
    setMenuOpen(false)
    setSellOpen(true)
  }

  const value: StorefrontValue = {
    query,
    category,
    condition,
    collection,
    sort,
    results,
    visibleCount,
    hasActiveFilters,
    savedIds,
    savedProducts,
    quickViewProduct,
    savedOpen,
    sellOpen,
    menuOpen,
    searchInputRef,
    setQuery,
    setSort,
    chooseCategory,
    chooseCondition,
    chooseCollection,
    clearFilter,
    clearAllFilters,
    submitSearch,
    showMore,
    focusSearch,
    toggleSaved,
    openQuickView,
    closeQuickView,
    openSaved,
    setSavedOpen,
    openSell,
    setSellOpen,
    setMenuOpen,
  }

  return <StorefrontContext.Provider value={value}>{children}</StorefrontContext.Provider>
}

export function useStorefront(): StorefrontValue {
  const context = useContext(StorefrontContext)
  if (!context) {
    throw new Error('useStorefront must be used inside a StorefrontProvider')
  }
  return context
}
