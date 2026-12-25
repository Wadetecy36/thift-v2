'use client'

import { ArrowRight } from 'lucide-react'

import { useStorefront } from '@/components/storefront/storefront-context'

export function SellBand() {
  const { openSell } = useStorefront()

  return (
    <section aria-labelledby="sell-heading" className="border-b-2 border-ink bg-gold text-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-9 sm:px-6 sm:py-10 md:flex-row md:items-center md:justify-between md:gap-10">
        <div className="max-w-xl">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink/75">
            Sell with THRIFTED
          </p>
          <h2
            id="sell-heading"
            className="mt-1.5 text-balance font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl"
          >
            Wardrobe clear-out? Turn it into cedis.
          </h2>
          <p className="mt-2.5 text-[15px] font-medium leading-relaxed text-ink/80 sm:text-base">
            Bag it, we price it, we sell it. List up to 20 pieces for free and get paid on MoMo
            the day your item goes.
          </p>
        </div>

        <div className="shrink-0">
          <button
            type="button"
            onClick={openSell}
            className="inline-flex h-12 items-center gap-2 rounded-lg border-2 border-ink bg-ink px-6 text-[15px] font-extrabold text-paper shadow-[4px_4px_0_0_var(--paper)] transition-transform focus-visible:outline-gold active:translate-x-1 active:translate-y-1 active:shadow-none"
          >
            Start selling
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
          <p className="mt-2.5 text-xs font-bold text-ink/75">
            Free to list · No fees on your first 5 sales
          </p>
        </div>
      </div>
    </section>
  )
}
