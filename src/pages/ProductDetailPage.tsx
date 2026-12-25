import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flag,
  Handshake,
  Heart,
  MapPin,
  Maximize2,
  MessageSquare,
  Pencil,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  ZoomIn,
} from 'lucide-react';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { DEMO_SELLER_ID, useMarketplace } from '../context/MarketplaceContext';
import { resolveProductConditionGrade } from '../lib/conditionSystem';
import { formatCedi, formatRelativeDate } from '../lib/format';
import { getOfferTurnDescriptor } from '../lib/marketplaceRules';
import { getSimilarProducts } from '../lib/recommendations';
import { Link, useRouter } from '../lib/router';
import { getSwatchLabel } from '../lib/swatches';
import { ConditionBadge, ConditionScaleCard } from '../components/ConditionBadge';
import { ProductCard } from '../components/ProductCard';
import { ProductMedia } from '../components/ProductMedia';
import { RecentlyViewedShelf } from '../components/RecentlyViewedShelf';
import { ReportModal, ReportTarget } from '../components/ReportModal';
import { ReviewModal } from '../components/ReviewModal';
import { EmptyStateCard } from '../components/ui/Primitives';

const PhotoGalleryModal = lazy(() => import('../components/PhotoGalleryModal'));

export function ProductDetailPage({ productId }: { productId: string }) {
  const {
    products,
    getProductById,
    getSellerById,
    addToCart,
    addOfferToCart,
    cart,
    isInWishlist,
    toggleWishlist,
    recentlyViewed,
    clearRecentlyViewed,
    recordProductView,
    openOfferModal,
    getBuyerOfferForProduct,
    isProductReservedForAnotherBuyer,
    buyerAcceptCounterOffer,
    orders,
    getReviewsForProduct,
    getReviewsForSeller,
    getSellerRatingSummary,
    getReviewForOrderItem,
    catalogLoading,
    catalogSource,
  } = useMarketplace();
  const { user: firebaseUser } = useFirebaseAuth();
  const { navigate } = useRouter();

  const product = getProductById(productId);
  const seller = product ? getSellerById(product.sellerId) : undefined;
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryMounted, setGalleryMounted] = useState(false);
  const [galleryMode, setGalleryMode] = useState<'full' | 'closeup'>('full');
  const [selectedQty, setSelectedQty] = useState(1);
  const [acceptingOffer, setAcceptingOffer] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  useEffect(() => {
    setActivePhotoIndex(0);
    setGalleryOpen(false);
    setSelectedQty(1);
    if (product) {
      recordProductView(product.id);
    }
  }, [productId, product, recordProductView]);

  const similarMatches = useMemo(() => {
    if (!product) return [];
    return getSimilarProducts(product, products, 4);
  }, [products, product]);

  const recentOtherProducts = useMemo(() => {
    if (!product) return [];
    return recentlyViewed
      .filter((id) => id !== product.id)
      .map((id) => getProductById(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p && p.active !== false))
      .slice(0, 6);
  }, [recentlyViewed, product, getProductById]);

  const productReviews = useMemo(
    () => (product ? getReviewsForProduct(product.id) : []),
    [product, getReviewsForProduct]
  );

  const otherSellerReviews = useMemo(() => {
    if (!product || !seller) return [];
    return getReviewsForSeller(seller.id)
      .filter((r) => r.productId !== product.id)
      .slice(0, 3);
  }, [product, seller, getReviewsForSeller]);

  const sellerRatingSummary = seller ? getSellerRatingSummary(seller.id) : null;

  const deliveredOrderMatch = useMemo(() => {
    if (!product) return null;
    for (const order of orders) {
      if (order.status !== 'Delivered (Demo)') continue;
      const item = order.items.find((i) => i.productId === product.id);
      if (item) return { orderReference: order.reference, item };
    }
    return null;
  }, [orders, product]);

  const myDeliveredReview = deliveredOrderMatch
    ? getReviewForOrderItem(deliveredOrderMatch.orderReference, deliveredOrderMatch.item.productId)
    : undefined;

  if (!product && catalogLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-xl bg-brand-surface border border-brand-border p-10 text-center space-y-2 animate-pulse">
          <div className="h-5 w-44 rounded bg-brand-stone mx-auto" />
          <p className="text-sm font-medium text-brand-muted">Loading listing details...</p>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <EmptyStateCard
          icon={ShoppingBag}
          title="Item not found"
          description="This listing may have been removed or is no longer available."
          primaryAction={{ label: 'Browse marketplace', to: '/shop' }}
        />
      </div>
    );
  }

  const canEditListing = Boolean(
    product.isUserListing ||
      (catalogSource === 'local' && product.sellerId === DEMO_SELLER_ID) ||
      (firebaseUser && product.sellerId === firebaseUser.uid)
  );
  const isOwnListing = Boolean(firebaseUser && product.sellerId === firebaseUser.uid);

  const saved = isInWishlist(product.id);
  const isSoldOut = product.stock <= 0 || product.active === false;
  const reservedForOther = isProductReservedForAnotherBuyer(product.id);
  const buyerOffer = getBuyerOfferForProduct(product.id);
  const hasAgreedOffer =
    buyerOffer &&
    buyerOffer.status === 'Accepted' &&
    !buyerOffer.consumedByOrderRef &&
    buyerOffer.agreedPrice !== undefined;

  const cartEntry = cart.find((c) => c.productId === product.id);
  const remainingAddable = hasAgreedOffer
    ? Math.max(0, 1 - (cartEntry?.quantity || 0))
    : Math.max(0, product.stock - (cartEntry?.quantity || 0));

  const photos =
    product.images && product.images.length > 0
      ? product.images
      : product.imageUrl
        ? [product.imageUrl]
        : [];
  const activePhotoSrc = photos[activePhotoIndex] || product.imageUrl;

  const openGallery = (mode: 'full' | 'closeup', index = activePhotoIndex) => {
    setActivePhotoIndex(index);
    setGalleryMode(mode);
    setGalleryMounted(true);
    setGalleryOpen(true);
  };

  const handleCheckoutAgreed = () => {
    if (!buyerOffer) return;
    if (addOfferToCart(buyerOffer.id)) {
      navigate('/checkout');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 md:py-8 space-y-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-brand-muted flex-wrap">
        <Link to="/" className="hover:text-brand-green">
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          to={`/shop?category=${encodeURIComponent(product.category)}`}
          className="hover:text-brand-green"
        >
          {product.category}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-brand-ink font-medium truncate max-w-[220px] sm:max-w-xs break-anywhere">
          {product.title}
        </span>
      </nav>

      {/* Main Two-Column PDP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Tall Fashion Gallery Stage */}
        <div className="lg:col-span-7 space-y-3">
          <div className="relative aspect-[4/5] sm:aspect-square max-h-[640px] w-full rounded-2xl overflow-hidden bg-brand-stone group">
            <button
              type="button"
              onClick={() => openGallery('full', activePhotoIndex)}
              aria-label={`Open full view for ${product.title}`}
              className="block w-full h-full cursor-zoom-in text-left"
            >
              <ProductMedia
                imageUrl={activePhotoSrc}
                garmentArt={product.garmentArt}
                title={product.title}
                loading="eager"
                className="w-full h-full"
              />
            </button>

            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActivePhotoIndex((prev) => (prev - 1 + photos.length) % photos.length)
                  }
                  aria-label="Previous listing photo"
                  className="absolute left-2 sm:left-2.5 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-brand-surface/95 border border-brand-border text-brand-ink hover:border-brand-green flex items-center justify-center shadow-sm cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5 sm:w-4 sm:h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActivePhotoIndex((prev) => (prev + 1) % photos.length)}
                  aria-label="Next listing photo"
                  className="absolute right-2 sm:right-2.5 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-brand-surface/95 border border-brand-border text-brand-ink hover:border-brand-green flex items-center justify-center shadow-sm cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5 sm:w-4 sm:h-4" />
                </button>
                <span className="pointer-events-none absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-brand-ink/80 text-white text-[11px] font-semibold tabular-nums">
                  {activePhotoIndex + 1} / {photos.length}
                </span>
              </>
            )}

            {/* Compact Full View & Close-Up Modal Triggers */}
            <div className="absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openGallery('full', activePhotoIndex)}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-lg bg-brand-surface/95 border border-brand-border hover:border-brand-green text-xs sm:text-[11px] font-semibold text-brand-ink shadow-sm cursor-pointer transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-brand-green" aria-hidden="true" />
                <span>Full view</span>
              </button>
              <button
                type="button"
                onClick={() => openGallery('closeup', activePhotoIndex)}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-2 sm:px-2.5 sm:py-1.5 rounded-lg bg-brand-surface/95 border border-brand-border hover:border-brand-green text-xs sm:text-[11px] font-semibold text-brand-ink shadow-sm cursor-pointer transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-brand-green" aria-hidden="true" />
                <span>Close-up</span>
              </button>
            </div>
          </div>

          {/* Compact Lazy Thumbnail Strip (only shown for multi-photo listings) */}
          {photos.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-0.5">
              {photos.map((src, idx) => (
                <button
                  key={`${src.slice(0, 32)}-${idx}`}
                  type="button"
                  onClick={() => setActivePhotoIndex(idx)}
                  aria-label={`Show photo ${idx + 1}`}
                  className={`w-16 h-20 rounded-xl overflow-hidden border shrink-0 bg-brand-stone cursor-pointer transition-all ${
                    activePhotoIndex === idx
                      ? 'border-brand-green ring-2 ring-brand-green/30'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={src}
                    alt={`${product.title} view ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Clean Conversion-Ordered Purchase Column */}
        <div className="lg:col-span-5 bg-brand-surface border border-brand-border rounded-xl p-5 sm:p-6 space-y-5 lg:sticky lg:top-24 shadow-xs min-w-0">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs text-brand-muted flex-wrap">
              <ConditionBadge grade={resolveProductConditionGrade(product)} showMeter size="sm" />
              <span aria-hidden="true">·</span>
              <span>{product.brand}</span>
              <span aria-hidden="true">·</span>
              <span>{product.gender}</span>
              <span aria-hidden="true">·</span>
              <span>Listed {formatRelativeDate(product.createdAt)}</span>
            </div>

            <h1 className="font-display font-bold text-2xl sm:text-[1.75rem] text-brand-ink leading-tight break-anywhere">
              {product.title}
            </h1>

            <div className="flex items-baseline gap-3 pt-0.5 flex-wrap">
              <span className="font-display font-bold text-2xl sm:text-3xl text-brand-ink tabular-nums">
                {formatCedi(hasAgreedOffer ? buyerOffer.agreedPrice! : product.price)}
              </span>
              {hasAgreedOffer ? (
                <span className="text-xs font-mono font-semibold text-brand-green">
                  Agreed price (Asking: <span className="line-through tabular-nums">{formatCedi(product.price)}</span>)
                </span>
              ) : product.previousPrice && product.previousPrice > product.price ? (
                <>
                  <span className="text-base text-brand-muted line-through tabular-nums">
                    {formatCedi(product.previousPrice)}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-brand-orange text-[#FFFDF8] text-xs font-mono font-bold tabular-nums">
                    Save {formatCedi(product.previousPrice - product.price)}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          {/* Key Specs */}
          <div className="py-3 border-y border-brand-border">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div>
                <p className="text-xs text-brand-muted">Size</p>
                <p className="font-semibold text-brand-ink mt-0.5">{product.size}</p>
              </div>
              <div>
                <p className="text-xs text-brand-muted">Grade</p>
                <p className="font-semibold text-brand-ink mt-0.5 truncate">
                  {resolveProductConditionGrade(product)}
                </p>
              </div>
              <div>
                <p className="text-xs text-brand-muted">Colour</p>
                <p className="font-semibold text-brand-ink mt-0.5 inline-flex items-center gap-1.5 max-w-full">
                  <span
                    className="w-3.5 h-3.5 rounded-[3px] border border-black/15 shrink-0 inline-block"
                    style={{ backgroundColor: product.garmentArt.primaryColor }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{getSwatchLabel(product.garmentArt.primaryColor)}</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-brand-muted">Stock</p>
                <p
                  className={`font-semibold mt-0.5 tabular-nums ${
                    isSoldOut || reservedForOther ? 'text-brand-orange' : 'text-brand-green'
                  }`}
                >
                  {isSoldOut ? 'Sold out' : reservedForOther ? 'Reserved' : product.stock === 1 ? '1 of 1' : `${product.stock} left`}
                </p>
              </div>
            </div>
          </div>

          {/* Live Negotiation Callout (if buyer has an active or recent offer on this item) */}
          {buyerOffer && !buyerOffer.consumedByOrderRef && (
            <div className="rounded-xl bg-brand-cream border border-brand-border p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-brand-ink">Your negotiation: {buyerOffer.status}</span>
                  {buyerOffer.status === 'Countered' && buyerOffer.lastActionBy === 'seller' && (
                    <span className="px-1.5 py-0.5 rounded bg-brand-green-soft text-brand-green-dark text-[11px] font-bold">
                      Your turn
                    </span>
                  )}
                </div>
                <Link to="/offers" className="font-semibold text-brand-green hover:underline">
                  View history
                </Link>
              </div>
              {buyerOffer.status !== 'Countered' && !hasAgreedOffer && (
                <p className="text-brand-muted">
                  {getOfferTurnDescriptor(buyerOffer).buyerLabel} ·{' '}
                  <strong className="text-brand-ink tabular-nums">
                    {formatCedi(buyerOffer.currentProposedPrice)}
                  </strong>
                </p>
              )}
              {buyerOffer.status === 'Countered' && buyerOffer.lastActionBy === 'seller' && !isOutOfStockCheck(isSoldOut, reservedForOther) && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-brand-ink">
                    Seller countered at <strong className="tabular-nums">{formatCedi(buyerOffer.currentProposedPrice)}</strong>
                  </span>
                  <button
                    type="button"
                    disabled={acceptingOffer}
                    onClick={async () => {
                      if (acceptingOffer) return;
                      setAcceptingOffer(true);
                      try {
                        await buyerAcceptCounterOffer(buyerOffer.id);
                      } finally {
                        setAcceptingOffer(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-brand-green text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {acceptingOffer
                      ? 'Accepting…'
                      : `Accept ${formatCedi(buyerOffer.currentProposedPrice)}`}
                  </button>
                </div>
              )}
              {hasAgreedOffer && !isSoldOut && (
                <button
                  type="button"
                  onClick={handleCheckoutAgreed}
                  className="w-full py-2 rounded-lg bg-brand-green text-white font-semibold cursor-pointer"
                >
                  Checkout at agreed price ({formatCedi(buyerOffer.agreedPrice!)})
                </button>
              )}
            </div>
          )}

          {/* Primary Buy + Make an Offer + Wishlist */}
          <div className="space-y-2.5">
            {!isSoldOut && !reservedForOther && product.stock > 1 && !hasAgreedOffer && (
              <div className="flex items-center justify-between pb-1">
                <span className="text-sm font-medium text-brand-ink">Quantity</span>
                <div className="inline-flex items-center border border-brand-border rounded-lg bg-brand-cream">
                  <button
                    type="button"
                    onClick={() => setSelectedQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="w-11 h-11 sm:w-9 sm:h-9 font-semibold text-brand-ink hover:bg-brand-stone cursor-pointer"
                  >
                    −
                  </button>
                  <span className="w-10 text-center text-sm font-semibold tabular-nums">{selectedQty}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedQty((q) => Math.min(remainingAddable || 1, q + 1))}
                    aria-label="Increase quantity"
                    className="w-11 h-11 sm:w-9 sm:h-9 font-semibold text-brand-ink hover:bg-brand-stone cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isSoldOut || reservedForOther || remainingAddable === 0}
                onClick={() => addToCart(product.id, selectedQty)}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-brand-green hover:bg-brand-green-dark disabled:bg-[#E7E5E4] disabled:text-[#57534E] disabled:border disabled:border-[#D6D3D1] dark:disabled:bg-[#282B3B] dark:disabled:text-[#CBD5E1] dark:disabled:border-[#41475E] text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                {isSoldOut
                  ? 'Sold out'
                  : reservedForOther
                    ? 'Reserved'
                    : remainingAddable === 0
                      ? 'In cart'
                      : hasAgreedOffer
                        ? `Add at ${formatCedi(buyerOffer!.agreedPrice!)}`
                        : 'Add to cart'}
              </button>

              {product.negotiable && !isSoldOut && !reservedForOther && !hasAgreedOffer && !isOwnListing ? (
                <button
                  type="button"
                  onClick={() => openOfferModal(product.id)}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 border-brand-green bg-brand-surface hover:bg-brand-green-soft text-brand-green text-sm font-bold transition-colors cursor-pointer"
                >
                  <Handshake className="w-4 h-4" aria-hidden="true" />
                  Make an Offer
                </button>
              ) : (
                <button
                  type="button"
                  aria-pressed={saved}
                  onClick={() => toggleWishlist(product.id)}
                  className={`min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                    saved
                      ? 'border-brand-orange bg-brand-orange/10 text-brand-orange'
                      : 'border-brand-border bg-brand-surface text-brand-ink hover:border-brand-ink/40'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
                  {saved ? 'Saved to wishlist' : 'Save to wishlist'}
                </button>
              )}
            </div>

            {product.negotiable && !isSoldOut && !reservedForOther && !hasAgreedOffer && !isOwnListing && (
              <button
                type="button"
                aria-pressed={saved}
                onClick={() => toggleWishlist(product.id)}
                className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  saved
                    ? 'border-brand-orange bg-brand-orange/10 text-brand-orange'
                    : 'border-brand-border bg-brand-cream text-brand-ink hover:border-brand-ink/40'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
                {saved ? 'Saved in wishlist' : 'Save to wishlist'}
              </button>
            )}

            {cartEntry && (
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-brand-green-soft text-xs font-medium text-brand-green-dark">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4" />
                  {cartEntry.quantity} in your cart
                </span>
                <Link to="/cart" className="font-semibold underline">
                  Go to cart &amp; checkout →
                </Link>
              </div>
            )}
          </div>

          {/* Visual 4-Tier Cloth Condition Scale */}
          <ConditionScaleCard
            grade={resolveProductConditionGrade(product)}
            defectNote={product.defects}
          />

          {/* Description */}
          <div className="space-y-2 pt-1">
            <h2 className="font-display font-semibold text-sm text-brand-ink">Item description</h2>
            <p className="text-sm text-brand-muted leading-relaxed break-anywhere">
              {product.description}
            </p>
            {product.garmentArt.fabricNote && (
              <p className="text-xs text-brand-muted pt-1">Material: {product.garmentArt.fabricNote}</p>
            )}
          </div>

          {/* Delivery & Pickup */}
          <div className="rounded-lg bg-brand-cream border border-brand-border p-3.5 text-xs">
            <div className="flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-brand-green mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-brand-ink">{product.deliveryOption}</p>
                <p className="text-brand-muted mt-0.5">
                  Item is in <strong className="text-brand-ink">{product.location}</strong>. Standard rider delivery is GH₵ 25 (free over GH₵ 350).
                </p>
              </div>
            </div>
          </div>

          {/* Meetup & Payment Safety Tip */}
          <div className="rounded-lg bg-brand-green-soft/45 border border-brand-green/25 p-3.5 text-xs space-y-1.5">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-brand-green mt-0.5 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-brand-ink">Peer-to-peer safety tip</p>
                <p className="text-brand-muted leading-relaxed">
                  Meet in well-lit public places for pickup, inspect the garment before paying, and never share Mobile Money PINs or OTPs.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-0.5">
                  <Link to="/buyer-policy" className="font-semibold text-brand-green hover:underline">
                    Buyer Policy
                  </Link>
                  <Link to="/dispute-resolution" className="font-semibold text-brand-green hover:underline">
                    Dispute Resolution
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      setReportTarget({
                        type: 'listing',
                        id: product.id,
                        label: product.title,
                      })
                    }
                    className="inline-flex items-center gap-1 font-semibold text-brand-danger hover:underline cursor-pointer"
                  >
                    <Flag className="w-3 h-3" aria-hidden="true" />
                    Report listing
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Seller Profile Card (No fake verification claims) */}
          {seller && (
            <div className="pt-3 border-t border-brand-border space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-lg text-white font-display font-bold text-sm flex items-center justify-center shrink-0"
                    style={{ backgroundColor: seller.avatarColor }}
                    aria-hidden="true"
                  >
                    {seller.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div>
                    <Link
                      to={`/seller-profile/${seller.id}`}
                      className="font-display font-bold text-sm text-brand-ink hover:text-brand-green"
                    >
                      {seller.shopName}
                    </Link>
                    <p className="text-xs text-brand-muted flex items-center gap-1 mt-0.5">
                      <span>{seller.name}</span>
                      <span aria-hidden="true">·</span>
                      <MapPin className="w-3 h-3 text-brand-green" />
                      <span>{seller.location}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                  {canEditListing && (
                    <Link
                      to={`/seller/edit/${product.id}`}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-ink hover:border-brand-green whitespace-nowrap"
                    >
                      <Pencil className="w-3 h-3 text-brand-green" aria-hidden="true" />
                      Edit
                    </Link>
                  )}
                  {!isOwnListing && (
                    <Link
                      to={`/messages?seller=${encodeURIComponent(seller.id)}&product=${encodeURIComponent(product.id)}&title=${encodeURIComponent(product.title)}`}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-green-soft text-brand-green-dark hover:bg-brand-green hover:text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      Message
                    </Link>
                  )}
                  <Link
                    to={`/seller-profile/${seller.id}`}
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-ink hover:border-brand-green whitespace-nowrap"
                  >
                    View shop
                  </Link>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-brand-muted">
                <span className="tabular-nums">
                  {sellerRatingSummary && sellerRatingSummary.average !== null
                    ? `${sellerRatingSummary.average.toFixed(1)} ★ (${sellerRatingSummary.count} ${
                        sellerRatingSummary.count === 1 ? 'review' : 'reviews'
                      })`
                    : 'No buyer reviews yet'}
                </span>
                <span>Joined {seller.joinedYear}</span>
                <span>{seller.location}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Buyer Reviews & Seller Feedback */}
      <section className="pt-6 border-t border-brand-border space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-xl text-brand-ink">
              Buyer Reviews &amp; Fit Comments
            </h2>
            <p className="text-xs text-brand-muted mt-0.5">
              {seller && sellerRatingSummary && sellerRatingSummary.average !== null
                ? `${sellerRatingSummary.average.toFixed(1)} ★ average across ${sellerRatingSummary.count} ${
                    sellerRatingSummary.count === 1 ? 'review' : 'reviews'
                  } for ${seller.shopName}`
                : 'Buyer reviews appear here once delivered orders are marked received.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {deliveredOrderMatch ? (
              <button
                type="button"
                onClick={() => setReviewModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <Star className="w-3.5 h-3.5 fill-brand-yellow text-brand-yellow" />
                {myDeliveredReview ? 'Edit your review' : 'Leave a review'}
              </button>
            ) : (
              <Link
                to="/orders"
                className="text-xs font-semibold text-brand-green hover:underline"
              >
                Review a delivered order →
              </Link>
            )}
          </div>
        </div>

        {productReviews.length === 0 && otherSellerReviews.length === 0 ? (
          <div className="bg-brand-surface border border-brand-border rounded-xl p-6 text-sm text-brand-muted">
            No reviews yet for this listing or seller closet. Once a buyer receives their order, their comment and fit feedback will show here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...productReviews, ...otherSellerReviews].map((review) => {
              const isForThisItem = review.productId === product.id;
              return (
                <article
                  key={review.id}
                  className="bg-brand-surface border border-brand-border rounded-xl p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="inline-flex items-center gap-0.5"
                      aria-label={`${review.rating} out of 5 stars`}
                    >
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`w-3.5 h-3.5 ${
                            idx < review.rating
                              ? 'fill-brand-yellow text-brand-yellow'
                              : 'text-brand-border'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-brand-muted">
                      {formatRelativeDate(review.createdAt)}
                    </span>
                  </div>

                  <p className="text-sm text-brand-ink leading-relaxed">{review.comment}</p>

                  <div className="pt-2 border-t border-brand-border/60 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-brand-muted">
                    <span className="font-semibold text-brand-ink">{review.buyerName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{review.buyerLocation}</span>
                    {review.fitFeedback && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-brand-green font-medium">{review.fitFeedback}</span>
                      </>
                    )}
                    {!isForThisItem && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[220px]">
                          Bought: {review.productTitle}
                        </span>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Similar To This Piece (Multi-Signal Weighted Ranking) */}
      {similarMatches.length > 0 && (
        <section className="pt-6 border-t border-brand-border">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display font-bold text-xl text-brand-ink">Similar to this piece</h2>
              <p className="text-xs text-brand-muted mt-0.5">
                Ranked by cut, category, colour swatch, size, and price range
              </p>
            </div>
            <Link
              to={`/?category=${encodeURIComponent(product.category)}`}
              className="text-sm font-semibold text-brand-green hover:underline"
            >
              See more
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
            {similarMatches.map(({ product: item, reason }) => (
              <div key={item.id} className="space-y-1.5">
                <ProductCard product={item} />
                <p className="text-[11px] text-brand-muted px-0.5 truncate">{reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed (compact cards) */}
      <RecentlyViewedShelf
        items={recentOtherProducts}
        onClear={clearRecentlyViewed}
        className="pt-6 border-t border-brand-border"
      />

      {/* Lazy-Loaded Gallery Modal (only fetched/mounted when buyer opens Full view or Close-up) */}
      {galleryMounted && (
        <Suspense fallback={null}>
          <PhotoGalleryModal
            open={galleryOpen}
            onClose={() => setGalleryOpen(false)}
            title={product.title}
            photos={photos}
            garmentArt={product.garmentArt}
            initialIndex={activePhotoIndex}
            initialZoomMode={galleryMode}
          />
        </Suspense>
      )}

      {deliveredOrderMatch && (
        <ReviewModal
          open={reviewModalOpen}
          onClose={() => setReviewModalOpen(false)}
          orderReference={deliveredOrderMatch.orderReference}
          item={deliveredOrderMatch.item}
          sellerName={seller?.shopName}
          existingReview={myDeliveredReview}
        />
      )}

      <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />

      {/* Mobile Sticky Bottom Conversion Bar (single fixed bar on PDP; <12% of mobile viewport) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-35 bg-brand-surface/95 backdrop-blur-md border-t border-brand-border px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(22,21,28,0.08)]">
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="font-display font-bold text-base text-brand-ink tabular-nums leading-tight truncate">
              {formatCedi(hasAgreedOffer ? buyerOffer!.agreedPrice! : product.price)}
            </p>
            <p className="text-[11px] text-brand-muted truncate">
              {isSoldOut
                ? 'Sold out'
                : reservedForOther
                  ? 'Reserved'
                  : hasAgreedOffer
                    ? 'Agreed offer'
                    : `Size ${product.size} · ${resolveProductConditionGrade(product)}`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {product.negotiable && !isSoldOut && !reservedForOther && !hasAgreedOffer && !isOwnListing && (
              <button
                type="button"
                onClick={() => openOfferModal(product.id)}
                className="min-h-[42px] px-3.5 rounded-lg border border-brand-green text-brand-green text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Offer
              </button>
            )}
            <button
              type="button"
              disabled={isSoldOut || reservedForOther || remainingAddable === 0}
              onClick={() => addToCart(product.id, selectedQty)}
              className="min-h-[42px] px-4 rounded-lg bg-brand-green hover:bg-brand-green-dark disabled:bg-[#E7E5E4] disabled:text-[#57534E] disabled:border disabled:border-[#D6D3D1] dark:disabled:bg-[#282B3B] dark:disabled:text-[#CBD5E1] dark:disabled:border-[#41475E] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              {isSoldOut
                ? 'Sold out'
                : reservedForOther
                  ? 'Reserved'
                  : remainingAddable === 0
                    ? 'In cart'
                    : 'Add to cart'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function isOutOfStockCheck(soldOut: boolean, reserved: boolean) {
  return soldOut || reserved;
}
