'use client'

import Image from 'next/image'
import { ArrowDown, Tag } from 'lucide-react'

import { CATEGORY_LABELS, MIN_PRICE, formatPrice, getProduct } from '@/lib/products'
import { useStorefront } from '@/components/storefront/storefront-context'

const featuredJacket = getProduct('nike-windbreaker')!
const featuredDress = getProduct('floral-dress')!

export function Hero() {
  const { chooseCategory } = useStorefront()

  return (
    <section aria-labelledby="hero-heading" className="border-b-2 border-ink">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 pb-10 pt-7 sm:px-6 sm:pb-12 sm:pt-10 lg:grid-cols-12 lg:gap-6 lg:pb-12 lg:pt-11">
        <div className="lg:col-span-6">
          <p className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-gold px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink">
            <Tag className="size-3.5" aria-hidden="true" />
            Second-hand, first choice
          </p>

          <h1
            id="hero-heading"
            className="mt-4 text-balance font-display text-[2.6rem] font-extrabold leading-[0.98] tracking-[-0.035em] sm:text-6xl lg:text-[4.1rem]"
          >
            Good clothes.
            <br />
            <span className="relative isolate inline-block">
              Fair prices.
              <span
                aria-hidden="true"
                className="absolute inset-x-[-0.06em] bottom-[0.06em] -z-10 h-[0.4em] -rotate-1 bg-gold"
              />
            </span>
          </h1>

          <p className="mt-4 max-w-md text-pretty text-base font-medium leading-relaxed text-ink/80 sm:text-lg">
            Hand-picked pre-loved clothes, checked, cleaned and priced for real life. Fresh
            drops every Friday — from Kantamanto to your door.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => chooseCategory('all')}
              className="inline-flex h-12 items-center gap-2 rounded-lg border-2 border-ink bg-ink px-5 text-[15px] font-bold text-paper shadow-hard transition-transform active:translate-x-1 active:translate-y-1 active:shadow-none"
            >
              Shop new arrivals
              <ArrowDown className="size-4" aria-hidden="true" />
            </button>
            <a
              href="#how-it-works"
              className="inline-flex h-12 items-center gap-2 rounded-lg px-2 text-[15px] font-bold text-ink underline decoration-2 underline-offset-4 transition-colors hover:decoration-gold hover:decoration-[3px]"
            >
              How it works
            </a>
          </div>

          <p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-ink/75">
            <span className="inline-flex items-center gap-1 text-ink">
              <span className="inline-block size-2 rounded-full bg-green" aria-hidden="true" />
              {CATEGORY_LABELS.women}, {CATEGORY_LABELS.men} &amp; kids
            </span>
            <span aria-hidden="true" className="text-ink/30">
              /
            </span>
            <span>From {formatPrice(MIN_PRICE)}</span>
            <span aria-hidden="true" className="text-ink/30">
              /
            </span>
            <span>Pay on pick-up or MoMo</span>
          </p>
        </div>

        <div className="mx-auto w-full max-w-[25rem] lg:col-span-6 lg:max-w-none">
          <div className="relative h-[21.5rem] sm:h-[26rem] lg:h-[27.5rem]">
            <div className="absolute inset-x-0 bottom-0 top-4 overflow-hidden rounded-xl border-2 border-ink bg-green shadow-hard">
              <p className="absolute left-4 top-4 font-display text-xs font-extrabold uppercase tracking-[0.14em] text-paper sm:left-5 sm:top-5 sm:text-sm">
                New drop
              </p>
              <div className="kente-stripes absolute inset-x-0 bottom-0 h-3 border-t-2 border-ink" />
            </div>

            <figure className="absolute right-3 top-8 w-[56%] rotate-[2deg] rounded-lg border-2 border-ink bg-paper p-1.5 shadow-hard-lg transition-transform duration-300 hover:rotate-0 sm:right-5 sm:top-10">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[4px] bg-ink/10">
                <Image
                  src={featuredJacket.image}
                  alt={`${featuredJacket.name} in red and navy`}
                  fill
                  priority
                  sizes="(min-width: 1024px) 320px, 52vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="flex items-center justify-between gap-2 px-1 pb-0.5 pt-1.5 text-[13px] font-bold text-ink">
                <span className="truncate">Windbreaker</span>
                <span className="shrink-0 font-display text-sm font-extrabold">
                  {formatPrice(featuredJacket.price)}
                </span>
              </figcaption>
            </figure>

            <figure className="absolute bottom-7 left-2 w-[46%] -rotate-[3deg] rounded-lg border-2 border-ink bg-paper p-1.5 shadow-hard transition-transform duration-300 hover:rotate-0 sm:left-4">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[4px] bg-ink/10">
                <Image
                  src={featuredDress.image}
                  alt={`${featuredDress.name} in a coral and green floral print`}
                  fill
                  sizes="(min-width: 1024px) 250px, 42vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="flex items-center justify-between gap-2 px-1 pb-0.5 pt-1.5 text-[13px] font-bold text-ink">
                <span className="truncate">Floral dress</span>
                <span className="shrink-0 font-display text-sm font-extrabold">
                  {formatPrice(featuredDress.price)}
                </span>
              </figcaption>
            </figure>

            <div className="absolute left-[36%] top-0 -rotate-[7deg] rounded-full border-2 border-ink bg-gold px-4 py-2.5 text-center shadow-hard-sm sm:px-5 sm:py-3">
              <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink">
                From
              </span>
              <span className="block font-display text-lg font-extrabold leading-none text-ink sm:text-xl">
                {formatPrice(MIN_PRICE)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
