'use client'

import { Dialog } from '@base-ui/react/dialog'
import { ChevronRight, Tag, X } from 'lucide-react'

import { cn } from '@/lib/utils'
import { categoryCount } from '@/lib/products'
import { CATEGORY_TILES } from '@/components/storefront/categories'
import { Logo } from '@/components/storefront/logo'
import { useStorefront } from '@/components/storefront/storefront-context'

export function MobileMenu() {
  const { menuOpen, setMenuOpen, category, collection, chooseCategory, openSell } = useStorefront()

  return (
    <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/60 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 left-0 z-50 flex w-[min(88vw,22rem)] flex-col border-r-2 border-ink bg-paper text-ink shadow-[6px_0_0_0_var(--ink)] transition-transform duration-300 ease-out data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full">
          <div className="flex items-center justify-between gap-3 border-b-2 border-ink px-4 py-3">
            <Logo onClick={() => setMenuOpen(false)} />
            <Dialog.Close
              aria-label="Close menu"
              className="grid size-10 shrink-0 place-items-center rounded-lg border-2 border-ink bg-paper text-ink transition-colors hover:bg-gold"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4">
            <Dialog.Title className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink/65">
              Shop by category
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              Pick a category to filter this week&apos;s new arrivals.
            </Dialog.Description>

            <ul className="mt-2.5 space-y-2">
              {CATEGORY_TILES.map((tile) => {
                const Icon = tile.icon
                const active = category === tile.id && collection === null
                const count = categoryCount(tile.id)

                return (
                  <li key={tile.id}>
                    <button
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => {
                        setMenuOpen(false)
                        chooseCategory(tile.id)
                      }}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg border-2 border-ink p-2.5 text-left transition-colors',
                        active ? 'bg-ink text-paper' : 'bg-paper hover:bg-gold/45',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-10 shrink-0 place-items-center rounded-[8px] border-2 border-ink',
                          active ? 'border-gold bg-gold text-ink' : tile.iconClass,
                        )}
                      >
                        <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-lg font-extrabold leading-tight">
                          {tile.label}
                        </span>
                        <span
                          className={cn(
                            'block text-xs font-semibold',
                            active ? 'text-paper/85' : tile.metaClass,
                          )}
                        >
                          {count} {count === 1 ? 'piece' : 'pieces'}
                        </span>
                      </span>
                      <ChevronRight
                        className={cn('size-5 shrink-0', active ? 'text-gold' : 'text-ink/45')}
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                )
              })}
            </ul>

            <div className="mt-5 border-t-2 border-ink/10 pt-4">
              <a
                href="#how-it-works"
                onClick={() => setMenuOpen(false)}
                className="flex items-center justify-between rounded-lg px-1 py-2.5 text-[15px] font-extrabold text-ink underline-offset-4 hover:underline"
              >
                How THRIFTED works
                <ChevronRight className="size-4 text-ink/50" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={openSell}
                className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border-2 border-ink bg-gold px-4 text-sm font-extrabold text-ink shadow-hard-sm transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
              >
                <Tag className="size-4" aria-hidden="true" />
                Sell with THRIFTED
              </button>
            </div>
          </div>

          <p className="border-t-2 border-ink bg-ink px-4 py-3 text-xs font-bold text-paper">
            New drops every Friday, 9am · Pay with MoMo
          </p>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
