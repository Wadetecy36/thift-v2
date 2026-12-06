import React, { useEffect, useState } from 'react';
import { Heart, MessageSquare, Moon, Plus, Search, ShoppingBag, Sun, User } from 'lucide-react';
import { useMarketplace } from '../context/MarketplaceContext';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useTheme } from '../context/ThemeContext';
import { Link, useRouter } from '../lib/router';
import { BrandLogo } from './BrandLogo';

export function Header() {
  const { user: firebaseUser } = useFirebaseAuth();
  const { isDark, toggleTheme } = useTheme();
  const {
    cartCount,
    wishlist,
    orders,
    actionableBuyerOffersCount,
    pendingSellerOffersCount,
    unreadMessagesCount,
  } = useMarketplace();
  const { pathname, query, navigate } = useRouter();
  const [headerQuery, setHeaderQuery] = useState(() => query.get('q') || '');

  useEffect(() => {
    setHeaderQuery(query.get('q') || '');
  }, [query]);

  const totalOfferAlerts = actionableBuyerOffersCount + pendingSellerOffersCount;

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = headerQuery.trim();
    if (!trimmed) {
      navigate(pathname === '/shop' ? '/shop' : '/');
      return;
    }
    navigate(`/?q=${encodeURIComponent(trimmed)}`);
    window.setTimeout(() => {
      document.getElementById('marketplace-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
    <header className="md:sticky md:top-0 z-40 bg-brand-surface text-brand-ink border-b border-brand-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-6">
        {/* Brand Wordmark */}
        <Link
          to="/"
          ariaLabel="THRIFTED Home"
          ariaCurrent={pathname === '/' ? 'page' : undefined}
          className="min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 transition-opacity hover:opacity-85"
        >
          <BrandLogo size="md" tone={isDark ? 'light' : 'dark'} />
        </Link>

        {/* Inline Search (Desktop) + Clean Typographic Navigation */}
        <div className="hidden md:flex items-center gap-6 flex-1 min-w-0 max-w-2xl">
          <form onSubmit={handleHeaderSearch} className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-brand-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={headerQuery}
              onChange={(e) => setHeaderQuery(e.target.value)}
              placeholder="Search denim, jackets, leather bags, sneakers…"
              aria-label="Search THRIFTED listings"
              className="w-full h-10 pl-10 pr-4 rounded-lg bg-brand-cream text-brand-ink placeholder:text-brand-muted border border-brand-border focus:border-brand-green focus:bg-brand-surface text-sm transition-colors focus:outline-none"
            />
          </form>

          <nav aria-label="Primary navigation" className="hidden xl:flex items-center gap-5 shrink-0">
            <Link
              to="/shop"
              ariaCurrent={pathname === '/shop' ? 'page' : undefined}
              className={`text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-ink hover:underline ${
                pathname === '/shop' ? 'text-brand-green font-semibold' : 'text-brand-muted font-medium'
              }`}
            >
              Browse
            </Link>
            <Link
              to="/offers"
              ariaLabel={`Offers (${totalOfferAlerts} updates)`}
              ariaCurrent={pathname === '/offers' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-ink hover:underline ${
                pathname === '/offers' ? 'text-brand-green font-semibold' : 'text-brand-muted font-medium'
              }`}
            >
              <span>Offers</span>
              {totalOfferAlerts > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded bg-brand-green-soft text-brand-green text-[11px] font-mono font-semibold inline-flex items-center justify-center tabular-nums">
                  {totalOfferAlerts}
                </span>
              )}
            </Link>
            <Link
              to="/orders"
              ariaLabel={`My Orders (${orders.length})`}
              ariaCurrent={pathname === '/orders' ? 'page' : undefined}
              className={`text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-ink hover:underline ${
                pathname === '/orders' ? 'text-brand-green font-semibold' : 'text-brand-muted font-medium'
              }`}
            >
              Orders
            </Link>
          </nav>
        </div>

        {/* User Actions + Single Primary CTA */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg inline-flex items-center justify-center text-brand-muted hover:text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          <Link
            to="/messages"
            ariaLabel={`Messages (${unreadMessagesCount} unread)`}
            ariaCurrent={pathname === '/messages' ? 'page' : undefined}
            className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-lg inline-flex items-center justify-center transition-colors hover:bg-brand-cream ${
              pathname === '/messages' ? 'text-brand-green bg-brand-green-soft' : 'text-brand-muted hover:text-brand-ink'
            }`}
          >
            <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
            {unreadMessagesCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-orange text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                {unreadMessagesCount}
              </span>
            )}
          </Link>

          <Link
            to="/wishlist"
            ariaLabel={`Wishlist (${wishlist.length})`}
            ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
            className={`hidden sm:inline-flex relative w-10 h-10 rounded-lg items-center justify-center transition-colors hover:bg-brand-cream ${
              pathname === '/wishlist' ? 'text-brand-green bg-brand-green-soft' : 'text-brand-muted hover:text-brand-ink'
            }`}
          >
            <Heart className="w-[18px] h-[18px]" aria-hidden="true" />
            {wishlist.length > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-green text-white dark:text-[#0F1A14] text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                {wishlist.length}
              </span>
            )}
          </Link>

          <Link
            to="/cart"
            ariaLabel={`Cart (${cartCount})`}
            ariaCurrent={pathname === '/cart' ? 'page' : undefined}
            className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-lg inline-flex items-center justify-center transition-colors hover:bg-brand-cream ${
              pathname === '/cart' ? 'text-brand-green bg-brand-green-soft' : 'text-brand-muted hover:text-brand-ink'
            }`}
          >
            <ShoppingBag className="w-[18px] h-[18px]" aria-hidden="true" />
            {cartCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-orange text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            )}
          </Link>

          <div className="hidden md:flex items-center pl-1 pr-1.5 shrink-0">
            {firebaseUser ? (
              <Link
                to="/profile"
                ariaCurrent={pathname === '/profile' ? 'page' : undefined}
                className={`h-10 px-2.5 rounded-lg inline-flex items-center gap-2 text-sm font-medium transition-colors hover:bg-brand-cream whitespace-nowrap shrink-0 ${
                  pathname === '/profile' ? 'text-brand-green bg-brand-green-soft' : 'text-brand-ink'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-brand-stone text-brand-ink inline-flex items-center justify-center shrink-0">
                  <User className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span className="max-w-[92px] truncate">
                  {firebaseUser.displayName?.split(' ')[0] || firebaseUser.email?.split('@')[0] || 'Account'}
                </span>
              </Link>
            ) : (
              <Link
                to="/login"
                ariaCurrent={pathname === '/login' ? 'page' : undefined}
                className="h-10 px-3 rounded-lg inline-flex items-center text-sm font-medium text-brand-ink hover:bg-brand-cream transition-colors whitespace-nowrap shrink-0"
              >
                Sign in
              </Link>
            )}
          </div>

          <Link
            to="/seller/add"
            ariaCurrent={pathname === '/seller/add' ? 'page' : undefined}
            className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-lg bg-brand-green hover:bg-brand-green-dark text-white dark:text-[#0F1A14] font-semibold text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.25]" aria-hidden="true" />
            <span>Sell</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
