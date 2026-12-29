
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import { ArrowRight } from 'lucide-react'

import { formatPrice, formatSize } from '@/v0/lib/format'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { buttonStyles } from '@/v0/components/ui-kit/button'

export function FeaturedCollection() {
  const { state } = useMarketplace()
  const denim = state.products
    .filter((product) => {
      if (!product.published || product.archived || product.stock <= 0) return false
      const haystack = [product.name, product.brand, product.description, ...product.tags]
        .join(' ')
        .toLowerCase()
      return haystack.includes('denim') || haystack.includes('jeans')
    })
    .slice(0, 3)

  if (denim.length === 0) return null

  const highestPrice = denim.reduce((max, item) => Math.max(max, item.price), denim[0].price)

  return (
    <section
      aria-labelledby="denim-heading"
      className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16"
    >
      <div className="overflow-hidden rounded-xl border-2 border-line bg-green text-green-foreground shadow-hard-lg">
        <div className="kente-stripes h-3 border-b-2 border-line" aria-hidden="true" />
        <div className="grid gap-8 px-5 py-8 sm:px-8 sm:py-9 lg:grid-cols-12 lg:items-center lg:gap-6 lg:px-10 lg:py-10">
          <div className="lg:col-span-5">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-foreground/80">
              Featured collection
            </p>
            <h2
              id="denim-heading"
              className="mt-2 text-balance font-display text-[2.5rem] font-extrabold leading-[0.92] tracking-[-0.03em] sm:text-5xl"
            >
              The Denim Drop
            </h2>
            <p className="mt-4 max-w-sm text-[15px] font-medium leading-relaxed text-green-foreground/85">
              Checked, washed denim pieces currently on the stall — up to{' '}
              {formatPrice(highestPrice)}.
            </p>
            <ul className="mt-4 space-y-1.5 text-sm font-semibold text-green-foreground/85">
              {denim.map((product) => (
                <li key={product.id}>
                  · {product.name}, {formatSize(product.size)}
                </li>
              ))}
            </ul>
            <Link
              href="/shop?q=denim"
              className={buttonStyles({ variant: 'gold', size: 'lg', className: 'mt-6 self-start' })}
            >
              Shop the drop
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <ul className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:col-span-7 lg:gap-4">
            {denim.map((product, index) => (
              <li key={product.id} className={index === 1 ? 'sm:mt-7' : undefined}>
                <Link
                  href={`/product/${product.id}`}
                  className="group block h-full rounded-lg border-2 border-ink bg-paper p-2 text-ink shadow-hard-sm transition-transform duration-200 hover:-translate-y-1"
                >
                  <span className="relative block aspect-[4/5] overflow-hidden rounded-[4px] bg-ink/5">
                    <Image
                      src={product.image}
                      alt={product.name}
                      fill
                      sizes="(min-width: 1024px) 210px, 30vw"
                      className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />
                  </span>
                  <span className="mt-2 block min-h-9 text-balance text-xs font-bold leading-snug">
                    {product.name}
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-1.5">
                    <span className="font-display text-sm font-extrabold">
                      {formatPrice(product.price)}
                    </span>
                    <span className="hidden truncate text-[10px] font-extrabold uppercase tracking-[0.06em] text-ink/70 sm:inline">
                      {formatSize(product.size)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
