
import Link from '@/v0/shims/link'
import { Heart } from 'lucide-react'

import type { Product } from '@/v0/lib/types'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { buttonStyles } from '@/v0/components/ui-kit/button'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { ProductCard } from './product-card'

export function SavedView() {
  const { state } = useMarketplace()
  const saved = state.savedIds
    .map((id) => state.products.find((product) => product.id === id))
    .filter(
      (product): product is Product =>
        Boolean(product) && Boolean(product!.published) && !product!.archived,
    )

  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-7 sm:px-6 sm:pt-9">
      <header>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-green-text">
          Your stash
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.02em] sm:text-4xl">
          Saved pieces
        </h1>
        <p className="mt-2 max-w-xl text-[15px] font-medium leading-relaxed text-muted-foreground">
          The pieces you tapped the heart on. Every piece is one of one, so save the ones you love
          and find them here whenever you are signed in.
        </p>
      </header>

      {saved.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="Nothing saved yet"
          description="Tap the heart on any piece in the stall and it will wait for you here."
          className="mt-6"
          action={
            <Link href="/shop" className={buttonStyles()}>
              Browse new arrivals
            </Link>
          }
        />
      ) : (
        <>
          <p className="mt-3 text-sm font-semibold text-muted-foreground">
            {saved.length} saved {saved.length === 1 ? 'piece' : 'pieces'}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-3 lg:grid-cols-4">
            {saved.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
