'use client'

import Image from 'next/image'
import { ArrowRight, Tag } from 'lucide-react'

import { cn } from '@/lib/utils'
import { PRODUCTS, formatPrice, formatSize, type Product } from '@/lib/products'
import { useStorefront } from '@/components/storefront/storefront-context'

const DENIM_DROP = PRODUCTS.filter((product) => product.collection === 'denim')
const DENIM_MIN_PRICE = Math.min(...DENIM_DROP.map((product) => product.price))

export function FeaturedCollection() {
  const { chooseCollection, openQuickView } = useStorefront()

  return (
    <section aria-labelledby="denim-heading" className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <div className="relative overflow-hidden rounded-xl border-2 border-ink bg-green text-paper shadow-hard-lg">
        <div className="kente-stripes h-3 border-b-2 border-ink" aria-hidden="true" />

        <div className="grid items-center gap-8 px-5 py-8 sm:px-8 sm:py-9 lg:grid-cols-12 lg:gap-6 lg:px-10 lg:py-10">
          <div className="lg:col-span-5">
            <p className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-gold px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink">
              <Tag className="size-3.5" aria-hidden="true" />
              Featured collection
            </p>
            <h2
              id="denim-heading"
              className="mt-4 font-display text-[2.5rem] font-extrabold leading-[0.92] tracking-[-0.03em] sm:text-5xl"
            >
              The Denim
              <br />
              Drop
            </h2>
            <p className="mt-4 max-w-sm text-[15px] font-medium leading-relaxed text-paper sm:text-base">
              Three proper denim pieces, hand-checked and all under GH₵ 130. Classic Levi&apos;s
              501s, a button-front skirt and dungarees the kids will live in.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
              <button
                type="button"
                onClick={() => chooseCollection('denim')}
                className="inline-flex h-12 items-center gap-2 rounded-lg border-2 border-ink bg-gold px-5 text-[15px] font-extrabold text-ink shadow-hard-sm transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
              >
                Shop the drop
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
              <p className="text-sm font-bold text-paper">
                {DENIM_DROP.length} pieces · from {formatPrice(DENIM_MIN_PRICE)}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <ul className="grid grid-cols-3 gap-2.5 sm:gap-4">
              {DENIM_DROP.map((product, index) => (
                <li
                  key={product.id}
                  className={cn(
                    index === 1 && 'sm:-translate-y-3',
                    index === 2 && 'sm:translate-y-3',
                  )}
                >
                  <DenimTile product={product} onOpen={() => openQuickView(product.id)} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

function DenimTile({ product, onOpen }: { product: Product; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Quick view: ${product.name}, ${formatPrice(product.price)}`}
      className="group block w-full rounded-lg border-2 border-ink bg-paper p-1.5 text-left text-ink shadow-hard-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-hard"
    >
      <span className="relative block aspect-[4/5] overflow-hidden rounded-[4px] bg-ink/10">
        <Image
          src={product.image}
          alt={product.name}
          fill
          sizes="(min-width: 1024px) 210px, 30vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
        />
        <span className="absolute left-1.5 top-1.5 rounded border-2 border-ink bg-paper px-1.5 py-px text-[10px] font-extrabold text-ink">
          {formatSize(product.size)}
        </span>
      </span>
      <span className="block px-0.5 pb-0.5 pt-1.5">
        <span className="block truncate text-[11px] font-extrabold uppercase tracking-[0.08em] text-ink/70">
          {product.brand}
        </span>
        <span className="mt-0.5 hidden font-display text-[15px] font-extrabold leading-tight sm:line-clamp-2 sm:text-base">
          {product.name}
        </span>
        <span className="mt-0.5 block font-display text-base font-extrabold sm:mt-1 sm:text-lg">
          {formatPrice(product.price)}
        </span>
      </span>
    </button>
  )
}
