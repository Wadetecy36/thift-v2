'use client'

import { cn } from '@/lib/utils'
import { PRODUCTS, categoryCount } from '@/lib/products'
import { CATEGORY_TILES } from '@/components/storefront/categories'
import { useStorefront } from '@/components/storefront/storefront-context'

export function CategoryTiles() {
  const { category, collection, chooseCategory } = useStorefront()

  return (
    <section aria-labelledby="categories-heading" className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2
            id="categories-heading"
            className="font-display text-2xl font-extrabold tracking-[-0.02em] sm:text-[1.75rem]"
          >
            Shop by category
          </h2>
          <p className="mt-1 text-sm font-medium text-ink/75 sm:text-[15px]">
            {PRODUCTS.length} pieces landed this week. Tap a category to see what&apos;s inside.
          </p>
        </div>
        <button
          type="button"
          onClick={() => chooseCategory('all')}
          className="hidden text-sm font-bold text-ink underline decoration-2 underline-offset-4 hover:decoration-gold hover:decoration-[3px] sm:inline"
        >
          View all items
        </button>
      </div>

      <div className="no-scrollbar -mx-4 mt-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-6">
        {CATEGORY_TILES.map((tile) => {
          const active = category === tile.id && collection === null
          const count = categoryCount(tile.id)
          const Icon = tile.icon

          return (
            <button
              key={tile.id}
              type="button"
              aria-pressed={active}
              onClick={() => chooseCategory(tile.id)}
              className={cn(
                'group flex min-w-[8.75rem] snap-start flex-col items-start gap-3 rounded-lg border-2 border-ink p-3.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-hard active:translate-y-0 active:shadow-hard-sm sm:min-w-0 sm:p-4',
                active ? 'bg-ink text-paper shadow-hard' : tile.tileClass,
              )}
            >
              <span
                className={cn(
                  'grid size-10 place-items-center rounded-[8px] border-2 border-ink',
                  active ? 'border-gold bg-gold text-ink' : tile.iconClass,
                )}
              >
                <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
              </span>
              <span className="block">
                <span className="block font-display text-lg font-extrabold leading-tight tracking-[-0.01em]">
                  {tile.label}
                </span>
                <span
                  className={cn(
                    'mt-0.5 block text-xs font-semibold sm:text-[13px]',
                    active ? 'text-paper/85' : tile.metaClass,
                  )}
                >
                  {count} {count === 1 ? 'piece' : 'pieces'}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
