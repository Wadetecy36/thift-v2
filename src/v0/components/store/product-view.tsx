
import { useEffect, useMemo, useState } from 'react'
import Image from '@/v0/shims/image'
import Link from '@/v0/shims/link'
import { useRouter } from '@/v0/shims/navigation'
import {
  Banknote,
  Heart,
  MapPin,
  MessageCircle,
  PackageSearch,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tag,
  Truck,
} from 'lucide-react'

import { fetchPublicListingById } from '@/lib/supabase/inventory'
import {
  fetchPublicListingSizeStock,
  type ListingType,
  type SizeStockEntry,
} from '@/lib/supabase/retail'
import { productFromLegacy } from '@/v0/lib/mapping'
import type { Product } from '@/v0/lib/types'
import { cn } from '@/v0/lib/utils'
import { CATEGORY_LABELS, formatDate, formatPrice, formatSize } from '@/v0/lib/format'
import { canAccessAdmin, canAccessOwner } from '@/v0/lib/services/authorization'
import { useMarketplace } from '@/v0/components/providers/marketplace-provider'
import { useToast } from '@/v0/components/providers/toast-provider'
import { ConditionBadge } from '@/v0/components/ui-kit/badge'
import { Button, buttonStyles } from '@/v0/components/ui-kit/button'
import { EmptyState } from '@/v0/components/ui-kit/empty-state'
import { OfferDialog } from './offer-dialog'
import { ProductCard } from './product-card'
import { ProductDetailSkeleton } from './product-detail-skeleton'

export function ProductView({ id }: { id: string }) {
  const { state, backend, hydrated, catalogError, catalogSource, refreshCatalog } = useMarketplace()
  const { toast } = useToast()
  const router = useRouter()
  const [activeImage, setActiveImage] = useState(0)
  const [offerOpen, setOfferOpen] = useState(false)
  const [messagingLoading, setMessagingLoading] = useState(false)
  const [fetchedProduct, setFetchedProduct] = useState<Product | null>(null)
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [listingType, setListingType] = useState<ListingType>('single')
  const [sizeStock, setSizeStock] = useState<SizeStockEntry[]>([])
  const [selectedSize, setSelectedSize] = useState<string>('')
  const [quantity, setQuantity] = useState(1)

  const session = state.session
  const isStaff = canAccessOwner(session) || canAccessAdmin(session)
  const catalogProduct = state.products.find((item) => item.id === id)
  const product = catalogProduct ?? (fetchedProduct?.id === id ? fetchedProduct : undefined)

  useEffect(() => {
    setActiveImage(0)
    setOfferOpen(false)
    setFetchedProduct(null)
    setLookupError(null)
    setListingType('single')
    setSizeStock([])
    setSelectedSize('')
    setQuantity(1)
  }, [id])

  useEffect(() => {
    if (!id || catalogSource !== 'supabase') return
    let cancelled = false
    fetchPublicListingSizeStock(id)
      .then((info) => {
        if (cancelled) return
        setListingType(info.listingType)
        setSizeStock(info.sizeStock)
        if (info.listingType === 'multi_stock' && info.sizeStock.length > 0) {
          setSelectedSize(info.sizeStock[0]!.sizeLabel)
        }
      })
      .catch(() => {
        // Keep safe single-piece fallback when migration is not applied yet.
      })
    return () => {
      cancelled = true
    }
  }, [id, catalogSource])

  useEffect(() => {
    if (catalogProduct || !hydrated || catalogSource !== 'supabase' || !id) return
    let cancelled = false
    setLookupLoading(true)
    setLookupError(null)
    void fetchPublicListingById(id)
      .then((result) => {
        if (cancelled) return
        setFetchedProduct(result ? productFromLegacy(result.product) : null)
      })
      .catch((err) => {
        if (cancelled) return
        setLookupError(err instanceof Error ? err.message : 'Could not load this listing.')
      })
      .finally(() => {
        if (!cancelled) setLookupLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [catalogProduct, hydrated, catalogSource, id])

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
    if (!hydrated || lookupLoading) return <ProductDetailSkeleton />
    if (lookupError || catalogError) {
      return (
        <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
          <EmptyState
            icon={PackageSearch}
            title="We couldn’t load this listing right now"
            description={lookupError ?? catalogError ?? 'Could not load listing.'}
            action={
              <Button variant="outline" onClick={() => void refreshCatalog()}>
                Try again
              </Button>
            }
          />
        </div>
      )
    }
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
  const editHref = canAccessAdmin(session)
    ? `/admin/products/${product.id}`
    : `/owner/inventory/${product.id}`

  const isMultiStockWithSizes = listingType === 'multi_stock' && sizeStock.length > 0
  const selectedSizeEntry = isMultiStockWithSizes
    ? sizeStock.find((entry) => entry.sizeLabel === selectedSize)
    : undefined
  const maxSelectableQty =
    listingType === 'single'
      ? 1
      : selectedSizeEntry
        ? selectedSizeEntry.stockQuantity
        : Math.max(1, product.stock)

  async function handleAddToCart() {
    if (!product) return
    if (isMultiStockWithSizes && !selectedSizeEntry) {
      toast('Select an available size before adding to your cart.', 'error')
      return
    }
    const safeQty = listingType === 'single' ? 1 : Math.min(Math.max(1, quantity), maxSelectableQty)
    try {
      await backend.addToCart(
        product.id,
        safeQty,
        isMultiStockWithSizes ? selectedSizeEntry?.sizeLabel : undefined,
        isMultiStockWithSizes ? selectedSizeEntry?.stockQuantity : undefined,
      )
      toast(
        isMultiStockWithSizes && selectedSizeEntry
          ? `Added to cart — ${product.name} (${selectedSizeEntry.sizeLabel})`
          : `Added to cart — ${product.name}`,
      )
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not add this piece to your cart.', 'error')
    }
  }

  async function handleToggleSaved() {
    if (!product) return
    try {
      const next = await backend.toggleSaved(product.id)
      toast(
        next ? 'Saved — we will keep it here for you.' : 'Removed from saved pieces.',
        next ? 'success' : 'info',
      )
    } catch (error) {
      toast(
        error instanceof Error ? error.message : 'Could not update your saved pieces.',
        'error',
      )
    }
  }

  async function handleMessageStore() {
    if (!product) return
    if (!session) {
      router.push(`/sign-in?next=/product/${encodeURIComponent(product.id)}`)
      return
    }
    if (isStaff) {
      router.push(canAccessOwner(session) ? '/owner/messages' : '/admin/messages')
      return
    }
    setMessagingLoading(true)
    try {
      const conversation = await backend.openListingConversation(product.id, product.sellerId)
      router.push(`/account/messages/${encodeURIComponent(conversation.id)}`)
    } catch (error) {
      toast(
        error instanceof Error ? error.message : 'Could not open a conversation for this listing.',
        'error',
      )
    } finally {
      setMessagingLoading(false)
    }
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
        <Link
          href={`/shop?category=${encodeURIComponent(product.category)}`}
          className="hover:text-foreground"
        >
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
            <span>Listed {formatDate(product.listed)}</span>
          </p>

          <p className="mt-4 text-[15px] font-medium leading-relaxed text-foreground/90">
            {product.description}
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border-2 border-line/20 bg-line/15 sm:grid-cols-4">
            <Spec
              label="Size"
              value={isMultiStockWithSizes ? `${sizeStock.length} sizes` : formatSize(product.size)}
            />
            <Spec label="Condition" value={product.condition} />
            <Spec label="Delivery" value={product.location} />
            <Spec
              label="Availability"
              value={
                soldOut
                  ? 'Sold out'
                  : listingType === 'single'
                    ? 'One-of-one · 1 left'
                    : product.stock === 1
                      ? '1 left'
                      : `${product.stock} left`
              }
              tone={soldOut ? 'red' : 'green'}
            />
          </dl>

          {!soldOut && isMultiStockWithSizes && (
            <div className="mt-4 space-y-3 rounded-lg border-2 border-line/20 bg-surface p-3.5">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
                  Choose size
                </p>
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Available sizes">
                  {sizeStock.map((entry) => {
                    const active = entry.sizeLabel === selectedSize
                    return (
                      <button
                        key={entry.sizeLabel}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setSelectedSize(entry.sizeLabel)
                          setQuantity((prev) => Math.min(Math.max(1, prev), entry.stockQuantity))
                        }}
                        className={cn(
                          'rounded-md border-2 px-3 py-1.5 text-xs font-extrabold transition-colors',
                          active
                            ? 'border-line bg-inverse text-inverse-foreground'
                            : 'border-line/30 bg-surface-raised text-foreground hover:border-line hover:bg-gold hover:text-ink',
                        )}
                      >
                        {entry.sizeLabel} ({entry.stockQuantity})
                      </button>
                    )
                  })}
                </div>
              </div>
              {maxSelectableQty > 1 && (
                <div className="flex items-center justify-between gap-3 border-t border-line/10 pt-2.5">
                  <span className="text-xs font-extrabold uppercase tracking-[0.1em] text-muted-foreground">
                    Quantity
                  </span>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={quantity <= 1}
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="grid size-8 place-items-center rounded-md border-2 border-line bg-surface font-extrabold disabled:opacity-40"
                    >
                      −
                    </button>
                    <span className="min-w-8 text-center text-sm font-extrabold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      disabled={quantity >= maxSelectableQty}
                      onClick={() => setQuantity((q) => Math.min(maxSelectableQty, q + 1))}
                      aria-label="Increase quantity"
                      className="grid size-8 place-items-center rounded-md border-2 border-line bg-surface font-extrabold disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-5 space-y-3">
            <Button size="lg" className="w-full" disabled={soldOut} onClick={handleAddToCart}>
              <ShoppingBag className="size-5" aria-hidden="true" />
              {soldOut
                ? 'Sold out'
                : `Add to cart · ${formatPrice(product.price * (listingType === 'single' ? 1 : quantity))}`}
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
                disabled={soldOut || isStaff}
                onClick={() => setOfferOpen(true)}
              >
                <Tag className="size-4" aria-hidden="true" />
                Make an offer
              </Button>
            </div>
            {!isStaff && (
              <Button
                variant="outline"
                size="lg"
                className="w-full"
                disabled={messagingLoading}
                onClick={() => void handleMessageStore()}
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                {messagingLoading ? 'Opening conversation…' : 'Message the store'}
              </Button>
            )}
          </div>

          <div className="mt-5 rounded-lg border-2 border-line/20 bg-surface p-4">
            <p className="flex items-center gap-2 text-sm font-extrabold">
              <Banknote className="size-4 text-green-text" aria-hidden="true" />
              Cash on delivery only
            </p>
            <p className="mt-1.5 text-sm font-medium leading-relaxed text-muted-foreground">
              Pay the rider when it arrives. No online payment is taken.
            </p>
            <p className="mt-2 flex items-start gap-2 text-sm font-medium leading-relaxed text-muted-foreground">
              <Truck className="mt-0.5 size-4 shrink-0 text-green-text" aria-hidden="true" />
              <span>
                Rider delivery {formatPrice(settings.deliveryFee)} — free over{' '}
                {formatPrice(settings.freeDeliveryOver)}, dispatched from {product.location}.{' '}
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

