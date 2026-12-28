'use client'

import { ArrowRight } from 'lucide-react'

import { Button } from '@/components/ui-kit/button'
import { useStoreChrome } from './store-chrome'

export function SellBand() {
  const { openSell } = useStoreChrome()

  return (
    <section aria-labelledby="sell-heading" className="border-y-2 border-line bg-gold text-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-9 sm:px-6 sm:py-10 md:flex-row md:items-center md:gap-10">
        <div className="flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink/75">
            Selling to THRIFTED
          </p>
          <h2
            id="sell-heading"
            className="mt-1.5 text-balance font-display text-3xl font-extrabold tracking-[-0.02em]"
          >
            Clearing out? We buy by the bag.
          </h2>
          <p className="mt-2 max-w-xl text-pretty text-[15px] font-medium leading-relaxed text-ink/80">
            THRIFTED is a single-owner store. We buy good pre-loved pieces in Accra and Kumasi for
            the Friday drop — tell our buying desk what you have and we will call you back.
          </p>
        </div>
        <Button variant="primary" size="lg" onClick={openSell} className="self-start md:self-auto">
          Start selling
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </section>
  )
}
