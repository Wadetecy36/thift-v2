'use client'

import { Heart, Home, Search, Tag } from 'lucide-react'

import { useStorefront } from '@/components/storefront/storefront-context'

export function MobileTabBar() {
  const { focusSearch, openSaved, openSell, savedIds } = useStorefront()
  const savedCount = savedIds.length

  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-ink bg-paper pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        <li>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex w-full flex-col items-center gap-1 px-2 pb-2 pt-2.5 text-[11px] font-bold text-ink"
          >
            <Home className="size-5" aria-hidden="true" />
            Home
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={focusSearch}
            className="flex w-full flex-col items-center gap-1 px-2 pb-2 pt-2.5 text-[11px] font-bold text-ink"
          >
            <Search className="size-5" aria-hidden="true" />
            Search
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={openSell}
            className="flex w-full flex-col items-center gap-1 px-2 pb-2 pt-2.5 text-[11px] font-bold text-ink"
          >
            <span className="grid size-9 place-items-center rounded-lg border-2 border-ink bg-gold shadow-hard-sm">
              <Tag className="size-[18px]" aria-hidden="true" />
            </span>
            Sell
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={openSaved}
            aria-label={savedCount > 0 ? `Saved items, ${savedCount} saved` : 'Saved items'}
            className="flex w-full flex-col items-center gap-1 px-2 pb-2 pt-2.5 text-[11px] font-bold text-ink"
          >
            <span className="relative">
              <Heart
                className={savedCount > 0 ? 'size-5 fill-red text-red' : 'size-5'}
                aria-hidden="true"
              />
              {savedCount > 0 && (
                <span className="absolute -right-2.5 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1 text-[10px] font-extrabold leading-none text-paper tabular-nums">
                  {savedCount}
                </span>
              )}
            </span>
            Saved
          </button>
        </li>
      </ul>
    </nav>
  )
}
