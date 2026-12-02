import React, { useMemo, useState } from 'react';
import { ArrowLeft, Compass, Search, ShoppingBag, Store } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { useMarketplace } from '../context/MarketplaceContext';
import { Link, useRouter } from '../lib/router';

export function NotFoundPage() {
  const { products } = useMarketplace();
  const { pathname, navigate } = useRouter();
  const [searchQuery, setSearchQuery] = useState('');

  const featuredItems = useMemo(
    () =>
      products
        .filter((p) => p.active !== false && p.stock > 0)
        .sort((a, b) => b.popularity - a.popularity)
        .slice(0, 4),
    [products]
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/?q=${encodeURIComponent(q)}` : '/');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
      <section className="max-w-2xl mx-auto bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-10 text-center space-y-5">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-green-soft text-brand-green mx-auto">
          <Compass className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-orange tabular-nums">
            Error 404
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-4xl text-brand-ink text-balance">
            We couldn’t find that rack
          </h1>
          <p className="text-sm text-brand-muted max-w-md mx-auto leading-relaxed">
            The link{' '}
            <span className="font-mono text-xs text-brand-ink break-all">{pathname || '/'}</span>{' '}
            doesn’t match any page on THRIFTED. The piece may have sold or the URL was mistyped.
          </p>
        </div>

        <form onSubmit={handleSearch} className="max-w-md mx-auto flex items-center gap-2 pt-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-brand-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dresses, sneakers, Levi’s..."
              aria-label="Search marketplace"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-brand-border bg-brand-cream text-sm text-brand-ink placeholder:text-brand-muted focus:outline-none focus:border-brand-green"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to marketplace
          </Link>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green text-sm font-semibold text-brand-ink transition-colors"
          >
            <ShoppingBag className="w-4 h-4 text-brand-green" />
            My Orders
          </Link>
          <Link
            to="/seller/dashboard"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-brand-border bg-brand-cream hover:border-brand-green text-sm font-semibold text-brand-ink transition-colors"
          >
            <Store className="w-4 h-4 text-brand-green" />
            Seller Hub
          </Link>
        </div>
      </section>

      {featuredItems.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-xl text-brand-ink">
              Fresh finds currently available
            </h2>
            <Link to="/shop" className="text-xs font-semibold text-brand-green hover:underline">
              Browse all listings →
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {featuredItems.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
