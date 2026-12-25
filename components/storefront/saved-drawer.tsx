'use client'

import Image from 'next/image'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowRight, Heart, X } from 'lucide-react'

import { formatPrice } from '@/lib/products'
import { useStorefront } from '@/components/storefront/storefront-context'

export function SavedDrawer() {
  const { savedOpen, setSavedOpen, savedProducts, toggleSaved, openQuickView, chooseCategory } =
    useStorefront()
  const total = savedProducts.reduce((sum, product) => sum + product.price, 0)

  return (
    <Dialog.Root open={savedOpen} onOpenChange={setSavedOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/60 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 right-0 z-50 flex w-[min(92vw,26rem)] flex-col border-l-2 border-ink bg-paper text-ink shadow-[-6px_0_0_0_var(--ink)] transition-transform duration-300 ease-out data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full">
          <div className="flex items-center justify-between gap-3 border-b-2 border-ink px-4 py-3.5 sm:px-5">
            <div>
              <Dialog.Title className="font-display text-xl font-extrabold tracking-[-0.02em]">
                Saved items
              </Dialog.Title>
              <Dialog.Description className="text-sm font-semibold text-ink/70">
                {savedProducts.length === 0
                  ? 'Tap a heart on anything you like.'
                  : `${savedProducts.length} ${savedProducts.length === 1 ? 'piece' : 'pieces'} waiting for you.`}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close saved items"
              className="grid size-10 shrink-0 place-items-center rounded-lg border-2 border-ink bg-paper text-ink transition-colors hover:bg-gold"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>

          {savedProducts.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-6 py-10 text-center">
              <span className="grid size-14 place-items-center rounded-full border-2 border-ink bg-gold">
                <Heart className="size-6 text-ink" aria-hidden="true" />
              </span>
              <h3 className="mt-1 font-display text-xl font-extrabold tracking-[-0.01em]">
                Nothing saved yet
              </h3>
              <p className="max-w-xs text-sm font-medium leading-relaxed text-ink/75">
                Tap the heart on any piece and it will wait for you here while you keep browsing.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSavedOpen(false)
                  chooseCategory('all')
                }}
                className="mt-2 inline-flex h-11 items-center gap-2 rounded-lg border-2 border-ink bg-ink px-5 text-sm font-extrabold text-paper shadow-hard-sm transition-transform focus-visible:outline-gold active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
              >
                Browse new arrivals
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <ul className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
                {savedProducts.map((product) => (
                  <li
                    key={product.id}
                    className="flex gap-3 rounded-lg border-2 border-ink/15 p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => openQuickView(product.id)}
                      aria-label={`Quick view: ${product.name}`}
                      className="relative block h-[5.5rem] w-[4.4rem] shrink-0 overflow-hidden rounded-md border-2 border-ink/10 bg-ink/5"
                    >
                      <Image
                        src={product.image}
                        alt={product.name}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </button>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-ink/65">
                        {product.brand}
                      </p>
                      <button
                        type="button"
                        onClick={() => openQuickView(product.id)}
                        className="text-left font-display text-[15px] font-bold leading-snug underline-offset-2 hover:underline"
                      >
                        {product.name}
                      </button>
                      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                        <span className="font-display text-base font-extrabold">
                          {formatPrice(product.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleSaved(product.id)}
                          aria-label={`Remove ${product.name} from saved items`}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-bold text-ink/70 transition-colors hover:bg-ink/10 hover:text-ink"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="border-t-2 border-ink px-4 py-4 sm:px-5">
                <div className="flex items-center justify-between gap-3 text-sm font-bold">
                  <span className="text-ink/75">
                    Total if you buy all {savedProducts.length}
                  </span>
                  <span className="font-display text-lg font-extrabold">{formatPrice(total)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSavedOpen(false)}
                  className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border-2 border-ink bg-gold text-sm font-extrabold text-ink shadow-hard-sm transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
                >
                  Keep browsing
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
