import { useMemo } from 'react';
import { Heart } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { getRecommendationsForSeeds } from '../lib/recommendations';
import { Link } from '../lib/router';
import { Product } from '../types/marketplace';
import { ProductCard } from '../components/ProductCard';
import { RecentlyViewedShelf } from '../components/RecentlyViewedShelf';
import { EmptyStateCard, PageHeader } from '../components/ui/Primitives';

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
      <div className="space-y-6">
        <PageHeader
          title="Saved Wishlist"
          subtitle={`${savedProducts.length} saved ${savedProducts.length === 1 ? 'item' : 'items'}`}
          actions={
            <Link to="/shop" className="ui-btn-secondary">
              Browse more finds
            </Link>
          }
        />

        {savedProducts.length === 0 ? (
          <EmptyStateCard
            icon={Heart}
            title="Your wishlist is empty"
            description="Tap the heart icon on any clothing item, shoe, or bag to save it for later."
            primaryAction={{ label: 'Explore THRIFTED', to: '/shop' }}
          />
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

