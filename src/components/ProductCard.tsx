import React from 'react';
import { Camera, Heart, MapPin } from 'lucide-react';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { resolveProductConditionGrade } from '../lib/conditionSystem';
import { formatCedi, formatRelativeDate } from '../lib/format';
import { Link } from '../lib/router';
import { Product } from '../types/marketplace';
import { ConditionBadge } from './ConditionBadge';
import { ProductMedia } from './ProductMedia';

function ProductCardImpl({
  product,
  layout = 'grid',
  priority = false,
}: {
  product: Product;
  layout?: 'grid' | 'list';
  priority?: boolean;
}) {
  const {
    isInWishlist,
    toggleWishlist,
    getSellerById,
    openOfferModal,
    getBuyerOfferForProduct,
    isProductReservedForAnotherBuyer,
  } = useMarketplace();
  const { user: firebaseUser } = useFirebaseAuth();

  const saved = isInWishlist(product.id);
  const seller = getSellerById(product.sellerId);
  const isSoldOut = product.stock <= 0 || product.active === false;
  const reservedForOther = isProductReservedForAnotherBuyer(product.id);
  const buyerOffer = getBuyerOfferForProduct(product.id);
  const isOwnListing = Boolean(firebaseUser && product.sellerId === firebaseUser.uid);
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

  const shortCategory = product.category
    .replace("'s Clothing", '')
    .replace('Clothing', '')
    .trim();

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
    !isSoldOut && !reservedForOther && product.negotiable && !isOwnListing ? (
      buyerOffer &&
      !buyerOffer.consumedByOrderRef &&
      buyerOffer.status !== 'Rejected' &&
      buyerOffer.status !== 'Withdrawn' &&
      buyerOffer.status !== 'Expired' ? (
        <Link
          to="/offers"
          className="min-h-[32px] inline-flex items-center text-xs font-bold text-brand-green underline decoration-2 underline-offset-4 hover:decoration-brand-mustard whitespace-nowrap tabular-nums"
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
          className="min-h-[32px] px-2.5 py-1 rounded-md border-2 border-brand-border-strong bg-brand-surface hover:bg-brand-mustard text-brand-ink hover:text-brand-mustard-fg text-[11px] font-extrabold transition-[background-color,color,transform,box-shadow] duration-150 active:translate-y-[1px] cursor-pointer whitespace-nowrap"
        >
          Make offer
        </button>
      )
    ) : null;

  if (layout === 'list') {
    return (
      <article className="group bg-brand-surface border-2 border-brand-border hover:border-brand-border-strong hover:shadow-[var(--th-shadow-sm)] rounded-xl p-3 sm:p-4 flex gap-3.5 sm:gap-5 items-start transition-[border-color,box-shadow] duration-150">
        <Link
          to={`/product/${product.id}`}
          className="w-28 sm:w-36 aspect-[4/5] rounded-lg bg-brand-stone shrink-0 relative overflow-hidden border-2 border-brand-border-strong/20 group-hover:border-brand-border-strong transition-colors"
        >
          <ProductMedia
            imageUrl={primaryPhoto}
            garmentArt={product.garmentArt}
            title={product.title}
            loading={priority ? 'eager' : 'lazy'}
            className={`w-full h-full group-hover:scale-[1.04] transition-transform duration-500 ease-out ${
              isSoldOut ? 'opacity-60 grayscale-[35%]' : ''
            }`}
          />
          <div className="pointer-events-none absolute top-2 left-2 flex flex-col items-start gap-1">
            {isSoldOut || reservedForOther ? (
              <span className="px-2 py-0.5 rounded-md border-2 border-brand-border-strong bg-brand-inverse text-brand-inverse-fg text-[10.5px] font-extrabold uppercase tracking-[0.06em]">
                {isSoldOut ? 'Sold out' : 'Reserved'}
              </span>
            ) : (
              <ConditionBadge grade={conditionGrade} size="xs" />
            )}
            {hasDiscount && discountPercent > 0 && !isSoldOut && (
              <span className="px-1.5 py-0.5 rounded-md border-2 border-brand-border-strong bg-brand-terracotta-surface text-brand-terracotta-surface-fg text-[10.5px] font-mono font-extrabold tabular-nums">
                -{discountPercent}%
              </span>
            )}
          </div>
          {photoCount > 1 && (
            <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-brand-border-strong bg-brand-inverse/90 text-brand-inverse-fg text-[10px] font-mono tabular-nums">
              <Camera className="w-2.5 h-2.5" aria-hidden="true" />
              {photoCount}
            </span>
          )}
        </Link>

        <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch py-0.5 gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.09em] text-brand-muted truncate">
                {product.brand || 'THRIFTED'} · {shortCategory}
              </p>

              <Link
                to={`/product/${product.id}`}
                className="font-display font-bold text-base sm:text-lg text-brand-ink decoration-brand-mustard decoration-[3px] underline-offset-[3px] hover:underline line-clamp-2 break-anywhere block leading-snug"
              >
                {product.title}
              </Link>

              <div className="flex items-center gap-2 flex-wrap pt-0.5">
                <span
                  className={`font-display font-extrabold text-lg sm:text-xl tabular-nums ${
                    hasDiscount ? 'text-brand-terracotta' : 'text-brand-ink'
                  }`}
                >
                  {formatCedi(product.price)}
                </span>
                {hasDiscount && (
                  <span className="text-xs text-brand-muted line-through tabular-nums">
                    {formatCedi(product.previousPrice!)}
                  </span>
                )}
                {product.size && (
                  <span className="inline-flex items-center rounded-md border-2 border-brand-border px-2 py-0.5 text-xs font-bold text-brand-ink">
                    {product.size}
                  </span>
                )}
              </div>

              <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-muted pt-0.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {product.location} · {availabilityLabel} · {formatRelativeDate(product.createdAt)}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={handleWishlistClick}
              aria-pressed={saved}
              aria-label={
                saved ? `Remove ${product.title} from saved items` : `Save ${product.title} to saved items`
              }
              className="w-11 h-11 shrink-0 rounded-full border-2 border-brand-border-strong bg-brand-surface hover:bg-brand-mustard text-brand-ink inline-flex items-center justify-center transition-[background-color,transform] duration-150 active:scale-95 cursor-pointer"
            >
              <Heart
                className={`w-[18px] h-[18px] ${saved ? 'fill-brand-terracotta text-brand-terracotta' : ''}`}
                strokeWidth={2.25}
                aria-hidden="true"
              />
            </button>
          </div>

          <div className="pt-2.5 border-t-2 border-brand-border/60 flex items-center justify-between gap-3 text-xs text-brand-muted">
            {seller ? (
              <Link
                to={`/seller-profile/${seller.id}`}
                className="font-semibold hover:text-brand-ink hover:underline truncate transition-colors"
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
    <article className="group relative flex flex-col">
      {/* v0 Unboxed Framed Garment Photo */}
      <div className="relative overflow-hidden rounded-lg border-2 border-brand-border bg-brand-stone transition-colors duration-200 group-hover:border-brand-border-strong group-hover:shadow-[var(--th-shadow-sm)]">
        <Link to={`/product/${product.id}`} className="block w-full">
          <span className="relative block aspect-[4/5] overflow-hidden">
            <ProductMedia
              imageUrl={primaryPhoto}
              garmentArt={product.garmentArt}
              title={product.title}
              loading={priority ? 'eager' : 'lazy'}
              className={`w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.04] ${
                isSoldOut ? 'opacity-60 grayscale-[35%]' : ''
              }`}
            />
          </span>
        </Link>

        {/* Top-left condition / status / markdown stamp tags */}
        <div className="pointer-events-none absolute top-2 left-2 flex flex-col items-start gap-1">
          {isSoldOut || reservedForOther ? (
            <span className="px-2 py-0.5 rounded-md border-2 border-brand-border-strong bg-brand-inverse text-brand-inverse-fg text-[10.5px] font-extrabold uppercase tracking-[0.06em]">
              {isSoldOut ? 'Sold out' : 'Reserved'}
            </span>
          ) : (
            <ConditionBadge grade={conditionGrade} size="xs" />
          )}
          {hasDiscount && discountPercent > 0 && !isSoldOut && (
            <span className="px-1.5 py-0.5 rounded-md border-2 border-brand-border-strong bg-brand-terracotta-surface text-brand-terracotta-surface-fg text-[10.5px] font-mono font-extrabold tabular-nums">
              -{discountPercent}%
            </span>
          )}
        </div>

        {/* Photo count badge */}
        {photoCount > 1 && (
          <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-brand-border-strong bg-brand-inverse/85 text-brand-inverse-fg text-[10px] font-mono tabular-nums">
            <Camera className="w-2.5 h-2.5" aria-hidden="true" />
            {photoCount}
          </span>
        )}

        {/* Top-right circular Save Heart (44×44 hit area) */}
        <button
          type="button"
          onClick={handleWishlistClick}
          aria-pressed={saved}
          aria-label={
            saved ? `Remove ${product.title} from saved items` : `Save ${product.title} to saved items`
          }
          className="absolute top-1 right-1 w-11 h-11 flex items-center justify-center cursor-pointer active:scale-95 transition-transform duration-150"
        >
          <span className="w-9 h-9 rounded-full border-2 border-brand-border-strong bg-brand-surface flex items-center justify-center text-brand-ink transition-colors duration-150 hover:bg-brand-mustard">
            <Heart
              className={`w-[17px] h-[17px] ${saved ? 'fill-brand-terracotta text-brand-terracotta' : ''}`}
              strokeWidth={2.25}
              aria-hidden="true"
            />
          </span>
        </button>
      </div>

      {/* Editorial Metadata Directly on Warm Paper Canvas */}
      <div className="flex flex-1 flex-col pt-2.5">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.09em] text-brand-muted truncate">
          {product.brand || 'THRIFTED'} · {shortCategory}
        </p>

        <h3 className="mt-0.5 font-display text-[15.5px] sm:text-[17px] font-bold leading-snug tracking-[-0.01em] text-brand-ink">
          <Link
            to={`/product/${product.id}`}
            className="text-left line-clamp-2 break-anywhere decoration-brand-mustard decoration-[3px] underline-offset-[3px] hover:underline"
          >
            {product.title}
          </Link>
        </h3>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <p
              className={`font-display text-[17px] sm:text-xl font-extrabold tracking-[-0.02em] tabular-nums whitespace-nowrap shrink-0 ${
                hasDiscount ? 'text-brand-terracotta' : 'text-brand-ink'
              }`}
            >
              {formatCedi(product.price)}
            </p>
            {hasDiscount && (
              <span className="hidden sm:inline text-[11px] text-brand-muted line-through tabular-nums whitespace-nowrap">
                {formatCedi(product.previousPrice!)}
              </span>
            )}
          </div>
          {product.size && (
            <span className="inline-flex shrink-0 items-center rounded-md border-2 border-brand-border px-1.5 py-0.5 text-[10.5px] sm:text-[11px] font-bold text-brand-ink whitespace-nowrap">
              {product.size}
            </span>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1 text-xs font-semibold text-brand-muted min-w-0">
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {product.location} · {availabilityLabel}
            </span>
          </p>
        </div>

        {offerControl && (
          <div className="mt-2 hidden sm:flex items-center justify-end">
            {offerControl}
          </div>
        )}
      </div>
    </article>
  );
}

export const ProductCard = React.memo(ProductCardImpl);
