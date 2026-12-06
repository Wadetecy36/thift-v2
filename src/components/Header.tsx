import React, { useEffect, useState } from 'react';
import { Heart, MessageSquare, Moon, Search, ShoppingBag, Sun, User } from 'lucide-react';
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
    <header className="md:sticky md:top-0 z-40 bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#6D28D9] dark:from-[#160B2E] dark:via-[#221142] dark:to-[#2E1659] text-white border-b border-white/10 shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2.5 sm:gap-5">
        {/* Zone 1: Brand Wordmark */}
        <Link
          to="/"
          ariaLabel="THRIFTED Home"
          ariaCurrent={pathname === '/' ? 'page' : undefined}
          className="min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
        >
          <BrandLogo size="md" tone="light" />
        </Link>

        {/* Zone 2: Inline Search (Desktop) + Concise Navigation */}
        <div className="hidden md:flex items-center gap-5 flex-1 min-w-0 max-w-2xl">
          <form onSubmit={handleHeaderSearch} className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-[#6B6480] dark:text-[#A9A0C2] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={headerQuery}
              onChange={(e) => setHeaderQuery(e.target.value)}
              placeholder="Search jackets, sneakers, vintage, bags…"
              aria-label="Search THRIFTED listings"
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-white/95 dark:bg-[#1A1529] text-[#181424] dark:text-[#F4F1FA] placeholder:text-[#6B6480] dark:placeholder:text-[#A9A0C2] border border-white/20 dark:border-white/15 focus:bg-white dark:focus:bg-[#221B36] focus:ring-2 focus:ring-brand-yellow text-sm transition-colors focus:outline-none shadow-xs"
            />
          </form>

          <nav aria-label="Primary navigation" className="hidden xl:flex items-center gap-4 shrink-0">
            <Link
              to="/shop"
              ariaCurrent={pathname === '/shop' ? 'page' : undefined}
              className={`text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-yellow ${
                pathname === '/shop' ? 'text-brand-yellow font-semibold' : 'text-white/90 font-medium'
              }`}
            >
              Browse
            </Link>
            <Link
              to="/offers"
              ariaLabel={`Offers (${totalOfferAlerts} updates)`}
              ariaCurrent={pathname === '/offers' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-yellow ${
                pathname === '/offers' ? 'text-brand-yellow font-semibold' : 'text-white/90 font-medium'
              }`}
            >
              <span>Offers</span>
              {totalOfferAlerts > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-brand-yellow text-[#181424] text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                  {totalOfferAlerts}
                </span>
              )}
            </Link>
            <Link
              to="/orders"
              ariaLabel={`My Orders (${orders.length})`}
              ariaCurrent={pathname === '/orders' ? 'page' : undefined}
              className={`text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-yellow ${
                pathname === '/orders' ? 'text-brand-yellow font-semibold' : 'text-white/90 font-medium'
              }`}
            >
              Orders
            </Link>
          </nav>
        </div>

        {/* Zone 3: Theme Toggle + User Actions + Primary Yellow SELL CTA */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center text-white/90 hover:text-brand-yellow hover:bg-white/10 transition-colors cursor-pointer"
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
            className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center transition-colors hover:bg-white/10 ${
              pathname === '/messages' ? 'text-brand-yellow bg-white/15' : 'text-white/90 hover:text-white'
            }`}
          >
            <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
            {unreadMessagesCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-orange text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums ring-2 ring-[#4C1D95] dark:ring-[#221142]">
                {unreadMessagesCount}
              </span>
            )}
          </Link>

          <Link
            to="/wishlist"
            ariaLabel={`Wishlist (${wishlist.length})`}
            ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
            className={`hidden sm:inline-flex relative w-10 h-10 rounded-xl items-center justify-center transition-colors hover:bg-white/10 ${
              pathname === '/wishlist' ? 'text-brand-yellow bg-white/15' : 'text-white/90 hover:text-white'
            }`}
          >
            <Heart className="w-[18px] h-[18px]" aria-hidden="true" />
            {wishlist.length > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-yellow text-[#181424] text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                {wishlist.length}
              </span>
            )}
          </Link>

          <Link
            to="/cart"
            ariaLabel={`Cart (${cartCount})`}
            ariaCurrent={pathname === '/cart' ? 'page' : undefined}
            className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl inline-flex items-center justify-center transition-colors hover:bg-white/10 ${
              pathname === '/cart' ? 'text-brand-yellow bg-white/15' : 'text-white/90 hover:text-white'
            }`}
          >
            <ShoppingBag className="w-[18px] h-[18px]" aria-hidden="true" />
            {cartCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-orange text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums ring-2 ring-[#4C1D95] dark:ring-[#221142]">
                {cartCount}
              </span>
            )}
          </Link>

          <div className="hidden md:flex items-center pl-0.5 pr-1 shrink-0">
            {firebaseUser ? (
              <Link
                to="/profile"
                ariaCurrent={pathname === '/profile' ? 'page' : undefined}
                className={`h-10 px-2.5 rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold transition-colors hover:bg-white/10 whitespace-nowrap shrink-0 ${
                  pathname === '/profile' ? 'text-brand-yellow bg-white/15' : 'text-white/95'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-white/20 inline-flex items-center justify-center shrink-0">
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
                className="h-10 px-3 rounded-xl inline-flex items-center text-sm font-semibold text-white/95 hover:text-brand-yellow hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                Sign in
              </Link>
            )}
          </div>

          <Link
            to="/seller/add"
            ariaCurrent={pathname === '/seller/add' ? 'page' : undefined}
            className="min-h-[38px] sm:min-h-[40px] px-3.5 sm:px-5 py-1.5 rounded-xl bg-brand-yellow hover:bg-yellow-300 active:scale-[0.98] text-[#181424] font-display font-extrabold text-sm tracking-wide inline-flex items-center justify-center transition-all whitespace-nowrap shrink-0 shadow-xs"
          >
            SELL
          </Link>
        </div>
      </div>
    </header>
  );
}
