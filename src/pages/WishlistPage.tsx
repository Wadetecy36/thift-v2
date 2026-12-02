import { useMemo } from 'react';
import { ArrowRight, Heart } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { getRecommendationsForSeeds } from '../lib/recommendations';
import { Link } from '../lib/router';
import { Product } from '../types/marketplace';
import { ProductCard } from '../components/ProductCard';
import { RecentlyViewedShelf } from '../components/RecentlyViewedShelf';

export function WishlistPage() {
  const { wishlist, products, recentlyViewed, clearRecentlyViewed, getProductById } = useMarketplace();

  const savedProducts = useMemo(
    () =>
      wishlist
        .map((id) => getProductById(id))
        .filter((p): p is Product => Boolean(p && p.active !== false)),
    [wishlist, getProductById]
  );

  const savedIds = useMemo(() => new Set(wishlist), [wishlist]);

  const similarRecommendations = useMemo(
    () => getRecommendationsForSeeds(savedProducts, products, savedIds, 4),
    [savedProducts, products, savedIds]
  );

  const recentOtherProducts = useMemo(
    () =>
      recentlyViewed
        .map((id) => getProductById(id))
        .filter((p): p is Product => Boolean(p && p.active !== false && !savedIds.has(p.id)))
        .slice(0, 6),
    [recentlyViewed, getProductById, savedIds]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      <div>
        <div className="flex items-end justify-between gap-4 pb-6 border-b border-brand-border mb-6">
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-brand-ink">Saved Wishlist</h1>
            <p className="text-sm text-brand-muted mt-1 tabular-nums">
              {savedProducts.length} saved {savedProducts.length === 1 ? 'item' : 'items'}
            </p>
          </div>
          <Link to="/shop" className="text-sm font-semibold text-brand-green hover:underline">
            Browse more finds
          </Link>
        </div>

        {savedProducts.length === 0 ? (
          <div className="bg-brand-surface border border-brand-border rounded-xl p-12 text-center space-y-4 max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-xl bg-brand-stone text-brand-orange flex items-center justify-center mx-auto">
              <Heart className="w-6 h-6" />
            </div>
            <h2 className="font-display font-bold text-xl text-brand-ink">Your wishlist is empty</h2>
            <p className="text-sm text-brand-muted">
              Tap the heart icon on any clothing item, shoe, or bag to save it for later.
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-green text-white text-sm font-semibold"
            >
              Explore THRIFTED
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {savedProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>

      {similarRecommendations.length > 0 && (
        <section className="pt-8 border-t border-brand-border space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-xl text-brand-ink">
              Similar to your saved finds
            </h2>
            <Link to="/shop" className="text-xs font-semibold text-brand-green hover:underline">
              Explore all
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
            {similarRecommendations.map(({ product: item, reason }) => (
              <div key={`wish-sim-${item.id}`} className="space-y-1.5">
                <ProductCard product={item} />
                <p className="text-[11px] text-brand-muted px-1 truncate">{reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <RecentlyViewedShelf
        items={recentOtherProducts}
        onClear={clearRecentlyViewed}
        className="pt-8 border-t border-brand-border"
      />
    </div>
  );
}

