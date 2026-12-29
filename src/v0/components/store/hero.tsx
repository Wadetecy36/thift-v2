
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import { ArrowRight, Banknote, MapPin, ShieldCheck } from 'lucide-react'

import { formatPrice } from '@/v0/lib/format'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { buttonStyles } from '@/v0/components/ui-kit/button'

const COLLAGE_LAYOUT = [
  {
    wrapper:
      'left-[5%] top-[8%] z-10 w-[46%] -rotate-[2.5deg] shadow-hard-lg hover:rotate-0 focus-visible:rotate-0',
    sizes: '(min-width: 1024px) 300px, 46vw',
  },
  {
    wrapper:
      'right-[4%] top-[11%] z-20 w-[39%] rotate-[3deg] shadow-hard hover:rotate-0 focus-visible:rotate-0',
    sizes: '(min-width: 1024px) 240px, 38vw',
  },
  {
    wrapper:
      'bottom-[5%] left-[17%] z-30 w-[41%] rotate-[2deg] shadow-hard hover:rotate-0 focus-visible:rotate-0',
    sizes: '(min-width: 1024px) 250px, 40vw',
  },
] as const

export function Hero() {
  const { state, catalogLoading, catalogError } = useMarketplace()
  const live = state.products.filter(
    (product) => product.published && !product.archived && product.stock > 0,
  )
  const collage = live.slice(0, 3)
  const lowestPrice =
    live.length > 0 ? live.reduce((min, item) => Math.min(min, item.price), live[0].price) : null
  const catalogueLabel =
    catalogLoading && live.length === 0
      ? 'Loading pieces…'
      : catalogError && live.length === 0
        ? 'Catalogue unavailable right now'
        : `${live.length} ${live.length === 1 ? 'piece' : 'pieces'} live · cash on delivery`

  return (
    <section
      aria-labelledby="hero-heading"
      className="mx-auto max-w-6xl px-4 pb-10 pt-7 sm:px-6 sm:pb-12 sm:pt-10 lg:pb-12 lg:pt-11"
    >
      <div className="grid items-center gap-9 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-6">
          <p className="inline-flex items-center gap-2 rounded-full border-2 border-line bg-surface px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em]">
            <span className="inline-block size-1.5 rounded-full bg-green-text" aria-hidden="true" />
            {catalogueLabel}
          </p>

          <h1
            id="hero-heading"
            className="mt-4 text-balance font-display text-[2.6rem] font-extrabold leading-[0.98] tracking-[-0.035em] sm:text-6xl lg:text-[4.1rem]"
          >
            Good clothes.
            <br />
            <span className="relative inline-block">
              <span
                className="absolute inset-x-0 bottom-1 -z-0 h-3 -rotate-1 bg-gold sm:h-4"
                aria-hidden="true"
              />
              <span className="relative z-10">Fair prices.</span>
            </span>
          </h1>

          <p className="mt-5 max-w-lg text-pretty text-base font-medium leading-relaxed text-muted-foreground sm:text-lg">
            Hand-picked, freshly washed pre-loved pieces from Kantamanto and Adum
            {lowestPrice !== null ? ` — from ${formatPrice(lowestPrice)},` : ','} delivered
            anywhere in Ghana. Pay cash when it arrives.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/shop" className={buttonStyles({ size: 'lg' })}>
              Shop new arrivals
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link href="/help#buying" className={buttonStyles({ variant: 'outline', size: 'lg' })}>
              How buying works
            </Link>
          </div>

          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-semibold text-muted-foreground">
            <li className="flex items-center gap-1.5">
              <Banknote className="size-4 text-green-text" aria-hidden="true" />
              Cash on delivery
            </li>
            <li className="flex items-center gap-1.5">
              <MapPin className="size-4 text-green-text" aria-hidden="true" />
              Rider delivery across Ghana
            </li>
            <li className="flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-green-text" aria-hidden="true" />
              Checked &amp; washed
            </li>
          </ul>
        </div>

        <div className="lg:col-span-6">
          <div className="relative mx-auto max-w-[25rem] sm:max-w-[29rem] lg:max-w-none">
            <div className="overflow-hidden rounded-xl border-2 border-line bg-green shadow-hard-lg">
              <div className="kente-stripes h-3 border-b-2 border-line" aria-hidden="true" />
              <div className="relative h-[21rem] sm:h-[25rem]">
                {collage.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center px-6 text-center text-green-foreground">
                    <p className="font-display text-2xl font-extrabold tracking-[-0.02em]">
                      {catalogLoading
                        ? 'Loading the rack…'
                        : catalogError
                          ? 'Catalogue unavailable'
                          : 'New drops coming soon'}
                    </p>
                    <p className="mt-2 max-w-xs text-sm font-medium text-green-foreground/85">
                      {catalogLoading
                        ? 'Fetching live pieces from the THRIFTED catalogue.'
                        : catalogError
                          ? 'We couldn’t reach the catalogue right now. Check the shop below to retry.'
                          : 'Published pieces appear here as soon as they go live.'}
                    </p>
                  </div>
                ) : (
                  collage.map((product, index) => {
                  const layout = COLLAGE_LAYOUT[index]
                  if (!layout) return null
                  return (
                    <Link
                      key={product.id}
                      href={`/product/${product.id}`}
                      aria-label={`${product.name} — ${formatPrice(product.price)}`}
                      className={`group absolute block rounded-lg border-2 border-ink bg-paper p-2 text-ink transition-transform duration-300 ease-out ${layout.wrapper}`}
                    >
                      <span className="relative block aspect-[4/5] overflow-hidden rounded-[4px] bg-ink/5">
                        <Image
                          src={product.image}
                          alt={index === 0 ? product.name : ''}
                          fill
                          priority={index === 0}
                          sizes={layout.sizes}
                          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                        />
                      </span>
                      <span className="mt-1.5 flex items-center justify-between gap-1.5">
                        <span className="truncate text-[11px] font-extrabold uppercase tracking-[0.08em] text-ink">
                          {product.brand}
                        </span>
                        <span className="shrink-0 rounded-md border-2 border-ink bg-gold px-1.5 py-0.5 font-display text-xs font-extrabold text-ink">
                          {formatPrice(product.price)}
                        </span>
                      </span>
                    </Link>
                  )
                  })
                )}
              </div>
            </div>
            {lowestPrice !== null && (
              <span className="absolute -right-1 -top-3 rotate-3 rounded-lg border-2 border-line bg-gold px-3 py-1.5 font-display text-sm font-extrabold text-ink shadow-hard-sm sm:-right-2">
                From {formatPrice(lowestPrice)}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
