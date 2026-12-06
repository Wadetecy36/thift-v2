import React from 'react';
import { Camera, Heart, MapPin } from 'lucide-react';
import { motion } from 'motion/react';
import { useMarketplace } from '../context/MarketplaceContext';
import { resolveProductConditionGrade } from '../lib/conditionSystem';
import { formatCedi } from '../lib/format';
import { Link } from '../lib/router';
import { Product } from '../types/marketplace';
import { ConditionBadge } from './ConditionBadge';
import { ProductMedia } from './ProductMedia';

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
  const conditionGrade = resolveProductConditionGrade(product);

  const hasDiscount = Boolean(product.previousPrice && product.previousPrice > product.price);
  const discountPercent = hasDiscount
    ? Math.round(((product.previousPrice! - product.price) / product.previousPrice!) * 100)
    : 0;

  const availabilityLabel = isSoldOut
    ? 'Sold'
    : reservedForOther
      ? 'Reserved'
      : product.stock === 1
        ? '1 of 1'
        : `${product.stock} left`;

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
          className="text-xs font-medium text-brand-green hover:underline whitespace-nowrap tabular-nums"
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
          className="px-2.5 py-1 rounded-md border border-brand-border bg-brand-cream hover:border-brand-green hover:bg-brand-green hover:text-white dark:hover:text-[#0F1A14] text-brand-ink text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
        >
          Make offer
        </button>
      )
    ) : null;

  if (layout === 'list') {
    return (
      <article className="group bg-brand-surface border border-brand-border hover:border-brand-green rounded-xl p-3.5 sm:p-4 flex gap-4 sm:gap-5 items-start transition-colors">
        <Link
          to={`/product/${product.id}`}
          className="w-28 sm:w-36 aspect-[4/4.6] rounded-lg bg-brand-stone shrink-0 relative overflow-hidden"
        >
          <ProductMedia
            imageUrl={primaryPhoto}
            garmentArt={product.garmentArt}
            title={product.title}
            className={`w-full h-full group-hover:scale-[1.03] transition-transform duration-300 ${
              isSoldOut ? 'opacity-60 grayscale-[35%]' : ''
            }`}
          />
          {hasDiscount && discountPercent > 0 && !isSoldOut && (
            <span className="pointer-events-none absolute top-2 left-2 px-1.5 py-0.5 rounded bg-brand-orange text-white text-[11px] font-mono font-semibold tabular-nums">
              -{discountPercent}%
            </span>
          )}
          {photoCount > 1 && (
            <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#1C1814]/80 text-[#F6F3EC] text-[10px] font-mono tabular-nums">
              <Camera className="w-2.5 h-2.5" aria-hidden="true" />
              {photoCount}
            </span>
          )}
        </Link>

        <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch py-0.5 gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-sans font-bold text-base sm:text-lg text-brand-ink tabular-nums">
                  {formatCedi(product.price)}
                </span>
                {hasDiscount && (
                  <span className="text-xs text-brand-muted line-through tabular-nums">
                    {formatCedi(product.previousPrice!)}
                  </span>
                )}
                <span
                  className={`text-xs font-medium ${
                    isSoldOut || reservedForOther
                      ? 'text-brand-orange'
                      : 'text-brand-muted'
                  }`}
                >
                  · {availabilityLabel}
                </span>
              </div>

              <Link
                to={`/product/${product.id}`}
                className="font-sans font-semibold text-sm sm:text-base text-brand-ink hover:text-brand-green transition-colors line-clamp-2 block"
              >
                {product.title}
              </Link>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-brand-muted pt-0.5">
                <ConditionBadge grade={conditionGrade} showMeter size="sm" />
                {product.size && (
                  <span className="font-mono text-brand-ink">Size {product.size}</span>
                )}
                {product.brand && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{product.brand}</span>
                  </>
                )}
                {product.location && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {product.location}
                    </span>
                  </>
                )}
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              onClick={handleWishlistClick}
              aria-pressed={saved}
              aria-label={
                saved ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`
              }
              className={`w-10 h-10 rounded-full shrink-0 inline-flex items-center justify-center transition-colors cursor-pointer ${
                saved
                  ? 'text-brand-orange bg-[#FAF0EC] dark:bg-[#3D1E17]'
                  : 'text-brand-muted hover:text-brand-orange hover:bg-brand-cream'
              }`}
            >
              <Heart className={`w-[18px] h-[18px] ${saved ? 'fill-current' : ''}`} />
            </motion.button>
          </div>

          <div className="pt-2.5 border-t border-brand-border flex items-center justify-between gap-3 text-xs text-brand-muted">
            {seller ? (
              <Link
                to={`/seller-profile/${seller.id}`}
                className="font-medium hover:text-brand-ink hover:underline truncate transition-colors"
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
    <article className="group bg-brand-surface border border-brand-border hover:border-brand-green hover:shadow-[0_6px_20px_rgba(28,24,20,0.08)] dark:hover:shadow-[0_8px_24px_rgba(0,0,0,0.4)] rounded-xl overflow-hidden flex flex-col transition-all duration-200">
      {/* Portrait Garment Frame */}
      <div className="relative aspect-[4/4.6] bg-brand-stone overflow-hidden">
        <Link to={`/product/${product.id}`} className="block w-full h-full">
          <ProductMedia
            imageUrl={primaryPhoto}
            garmentArt={product.garmentArt}
            title={product.title}
            className={`w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
              isSoldOut ? 'opacity-60 grayscale-[35%]' : ''
            }`}
          />
        </Link>

        {/* Top-left stamp: Sold/Reserved OR real markdown discount */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col items-start gap-1">
          {isSoldOut || reservedForOther ? (
            <span className="px-2 py-0.5 rounded bg-[#1C1814]/88 text-[#F6F3EC] text-[11px] font-medium">
              {isSoldOut ? 'Sold out' : 'Reserved'}
            </span>
          ) : hasDiscount && discountPercent > 0 ? (
            <span className="px-1.5 py-0.5 rounded bg-brand-orange text-white text-[11px] font-mono font-semibold tabular-nums">
              -{discountPercent}%
            </span>
          ) : null}
        </div>

        {/* Photo count indicator for multi-image listings */}
        {photoCount > 1 && (
          <span className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#1C1814]/80 text-[#F6F3EC] text-[10px] font-mono tabular-nums">
            <Camera className="w-2.5 h-2.5" aria-hidden="true" />
            {photoCount}
          </span>
        )}

        {/* Save / Wishlist Button */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.86 }}
          onClick={handleWishlistClick}
          aria-pressed={saved}
          aria-label={
            saved ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`
          }
          className={`absolute top-2.5 right-2.5 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer border border-brand-border/70 ${
            saved
              ? 'bg-brand-surface text-brand-orange'
              : 'bg-brand-surface/95 text-brand-ink hover:text-brand-orange'
          }`}
        >
          <Heart className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
        </motion.button>
      </div>

      {/* Card Body */}
      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-1.5">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="font-sans font-bold text-[15px] sm:text-base text-brand-ink tabular-nums">
                {formatCedi(product.price)}
              </span>
              {hasDiscount && (
                <span className="text-[11px] text-brand-muted line-through tabular-nums truncate">
                  {formatCedi(product.previousPrice!)}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] font-medium shrink-0 tabular-nums ${
                isSoldOut || reservedForOther
                  ? 'text-brand-orange'
                  : 'text-brand-muted'
              }`}
            >
              {availabilityLabel}
            </span>
          </div>

          <Link
            to={`/product/${product.id}`}
            className="text-[13px] sm:text-sm font-medium text-brand-ink hover:text-brand-green transition-colors line-clamp-1 block leading-snug"
          >
            {product.title}
          </Link>

          <div className="flex items-center gap-1.5 flex-wrap pt-0.5 text-[11px] text-brand-muted">
            <ConditionBadge grade={conditionGrade} size="xs" />
            {product.size && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-brand-muted">{product.size}</span>
              </>
            )}
          </div>

          {product.location && (
            <p className="text-[11px] text-brand-muted truncate max-w-full">
              {product.location}
            </p>
          )}
        </div>

        {(offerControl || seller) && (
          <div className="pt-2.5 border-t border-brand-border flex items-center justify-between gap-2 text-xs">
            {seller ? (
              <Link
                to={`/seller-profile/${seller.id}`}
                className="text-[11px] font-medium text-brand-muted hover:text-brand-ink hover:underline truncate transition-colors"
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
