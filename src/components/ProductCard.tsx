import React from 'react';
import { Camera, Heart, MapPin, Tag } from 'lucide-react';
import { motion } from 'motion/react';
import { useMarketplace } from '../context/MarketplaceContext';
import { formatCedi } from '../lib/format';
import { Link } from '../lib/router';
import { Product } from '../types/marketplace';
import { ProductMedia } from './ProductMedia';

function getConditionBadgeClasses(condition: string): string {
  const normalized = condition.toLowerCase();
  if (normalized === 'new' || normalized === 'like new') {
    return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300';
  }
  if (normalized.includes('slight') || normalized === 'good') {
    return 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300';
  }
  return 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300';
}

export function ProductCard({
  product,
  layout = 'grid',
}: {
  product: Product;
  layout?: 'grid' | 'list';
}) {
  const {
    isInWishlist,
    toggleWishlist,
    getSellerById,
    openOfferModal,
    getBuyerOfferForProduct,
    isProductReservedForAnotherBuyer,
  } = useMarketplace();

  const saved = isInWishlist(product.id);
  const seller = getSellerById(product.sellerId);
  const isSoldOut = product.stock <= 0 || product.active === false;
  const reservedForOther = isProductReservedForAnotherBuyer(product.id);
  const buyerOffer = getBuyerOfferForProduct(product.id);
  const primaryPhoto = product.images?.[0] || product.imageUrl;
  const photoCount = product.images?.length ?? (product.imageUrl ? 1 : 0);

  const hasDiscount = Boolean(product.previousPrice && product.previousPrice > product.price);
  const discountPercent = hasDiscount
    ? Math.round(((product.previousPrice! - product.price) / product.previousPrice!) * 100)
    : 0;

  const availabilityLabel = isSoldOut
    ? 'Sold out'
    : reservedForOther
      ? 'Reserved'
      : product.stock === 1
        ? '1 left'
        : `${product.stock} in stock`;

  const handleWishlistClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product.id);
  };

  const handleOfferClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    openOfferModal(product.id);
  };

  const offerControl =
    !isSoldOut && !reservedForOther && product.negotiable ? (
      buyerOffer &&
      !buyerOffer.consumedByOrderRef &&
      buyerOffer.status !== 'Rejected' &&
      buyerOffer.status !== 'Withdrawn' &&
      buyerOffer.status !== 'Expired' ? (
        <Link
          to="/offers"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-green-soft text-brand-green-dark dark:text-violet-200 text-[11px] font-bold hover:underline whitespace-nowrap"
        >
          {buyerOffer.status === 'Accepted'
            ? `Agreed ${formatCedi(buyerOffer.agreedPrice ?? buyerOffer.currentProposedPrice)}`
            : buyerOffer.status === 'Countered'
              ? `Counter ${formatCedi(buyerOffer.currentProposedPrice)}`
              : `Offer ${formatCedi(buyerOffer.currentProposedPrice)}`}
        </Link>
      ) : (
        <button
          type="button"
          onClick={handleOfferClick}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-green-soft hover:bg-brand-green hover:text-white text-brand-green-dark dark:text-violet-200 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Tag className="w-2.5 h-2.5" aria-hidden="true" />
          Make offer
        </button>
      )
    ) : null;

  if (layout === 'list') {
    return (
      <article className="group bg-brand-surface border border-brand-border hover:border-brand-green hover:shadow-md rounded-2xl p-3 sm:p-4 flex gap-3.5 sm:gap-5 items-start transition-all duration-200">
        <Link
          to={`/product/${product.id}`}
          className="w-28 sm:w-36 aspect-[4/4.5] rounded-xl bg-brand-stone shrink-0 relative overflow-hidden"
        >
          <ProductMedia
            imageUrl={primaryPhoto}
            garmentArt={product.garmentArt}
            title={product.title}
            className={`w-full h-full group-hover:scale-[1.04] transition-transform duration-200 ${
              isSoldOut ? 'opacity-65' : ''
            }`}
          />
          {hasDiscount && discountPercent > 0 && !isSoldOut && (
            <span className="pointer-events-none absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-brand-orange text-white text-[10px] font-extrabold tabular-nums shadow-xs">
              -{discountPercent}%
            </span>
          )}
          {photoCount > 1 && (
            <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-semibold tabular-nums">
              <Camera className="w-2.5 h-2.5" aria-hidden="true" />
              {photoCount}
            </span>
          )}
        </Link>

        <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch py-0.5 gap-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-display font-extrabold text-base sm:text-lg text-brand-green dark:text-violet-300 tabular-nums">
                  {formatCedi(product.price)}
                </span>
                {hasDiscount && (
                  <span className="text-xs text-brand-muted line-through tabular-nums">
                    {formatCedi(product.previousPrice!)}
                  </span>
                )}
                <span
                  className={`text-xs font-semibold ${
                    isSoldOut || reservedForOther
                      ? 'text-brand-orange'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  · {availabilityLabel}
                </span>
              </div>

              <Link
                to={`/product/${product.id}`}
                className="font-semibold text-sm sm:text-base text-brand-ink hover:text-brand-green transition-colors line-clamp-2 block"
              >
                {product.title}
              </Link>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {product.condition && (
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${getConditionBadgeClasses(
                      product.condition,
                    )}`}
                  >
                    {product.condition}
                  </span>
                )}
                {product.size && (
                  <span className="text-brand-muted font-medium">Size {product.size}</span>
                )}
                {product.brand && (
                  <span className="text-brand-muted">· {product.brand}</span>
                )}
                {product.location && (
                  <span className="inline-flex items-center gap-0.5 text-brand-muted">
                    · <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                    {product.location}
                  </span>
                )}
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.84 }}
              onClick={handleWishlistClick}
              aria-pressed={saved}
              aria-label={
                saved ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`
              }
              className={`w-10 h-10 rounded-full shrink-0 inline-flex items-center justify-center transition-colors cursor-pointer ${
                saved
                  ? 'text-brand-orange bg-rose-50 dark:bg-rose-500/15'
                  : 'text-brand-muted hover:text-brand-orange hover:bg-brand-cream'
              }`}
            >
              <Heart className={`w-[18px] h-[18px] ${saved ? 'fill-current' : ''}`} />
            </motion.button>
          </div>

          <div className="pt-2 border-t border-brand-border/60 flex items-center justify-between gap-3 text-xs text-brand-muted">
            {seller ? (
              <Link
                to={`/seller-profile/${seller.id}`}
                className="font-medium hover:text-brand-green truncate transition-colors"
              >
                {seller.shopName}
              </Link>
            ) : (
              <span />
            )}
            {offerControl}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group bg-brand-surface border border-brand-border hover:border-brand-green hover:shadow-lg hover:shadow-violet-950/10 dark:hover:shadow-black/40 hover:-translate-y-0.5 rounded-2xl overflow-hidden flex flex-col transition-all duration-200">
      {/* Crisp Portrait Photo Frame */}
      <div className="relative aspect-[4/4.5] bg-brand-stone overflow-hidden">
        <Link to={`/product/${product.id}`} className="block w-full h-full">
          <ProductMedia
            imageUrl={primaryPhoto}
            garmentArt={product.garmentArt}
            title={product.title}
            className={`w-full h-full transition-transform duration-250 ease-out group-hover:scale-[1.04] ${
              isSoldOut ? 'opacity-65' : ''
            }`}
          />
        </Link>

        {/* Top-left badge: Unavailable OR real discount only */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col items-start gap-1">
          {(isSoldOut || reservedForOther) ? (
            <span className="px-2 py-0.5 rounded-md bg-black/80 text-white text-[11px] font-bold shadow-xs">
              {isSoldOut ? 'Sold out' : 'Reserved'}
            </span>
          ) : hasDiscount && discountPercent > 0 ? (
            <span className="px-2 py-0.5 rounded-md bg-brand-orange text-white text-[11px] font-extrabold tabular-nums shadow-xs">
              -{discountPercent}%
            </span>
          ) : null}
        </div>

        {/* Photo count badge for multi-image listings */}
        {photoCount > 1 && (
          <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-semibold tabular-nums">
            <Camera className="w-2.5 h-2.5" aria-hidden="true" />
            {photoCount}
          </span>
        )}

        {/* Animated Save / Wishlist Button */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.82 }}
          animate={saved ? { scale: [1, 1.18, 1] } : { scale: 1 }}
          transition={{ duration: 0.22 }}
          onClick={handleWishlistClick}
          aria-pressed={saved}
          aria-label={
            saved ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`
          }
          className={`absolute top-2 right-2 w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shadow-sm ${
            saved
              ? 'bg-brand-surface text-brand-orange'
              : 'bg-brand-surface/90 text-brand-ink hover:bg-brand-surface hover:text-brand-orange'
          }`}
        >
          <Heart className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
        </motion.button>
      </div>

      {/* Elevated Card Body */}
      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-1.5">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="font-display font-extrabold text-[15px] sm:text-base text-brand-green dark:text-violet-300 tabular-nums">
                {formatCedi(product.price)}
              </span>
              {hasDiscount && (
                <span className="text-[11px] text-brand-muted line-through tabular-nums truncate">
                  {formatCedi(product.previousPrice!)}
                </span>
              )}
            </div>
            <span
              className={`text-[10px] font-semibold shrink-0 tabular-nums ${
                isSoldOut || reservedForOther
                  ? 'text-brand-orange'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {availabilityLabel}
            </span>
          </div>

          <Link
            to={`/product/${product.id}`}
            className="text-sm font-semibold text-brand-ink hover:text-brand-green transition-colors line-clamp-1 block leading-snug"
          >
            {product.title}
          </Link>

          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
            {product.condition && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${getConditionBadgeClasses(
                  product.condition,
                )}`}
              >
                {product.condition}
              </span>
            )}
            {product.size && (
              <span className="text-[11px] font-medium text-brand-muted">
                Size {product.size}
              </span>
            )}
          </div>

          {product.location && (
            <p className="inline-flex items-center gap-1 text-[11px] text-brand-muted truncate max-w-full pt-0.5">
              <MapPin className="w-3 h-3 shrink-0 text-brand-muted/80" aria-hidden="true" />
              <span className="truncate">{product.location}</span>
            </p>
          )}
        </div>

        {(offerControl || seller) && (
          <div className="pt-2 border-t border-brand-border/60 flex items-center justify-between gap-1.5 text-xs">
            {seller ? (
              <Link
                to={`/seller-profile/${seller.id}`}
                className="text-[11px] font-medium text-brand-muted hover:text-brand-green truncate transition-colors"
              >
                {seller.shopName}
              </Link>
            ) : (
              <span />
            )}
            {offerControl}
          </div>
        )}
      </div>
    </article>
  );
}
