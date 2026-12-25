'use client'

import { Heart, Menu, Tag } from 'lucide-react'

import { cn } from '@/lib/utils'
import { categoryCount } from '@/lib/products'
import { CATEGORY_TILES } from '@/components/storefront/categories'
import { Logo } from '@/components/storefront/logo'
import { SearchBox } from '@/components/storefront/search-box'
import { useStorefront } from '@/components/storefront/storefront-context'

export function SiteHeader() {
  const {
    category,
    collection,
    chooseCategory,
    openSaved,
    openSell,
    setMenuOpen,
    savedIds,
    searchInputRef,
  } = useStorefront()
  const savedCount = savedIds.length

  return (
    <>
      <div className="bg-ink text-paper">
        <div className="mx-auto flex h-9 max-w-6xl items-center justify-between gap-4 px-4 text-xs font-semibold sm:px-6">
          <p className="flex items-center gap-2">
            <span className="inline-block size-1.5 rounded-full bg-gold" aria-hidden="true" />
            New drops every Friday, 9am
          </p>
          <ul className="hidden items-center gap-5 text-paper/85 md:flex">
            <li>Pay with MoMo or card</li>
            <li className="hidden lg:block">Free pick-up in Accra &amp; Kumasi</li>
            <li>Nationwide delivery</li>
          </ul>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b-2 border-ink bg-paper">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2.5 py-2.5 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-x-6 md:py-0">
            <Logo className="col-start-1 row-start-1 md:h-16" />

            <SearchBox
              inputRef={searchInputRef}
              className="col-span-2 row-start-2 md:col-span-1 md:col-start-2 md:row-start-1 md:mx-auto md:w-full md:max-w-xl"
            />

            <div className="col-start-2 row-start-1 flex items-center gap-1.5 sm:gap-2 md:col-start-3 md:h-16">
              <button
                type="button"
                onClick={openSaved}
                aria-label={savedCount > 0 ? `Saved items, ${savedCount} saved` : 'Saved items'}
                className="relative inline-flex h-10 items-center gap-2 rounded-lg border-2 border-ink bg-paper px-2.5 font-bold text-ink transition-colors hover:bg-gold/60"
              >
                <Heart
                  className={cn('size-[18px]', savedCount > 0 && 'fill-red text-red')}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Saved</span>
                <span
                  className={cn(
                    'grid h-5 min-w-5 place-items-center rounded-md px-1 text-xs font-extrabold tabular-nums',
                    savedCount > 0 ? 'bg-ink text-paper' : 'bg-ink/10 text-ink',
                  )}
                >
                  {savedCount}
                </span>
              </button>

              <button
                type="button"
                onClick={openSell}
                className="hidden h-10 items-center gap-1.5 rounded-lg border-2 border-ink bg-gold px-3.5 text-sm font-extrabold text-ink shadow-hard-sm transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none sm:inline-flex"
              >
                <Tag className="size-4" aria-hidden="true" />
                Sell
              </button>

              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open menu"
                className="grid size-10 place-items-center rounded-lg border-2 border-ink bg-paper text-ink transition-colors hover:bg-gold/60 md:hidden"
              >
                <Menu className="size-5" aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label="Clothing categories"
              className="hidden md:col-span-3 md:row-start-2 md:flex md:h-11 md:items-center md:gap-1"
            >
              {CATEGORY_TILES.map((tile) => {
                const active = category === tile.id && collection === null
                return (
                  <button
                    key={tile.id}
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => chooseCategory(tile.id)}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-bold transition-colors',
                      active ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/10',
                    )}
                  >
                    {tile.label}
                    <span
                      className={cn(
                        'text-xs font-bold tabular-nums',
                        active ? 'text-gold' : 'text-ink/65',
                      )}
                    >
                      {categoryCount(tile.id)}
                    </span>
                  </button>
                )
              })}
              <span className="ml-auto flex items-center gap-2 text-[13px] font-semibold text-ink/75">
                <span className="inline-block size-2 rounded-full bg-green" aria-hidden="true" />
                Sorted and listed in Accra &amp; Kumasi
              </span>
            </nav>
          </div>
        </div>
      </header>
    </>
  )
}
