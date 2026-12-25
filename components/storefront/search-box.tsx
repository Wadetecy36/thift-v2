'use client'

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import Image from 'next/image'
import { ArrowRight, Search, X } from 'lucide-react'

import { cn } from '@/lib/utils'
import {
  CATEGORY_LABELS,
  POPULAR_SEARCHES,
  formatPrice,
  searchProducts,
} from '@/lib/products'
import { useStorefront } from '@/components/storefront/storefront-context'

const LISTBOX_ID = 'search-suggestions'
const MAX_SUGGESTIONS = 4

export function SearchBox({
  inputRef,
  className,
}: {
  inputRef: RefObject<HTMLInputElement | null>
  className?: string
}) {
  const { query, setQuery, submitSearch, openQuickView } = useStorefront()
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)

  const trimmed = query.trim()
  const matches = useMemo(() => (trimmed ? searchProducts(trimmed) : []), [trimmed])
  const suggestions = matches.slice(0, MAX_SUGGESTIONS)
  const showSuggestions = trimmed !== '' && suggestions.length > 0

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  function handleChange(value: string) {
    setQuery(value)
    setActiveIndex(-1)
    setOpen(true)
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    // CJK IME composition: Enter confirms the candidate, it should not submit.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return

    if (event.key === 'ArrowDown') {
      if (!open) {
        setOpen(true)
        return
      }
      if (!showSuggestions) return
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % suggestions.length)
      return
    }

    if (event.key === 'ArrowUp') {
      if (!showSuggestions) return
      event.preventDefault()
      setActiveIndex((index) => (index <= 0 ? suggestions.length - 1 : index - 1))
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()
      if (showSuggestions && activeIndex >= 0 && suggestions[activeIndex]) {
        setOpen(false)
        setActiveIndex(-1)
        openQuickView(suggestions[activeIndex].id)
        return
      }
      setOpen(false)
      setActiveIndex(-1)
      submitSearch()
      event.currentTarget.blur()
      return
    }

    if (event.key === 'Escape') {
      setOpen(false)
      setActiveIndex(-1)
    }
  }

  function applySearch() {
    setOpen(false)
    setActiveIndex(-1)
    submitSearch()
    inputRef.current?.blur()
  }

  function showAllResults() {
    setOpen(false)
    setActiveIndex(-1)
    submitSearch()
    inputRef.current?.blur()
  }

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          applySearch()
        }}
      >
        <label htmlFor="site-search" className="sr-only">
          Search clothes, brands and sizes
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink/70"
            aria-hidden="true"
          />
          <input
            id="site-search"
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => handleChange(event.target.value)}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder="Search jeans, Nike, size L…"
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            aria-controls={open && showSuggestions ? LISTBOX_ID : undefined}
            aria-activedescendant={
              showSuggestions && activeIndex >= 0 ? `search-option-${suggestions[activeIndex].id}` : undefined
            }
            className="h-12 w-full rounded-lg border-2 border-ink bg-paper pl-11 pr-[6.25rem] text-base font-medium text-ink shadow-[3px_3px_0_0_var(--gold)] transition-shadow placeholder:text-ink/65 focus:shadow-hard sm:pr-[6.5rem]"
          />
          {query !== '' && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setActiveIndex(-1)
                inputRef.current?.focus()
              }}
              aria-label="Clear search"
              className="absolute right-[5.4rem] top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-ink/70 transition-colors hover:bg-ink/10 hover:text-ink sm:right-[5.75rem]"
            >
              <X className="size-[18px]" aria-hidden="true" />
            </button>
          )}
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 inline-flex h-9 -translate-y-1/2 items-center gap-1.5 rounded-md bg-ink px-3 text-sm font-bold text-paper transition-colors hover:bg-ink/90 active:translate-x-0.5 sm:px-3.5"
          >
            <Search className="size-4 sm:hidden" aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
            <span className="sr-only sm:hidden">Search</span>
          </button>
        </div>
      </form>

      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden rounded-lg border-2 border-ink bg-paper shadow-hard">
          {showSuggestions ? (
            <>
              <p className="flex items-center justify-between px-4 pb-1 pt-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink/70">
                <span>Matches</span>
                <span className="tabular-nums">{matches.length} found</span>
              </p>
              <ul id={LISTBOX_ID} role="listbox" aria-label="Matching items" className="py-1">
                {suggestions.map((product, index) => (
                  <li
                    key={product.id}
                    id={`search-option-${product.id}`}
                    role="option"
                    aria-selected={index === activeIndex}
                  >
                    <button
                      type="button"
                      tabIndex={-1}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setOpen(false)
                        setActiveIndex(-1)
                        openQuickView(product.id)
                      }}
                      onMouseEnter={() => setActiveIndex(index)}
                      className={cn(
                        'flex w-full items-center gap-3 px-3 py-2 text-left',
                        index === activeIndex && 'bg-gold/45',
                      )}
                    >
                      <span className="relative block h-12 w-10 shrink-0 overflow-hidden rounded-[3px] border border-ink/15 bg-ink/5">
                        <Image
                          src={product.image}
                          alt=""
                          fill
                          sizes="40px"
                          className="object-cover"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold">{product.name}</span>
                        <span className="block truncate text-xs font-medium text-ink/70">
                          {product.brand} · {CATEGORY_LABELS[product.category]} · {product.size}
                        </span>
                      </span>
                      <span className="shrink-0 font-display text-sm font-extrabold">
                        {formatPrice(product.price)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={showAllResults}
                className="flex w-full items-center justify-between gap-2 border-t-2 border-ink/10 bg-gold px-4 py-2.5 text-sm font-extrabold text-ink transition-colors hover:bg-gold/85"
              >
                <span>See all {matches.length} results</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </>
          ) : trimmed !== '' ? (
            <div className="px-4 py-5">
              <p className="text-sm font-extrabold">Nothing matches “{trimmed}” yet</p>
              <p className="mt-1 text-sm font-medium text-ink/75">
                Try a brand, item or size — like “denim”, “dress” or “EU 42”.
              </p>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setQuery('')
                  setActiveIndex(-1)
                  inputRef.current?.focus()
                }}
                className="mt-3 text-sm font-extrabold underline decoration-2 underline-offset-4 hover:decoration-gold"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="px-4 py-4">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink/70">
                Popular right now
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {POPULAR_SEARCHES.map((term) => (
                  <button
                    key={term}
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setQuery(term)
                      setActiveIndex(-1)
                      inputRef.current?.focus()
                    }}
                    className="rounded-full border-2 border-ink bg-paper px-3 py-1 text-sm font-bold text-ink transition-colors hover:bg-gold"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
