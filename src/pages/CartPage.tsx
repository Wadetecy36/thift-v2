import { useMemo } from 'react';
import { ArrowRight, Handshake, MapPin, Trash2 } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { resolveProductConditionGrade } from '../lib/conditionSystem';
import { formatCedi } from '../lib/format';
import { getRecommendationsForSeeds } from '../lib/recommendations';
import { Link } from '../lib/router';
import { Product } from '../types/marketplace';
import { ConditionBadge } from '../components/ConditionBadge';
import { ProductCard } from '../components/ProductCard';
import { ProductMedia } from '../components/ProductMedia';
import { RecentlyViewedShelf } from '../components/RecentlyViewedShelf';
import { EmptyCartIllustration } from '../components/ThriftedIllustrations';
import { PageHeader } from '../components/ui/Primitives';

export function CartPage() {
  const {
    cart,
    products,
    recentlyViewed,
    clearRecentlyViewed,
    getProductById,
    updateCartQty,
    removeFromCart,
    cartSubtotal,
    illustrativeDeliveryFee,
  } = useMarketplace();

  const detailedItems = useMemo(
    () =>
      cart
        .map((entry) => {
          const product = getProductById(entry.productId);
          if (!product) return null;
          return { ...entry, product };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [cart, getProductById]
  );

  const cartIds = useMemo(() => new Set(detailedItems.map((d) => d.product.id)), [detailedItems]);

  const cartRecommendations = useMemo(
    () =>
      getRecommendationsForSeeds(
        detailedItems.map((d) => d.product),
        products,
        cartIds,
        4
      ),
    [detailedItems, products, cartIds]
  );

  const recentProducts = useMemo(
    () =>
      recentlyViewed
        .map((id) => getProductById(id))
        .filter((p): p is Product => Boolean(p && p.active !== false && !cartIds.has(p.id)))
        .slice(0, 6),
    [recentlyViewed, getProductById, cartIds]
  );

  if (detailedItems.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <div className="ui-card max-w-xl mx-auto px-6 py-10 sm:p-12 text-center space-y-4 shadow-[var(--th-shadow-sm)]">
          <EmptyCartIllustration className="w-32 h-26 mx-auto" />
          <h1 className="font-display font-extrabold text-2xl text-brand-ink">Your cart is empty</h1>
          <p className="text-sm text-brand-muted max-w-md mx-auto">
            Browse curated clothing, shoes, bags, and vintage pieces from THRIFTED across Ghana.
          </p>
          <Link to="/" className="ui-btn-primary">
            Browse listings
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <RecentlyViewedShelf
          items={recentProducts}
          onClear={clearRecentlyViewed}
          title="Pick up where you left off"
          className="pt-8 border-t border-brand-border"
        />
      </div>
    );
  }

  const total = cartSubtotal + illustrativeDeliveryFee;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      <div className="space-y-6">
        <PageHeader
          title="Shopping Cart"
          subtitle={`${detailedItems.length} ${detailedItems.length === 1 ? 'item' : 'items'} ready for checkout`}
          actions={
            <Link to="/shop" className="ui-btn-secondary">
              Continue shopping
            </Link>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-8 ui-card divide-y divide-brand-border px-4 sm:px-6">
            {detailedItems.map(({ product, quantity, agreedPrice, offerId }) => {
              const unitPrice = agreedPrice ?? product.price;
              return (
                <div
                  key={product.id}
                  className="py-5 flex gap-4 sm:gap-5 items-start"
                >
                  <Link
                    to={`/product/${product.id}`}
                    className="w-24 sm:w-28 aspect-[4/5] rounded-lg overflow-hidden bg-brand-stone border border-brand-border/60 shrink-0"
                  >
                    <ProductMedia
                      imageUrl={product.images?.[0] || product.imageUrl}
                      garmentArt={product.garmentArt}
                      title={product.title}
                    />
                  </Link>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        to={`/product/${product.id}`}
                        className="font-display font-semibold text-base text-brand-ink hover:text-brand-green transition-colors line-clamp-2 break-anywhere"
                      >
                        {product.title}
                      </Link>
                      <div className="text-right shrink-0">
                        <span className="font-display font-bold text-base text-brand-ink tabular-nums block">
                          {formatCedi(unitPrice * quantity)}
                        </span>
                        {agreedPrice !== undefined && (
                          <span className="text-[11px] text-brand-muted line-through tabular-nums">
                            {formatCedi(product.price * quantity)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-brand-muted flex items-center gap-1.5 flex-wrap">
                      <ConditionBadge grade={resolveProductConditionGrade(product)} size="xs" />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">Size {product.size}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="w-3 h-3 text-brand-green" />
                        {product.location}
                      </span>
                    </div>

                    {agreedPrice !== undefined && (
                      <p className="inline-flex items-center gap-1 text-xs font-semibold text-brand-green">
                        <Handshake className="w-3.5 h-3.5" />
                        Agreed offer price locked in
                      </p>
                    )}

                    <div className="pt-2 flex items-center justify-between gap-4 flex-wrap">
                      <div className="flex items-center gap-3">
                        <div className="inline-flex items-center border-[1.5px] border-brand-border rounded-lg bg-brand-cream overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, quantity - 1)}
                            aria-label={`Decrease quantity for ${product.title}`}
                            className="w-11 h-11 sm:w-9 sm:h-9 text-sm font-semibold text-brand-ink hover:bg-brand-surface-alt cursor-pointer transition-colors"
                          >
                            −
                          </button>
                          <span className="w-9 text-center text-xs font-semibold tabular-nums">{quantity}</span>
                          <button
                            type="button"
                            disabled={quantity >= product.stock || Boolean(offerId)}
                            onClick={() => updateCartQty(product.id, quantity + 1)}
                            aria-label={`Increase quantity for ${product.title}`}
                            className="w-11 h-11 sm:w-9 sm:h-9 text-sm font-semibold text-brand-ink hover:bg-brand-surface-alt disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
                          >
                            +
                          </button>
                        </div>
                        <span className="text-xs text-brand-muted tabular-nums">
                          {offerId
                            ? 'Agreed price (1 unit)'
                            : product.stock === 1
                              ? 'Single piece'
                              : `${product.stock} available`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(product.id)}
                        className="min-h-[44px] sm:min-h-[36px] px-2.5 -mr-2 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold text-brand-muted hover:text-brand-terracotta hover:bg-[var(--th-accent-terracotta-soft)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <aside className="lg:col-span-4 ui-card p-5 sm:p-6 space-y-4 lg:sticky lg:top-24">
            <h2 className="font-display font-bold text-lg text-brand-ink">Order summary</h2>

            <div className="space-y-2.5 text-sm border-b border-brand-border pb-4">
              <div className="flex items-center justify-between">
                <span className="text-brand-muted">Subtotal</span>
                <span className="font-semibold text-brand-ink tabular-nums">{formatCedi(cartSubtotal)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-brand-muted">Rider delivery</span>
                <span className="font-semibold text-brand-ink tabular-nums">
                  {illustrativeDeliveryFee === 0 ? 'Free' : formatCedi(illustrativeDeliveryFee)}
                </span>
              </div>
              {illustrativeDeliveryFee > 0 && (
                <p className="text-xs text-brand-muted">
                  Free rider delivery on orders over GH₵ 350, or choose local pickup at checkout.
                </p>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-base text-brand-ink">Total</span>
              <span className="font-display font-extrabold text-xl text-brand-ink tabular-nums">
                {formatCedi(total)}
              </span>
            </div>

            <Link to="/checkout" className="ui-btn-primary w-full min-h-[48px]">
              Proceed to checkout
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>

            <Link
              to="/"
              className="block text-center text-xs font-semibold text-brand-green hover:underline"
            >
              Continue shopping
            </Link>
          </aside>
        </div>
      </div>

      {cartRecommendations.length > 0 && (
        <section className="pt-8 border-t border-brand-border space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-xl text-brand-ink">
              Similar to items in your cart
            </h2>
            <Link to="/shop" className="text-xs font-semibold text-brand-green hover:underline">
              Explore all
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {cartRecommendations.map(({ product: item, reason }) => (
              <div key={`cart-sim-${item.id}`} className="space-y-1.5">
                <ProductCard product={item} />
                <p className="text-[11px] text-brand-muted px-1 truncate">{reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

