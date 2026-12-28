'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  Banknote,
  Heart,
  MapPin,
  PackageSearch,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tag,
  Truck,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import { CATEGORY_LABELS, formatPrice, formatSize } from '@/lib/format'
import { useMarketplace } from '@/components/providers/marketplace-provider'
import { useToast } from '@/components/providers/toast-provider'
import { ConditionBadge } from '@/components/ui-kit/badge'
import { Button, buttonStyles } from '@/components/ui-kit/button'
import { EmptyState } from '@/components/ui-kit/empty-state'
import { Skeleton } from '@/components/ui-kit/skeleton'
import { OfferDialog } from './offer-dialog'
import { ProductCard } from './product-card'

export function ProductView({ id }: { id: string }) {
  const { state, backend, hydrated } = useMarketplace()
  const { toast } = useToast()
  const [activeImage, setActiveImage] = useState(0)
  const [offerOpen, setOfferOpen] = useState(false)

  const session = state.session
  const isStaff = session?.role === 'owner' || session?.role === 'admin'
  const product = state.products.find((item) => item.id === id)

  useEffect(() => {
    setActiveImage(0)
    setOfferOpen(false)
  }, [id])

  const related = useMemo(() => {
    if (!product) return []
    const live = state.products.filter(
      (item) =>
        item.published && !item.archived && item.stock > 0 && item.id !== product.id,
    )
    const same = live.filter((item) => item.category === product.category)
    const rest = live.filter((item) => item.category !== product.category)
    return [...same, ...rest].slice(0, 4)
  }, [state.products, product])

  if (!product) {
    if (!hydrated) return <ProductDetailSkeleton />
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <EmptyState
          icon={PackageSearch}
          title="This piece has moved on"
          description="It may have sold or been taken down. There are plenty more one-of-a-kind pieces waiting in the stall."
          action={
            <>
              <Link href="/shop" className={buttonStyles()}>
                Shop all pieces
              </Link>
              <Link href="/saved" className={buttonStyles({ variant: 'outline' })}>
                View saved pieces
              </Link>
            </>
          }
        />
      </div>
    )
  }

  const visible = product.published && !product.archived
  if (!visible && !isStaff) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <EmptyState
          icon={PackageSearch}
          title="This piece has moved on"
          description="It may have sold or been taken down. There are plenty more one-of-a-kind pieces waiting in the stall."
          action={
            <Link href="/shop" className={buttonStyles()}>
              Shop all pieces
            </Link>
          }
        />
      </div>
    )
  }

  const settings = state.settings
  const saved = state.savedIds.includes(product.id)
  const soldOut = product.stock < 1
  const images = product.images.length > 0 ? product.images : [product.image]
  const mainImage = images[Math.min(activeImage, images.length - 1)] ?? product.image
  const discountPct = product.originalPrice
    ? Math.round((1 - product.price / product.originalPrice) * 100)
    : 0
  const editHref =
    session?.role === 'admin'
      ? `/admin/products/${product.id}`
      : `/owner/inventory/${product.id}`

  async function handleAddToCart() {
    if (!product) return
    try {
      await backend.addToCart(product.id)
      toast(`Added to cart — ${product.name}`)
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not add this piece to your cart.', 'error')
    }
  }

  async function handleToggleSaved() {
    if (!product) return
    const next = await backend.toggleSaved(product.id)
    toast(
      next ? 'Saved — we will keep it here for you.' : 'Removed from saved pieces.',
      next ? 'success' : 'info',
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-7 sm:px-6 sm:pt-9">
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-muted-foreground"
      >
        <Link href="/shop" className="hover:text-foreground">
          Shop
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={`/shop?category=${product.category}`} className="hover:text-foreground">
          {CATEGORY_LABELS[product.category]}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate text-foreground">{product.name}</span>
      </nav>

      {!visible && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-dashed border-line/40 bg-surface-raised px-4 py-3 text-sm font-bold">
          <span>Preview — this listing is not published, so shoppers cannot see it.</span>
          <Link
            href={editHref}
            className="underline decoration-2 underline-offset-4 hover:decoration-gold"
          >
            Edit listing
          </Link>
        </div>
      )}

      <div className="mt-5 grid gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-6">
          <div className="relative aspect-[4/5] overflow-hidden rounded-xl border-2 border-line/15 bg-line/5">
            <Image
              src={mainImage}
              alt={product.name}
              fill
              priority
              sizes="(min-width: 1024px) 520px, 92vw"
              className="object-cover"
            />
            {soldOut ? (
              <span className="absolute left-3 top-3 rounded-md border-2 border-line bg-inverse px-2.5 py-1 text-[11px] font-extrabold uppercase leading-5 tracking-[0.06em] text-inverse-foreground">
                Sold
              </span>
            ) : (
              <ConditionBadge condition={product.condition} className="absolute left-3 top-3" />
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-3 flex gap-2" role="group" aria-label="Product images">
              {images.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  onClick={() => setActiveImage(index)}
                  aria-pressed={index === activeImage}
                  aria-label={`Show image ${index + 1} of ${images.length}`}
                  className={cn(
                    'relative h-20 w-16 overflow-hidden rounded-md border-2 bg-line/5 transition-colors',
                    index === activeImage ? 'border-line' : 'border-line/15 hover:border-line/50',
                  )}
                >
                  <Image src={image} alt="" fill sizes="64px" className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
            {product.brand} · {CATEGORY_LABELS[product.category]}
          </p>
          <h1 className="mt-1.5 text-balance font-display text-3xl font-extrabold leading-[1.05] tracking-[-0.025em] sm:text-4xl">
            {product.name}
          </h1>

          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="font-display text-3xl font-extrabold tracking-[-0.02em]">
              {formatPrice(product.price)}
            </p>
            {product.originalPrice && (
              <>
                <p className="text-sm font-bold text-muted-foreground line-through">
                  {formatPrice(product.originalPrice)}
                </p>
                <span className="rounded-md border-2 border-ink bg-gold px-2 py-0.5 text-xs font-extrabold text-ink">
                  Save {discountPct}%
                </span>
              </>
            )}
          </div>

          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden="true" />
              {product.location}
            </span>
            <span aria-hidden="true">·</span>
            <span>Listed {product.listed.toLowerCase()}</span>
          </p>

          <p className="mt-4 text-[15px] font-medium leading-relaxed text-foreground/90">
            {product.description}
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border-2 border-line/20 bg-line/15 sm:grid-cols-4">
            <Spec label="Size" value={formatSize(product.size)} />
            <Spec label="Condition" value={product.condition} />
            <Spec label="Pick-up" value={product.location} />
            <Spec
              label="Availability"
              value={soldOut ? 'Sold out' : product.stock === 1 ? '1 left' : `${product.stock} left`}
              tone={soldOut ? 'red' : 'green'}
            />
          </dl>

          <div className="mt-5 space-y-3">
            <Button size="lg" className="w-full" disabled={soldOut} onClick={handleAddToCart}>
              <ShoppingBag className="size-5" aria-hidden="true" />
              {soldOut ? 'Sold out' : `Add to cart · ${formatPrice(product.price)}`}
            </Button>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="lg"
                className="flex-1"
                aria-pressed={saved}
                onClick={handleToggleSaved}
              >
                <Heart
                  className={cn('size-[18px]', saved && 'fill-red-text text-red-text')}
                  aria-hidden="true"
                />
                {saved ? 'Saved' : 'Save piece'}
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="flex-1"
                disabled={soldOut}
                onClick={() => setOfferOpen(true)}
              >
                <Tag className="size-4" aria-hidden="true" />
                Make an offer
              </Button>
            </div>
          </div>

          <div className="mt-5 rounded-lg border-2 border-line/20 bg-surface p-4">
            <p className="flex items-center gap-2 text-sm font-extrabold">
              <Banknote className="size-4 text-green-text" aria-hidden="true" />
              Cash on delivery only
            </p>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-muted-foreground">
              Pay the rider when it arrives, or pay at pick-up. No online payment is taken.
            </p>
            <p className="mt-2 flex items-start gap-2 text-sm font-medium leading-relaxed text-muted-foreground">
              <Truck className="mt-0.5 size-4 shrink-0 text-green-text" aria-hidden="true" />
              <span>
                Delivery {formatPrice(settings.deliveryFee)} — free over{' '}
                {formatPrice(settings.freeDeliveryOver)}. Free pick-up at{' '}
                {settings.pickupPoints.join(' and ')}.{' '}
                <Link
                  href="/help#delivery"
                  className="font-extrabold text-foreground underline decoration-2 underline-offset-4 hover:decoration-gold"
                >
                  Delivery details
                </Link>
              </span>
            </p>
          </div>

          <div className="mt-4 flex items-start gap-3 rounded-lg border-2 border-line/20 bg-surface-raised p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-ink bg-gold">
              <Star className="size-4 fill-ink text-ink" strokeWidth={0} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-extrabold">Sold by THRIFTED</p>
              <p className="mt-0.5 text-xs font-semibold leading-relaxed text-muted-foreground">
                Single-owner curated store in Accra &amp; Kumasi. Every piece is checked, washed
                and photographed before it is listed.
              </p>
              <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-extrabold text-green-text">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Verified store
              </p>
            </div>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-14">
          <h2
            id="related-heading"
            className="font-display text-2xl font-extrabold tracking-[-0.02em] sm:text-[1.75rem]"
          >
            You may also like
          </h2>
          <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-8 md:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      <OfferDialog product={product} open={offerOpen} onOpenChange={setOfferOpen} />
    </div>
  )
}

function Spec({
  label,
  value,
  tone = 'default',
}: {
  label: string
  value: string
  tone?: 'default' | 'green' | 'red'
}) {
  return (
    <div className="bg-surface px-3 py-2.5">
      <dt className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </dt>
      <dd
        className={cn(
          'mt-0.5 text-sm font-extrabold leading-tight',
          tone === 'green' && 'text-green-text',
          tone === 'red' && 'text-red-text',
        )}
      >
        {value}
      </dd>
    </div>
  )
}

function ProductDetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-7 sm:px-6 sm:pt-9" aria-busy="true">
      <p className="sr-only" role="status">
        Loading this piece…
      </p>
      <Skeleton className="h-3 w-40 rounded-md" />
      <div className="mt-5 grid gap-8 lg:grid-cols-12 lg:gap-10">
        <Skeleton className="aspect-[4/5] w-full rounded-xl lg:col-span-6" />
        <div className="space-y-3 lg:col-span-6">
          <Skeleton className="h-3 w-32 rounded-md" />
          <Skeleton className="h-10 w-4/5 rounded-lg" />
          <Skeleton className="h-8 w-32 rounded-lg" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    </div>
  )
}
