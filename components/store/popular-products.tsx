'use client'

import { ArrowRight } from 'lucide-react'
import Link from 'next/link'

import { cn } from '@/lib/utils'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { textLinkClass } from '@/components/ui-kit/button'
import { ProductCard } from './product-card'

const POPULAR_IDS = ['nike-windbreaker', 'nike-air-max', 'ankara-wrap-dress', 'converse-sneakers']

export function PopularProducts() {
  const { state } = useMarketplace()
  const live = state.products.filter(
    (product) => product.published && !product.archived && product.stock > 0,
  )
  const popular = POPULAR_IDS.map((id) => live.find((product) => product.id === id)).filter(
    (product): product is NonNullable<typeof product> => Boolean(product),
  )
  const picks = popular.length === 4 ? popular : live.slice(0, 4)

  if (picks.length === 0) return null

  return (
    <section
      aria-labelledby="popular-heading"
      className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
            Loved this week
          </p>
          <h2
            id="popular-heading"
            className="mt-1 font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl"
          >
            Popular right now
          </h2>
        </div>
        <Link href="/shop" className={cn(textLinkClass, 'inline-flex items-center gap-1.5 text-sm')}>
          Shop all pieces
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-4">
        {picks.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  )
}
