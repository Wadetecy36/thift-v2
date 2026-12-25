import React, { useEffect, useState } from 'react';
import {
  Heart,
  MessageSquare,
  Moon,
  Plus,
  Search,
  ShoppingBag,
  Sun,
  User,
} from 'lucide-react';
import { useFirebaseAuth } from '../context/FirebaseAuthContext';
import { useMarketplace } from '../context/MarketplaceContext';
import { useMessaging } from '../context/MessagingContext';
import { useTheme } from '../context/ThemeContext';
import { Link, useRouter } from '../lib/router';
import { BrandLogo } from './BrandLogo';
import { NotificationBellDropdown } from './NotificationBellDropdown';

export function Header() {
  const { user: firebaseUser, profile } = useFirebaseAuth();
  const { isDark, toggleTheme } = useTheme();
  const {
    cartCount,
    wishlist,
    orders,
    actionableBuyerOffersCount,
    pendingSellerOffersCount,
  } = useMarketplace();
  const { unreadMessagesCount } = useMessaging();
  const { pathname, query, navigate } = useRouter();
  const [headerQuery, setHeaderQuery] = useState(() => query.get('q') || '');
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatar_url]);

  useEffect(() => {
    setHeaderQuery(query.get('q') || '');
  }, [query]);

  const totalOfferAlerts = actionableBuyerOffersCount + pendingSellerOffersCount;

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = headerQuery.trim();
    if (!trimmed) {
      navigate('/shop');
      return;
    }
    navigate(`/shop?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-brand-surface/96 backdrop-blur-md text-brand-ink border-b border-brand-border overflow-x-clip">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3 sm:gap-5">
        {/* Zone 1: Brand Wordmark + Core Navigation */}
        <div className="flex items-center gap-5 lg:gap-7 min-w-0 shrink-0">
          <Link
            to="/"
            ariaLabel="THRIFTED Home"
            ariaCurrent={pathname === '/' ? 'page' : undefined}
            className="min-h-[40px] inline-flex items-center whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
          >
            <span className="sm:hidden inline-flex items-center">
              <BrandLogo size="sm" tone={isDark ? 'light' : 'dark'} />
            </span>
            <span className="hidden sm:inline-flex items-center">
              <BrandLogo size="md" tone={isDark ? 'light' : 'dark'} />
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-5 shrink-0">
            <Link
              to="/shop"
              ariaCurrent={pathname === '/shop' ? 'page' : undefined}
              className={`text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-ink ${
                pathname === '/shop'
                  ? 'text-brand-green font-semibold'
                  : 'text-brand-muted font-medium'
              }`}
            >
              Browse
            </Link>
            <Link
              to="/offers"
              ariaLabel={`Offers (${totalOfferAlerts} updates)`}
              ariaCurrent={pathname === '/offers' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-ink ${
                pathname === '/offers'
                  ? 'text-brand-green font-semibold'
                  : 'text-brand-muted font-medium'
              }`}
            >
              <span>Offers</span>
              {totalOfferAlerts > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded bg-brand-yellow text-[#16151C] text-[11px] font-mono font-bold inline-flex items-center justify-center tabular-nums">
                  {totalOfferAlerts}
                </span>
              )}
            </Link>
            <Link
              to="/orders"
              ariaLabel={`My Orders (${orders.length})`}
              ariaCurrent={pathname === '/orders' ? 'page' : undefined}
              className={`text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-ink ${
                pathname === '/orders'
                  ? 'text-brand-green font-semibold'
                  : 'text-brand-muted font-medium'
              }`}
            >
              Orders
            </Link>
            <Link
              to="/seller/dashboard"
              ariaCurrent={pathname.startsWith('/seller') ? 'page' : undefined}
              className={`text-sm whitespace-nowrap shrink-0 transition-colors hover:text-brand-ink ${
                pathname.startsWith('/seller')
                  ? 'text-brand-green font-semibold'
                  : 'text-brand-muted font-medium'
              }`}
            >
              Seller Hub
            </Link>
          </nav>
        </div>

        {/* Zone 2: Clean Desktop Search Bar (when not on Home hero search) */}
        {pathname !== '/' ? (
          <form onSubmit={handleHeaderSearch} className="hidden md:flex flex-1 min-w-0 max-w-md">
            <div className="relative w-full">
              <Search
                className="w-4 h-4 text-brand-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={headerQuery}
                onChange={(e) => setHeaderQuery(e.target.value)}
                placeholder="Search denim, sneakers, jackets..."
                aria-label="Search THRIFTED listings"
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-brand-cream text-brand-ink placeholder:text-brand-muted border border-brand-border focus:border-brand-green focus:bg-brand-surface text-sm transition-colors focus:outline-none"
              />
            </div>
          </form>
        ) : (
          <div className="hidden md:block flex-1" />
        )}

        {/* Zone 3: Account Utilities & Primary Sell Action */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Mobile quick search trigger */}
          <button
            type="button"
            onClick={() => {
              if (pathname === '/' || pathname === '/shop') {
                const input = document.getElementById('hero-search-input');
                if (input) {
                  input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  window.setTimeout(() => input.focus(), 140);
                  return;
                }
              }
              navigate('/shop');
            }}
            aria-label="Search listings"
            title="Search listings"
            className="md:hidden w-10 h-10 rounded-xl inline-flex items-center justify-center text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer"
          >
            <Search className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="hidden sm:inline-flex w-10 h-10 rounded-xl items-center justify-center text-brand-muted hover:text-brand-ink hover:bg-brand-cream transition-colors cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          <NotificationBellDropdown />

          <Link
            to="/messages"
            ariaLabel={`Messages (${unreadMessagesCount} unread)`}
            ariaCurrent={pathname === '/messages' ? 'page' : undefined}
            className={`hidden md:inline-flex relative w-10 h-10 rounded-xl items-center justify-center transition-colors ${
              pathname === '/messages'
                ? 'text-brand-green bg-brand-green-soft'
                : 'text-brand-muted hover:text-brand-ink hover:bg-brand-cream'
            }`}
          >
            <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
            {unreadMessagesCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-green text-white dark:text-[#071D15] text-[10px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
                {unreadMessagesCount}
              </span>
            )}
          </Link>

          <Link
            to="/wishlist"
            ariaLabel={`Wishlist (${wishlist.length})`}
            ariaCurrent={pathname === '/wishlist' ? 'page' : undefined}
            className={`hidden md:inline-flex relative w-10 h-10 rounded-xl items-center justify-center transition-colors ${
              pathname === '/wishlist'
                ? 'text-brand-danger bg-brand-danger/10'
                : 'text-brand-muted hover:text-brand-ink hover:bg-brand-cream'
            }`}
          >
            <Heart className="w-[18px] h-[18px]" aria-hidden="true" />
            {wishlist.length > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-danger text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
                {wishlist.length}
              </span>
            )}
          </Link>

          <Link
            to="/cart"
            ariaLabel={`Cart (${cartCount})`}
            ariaCurrent={pathname === '/cart' ? 'page' : undefined}
            className={`relative w-10 h-10 rounded-xl inline-flex items-center justify-center transition-colors ${
              pathname === '/cart'
                ? 'text-brand-green bg-brand-green-soft'
                : 'text-brand-ink md:text-brand-muted hover:text-brand-ink hover:bg-brand-cream'
            }`}
          >
            <ShoppingBag className="w-[18px] h-[18px]" aria-hidden="true" />
            {cartCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-green text-white dark:text-[#071D15] text-[10px] font-mono font-bold flex items-center justify-center tabular-nums leading-none">
                {cartCount}
              </span>
            )}
          </Link>

          {/* Account Link (Mobile + Desktop) */}
          <Link
            to={firebaseUser ? '/profile' : '/login'}
            ariaLabel={firebaseUser ? 'Account profile' : 'Sign in'}
            ariaCurrent={pathname === '/profile' || pathname === '/login' ? 'page' : undefined}
            className="md:hidden w-10 h-10 rounded-xl inline-flex items-center justify-center transition-colors hover:bg-brand-cream"
          >
            {firebaseUser && profile?.avatar_url && !avatarFailed ? (
              <img
                src={profile.avatar_url}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-7 h-7 rounded-full object-cover border border-brand-border"
              />
            ) : (
              <span
                className={`w-7 h-7 rounded-full inline-flex items-center justify-center ${
                  firebaseUser
                    ? 'bg-brand-green-soft text-brand-green'
                    : 'bg-brand-cream border border-brand-border text-brand-ink'
                }`}
              >
                <User className="w-4 h-4" aria-hidden="true" />
              </span>
            )}
          </Link>

          <div className="hidden md:flex items-center pl-1 shrink-0">
            {firebaseUser ? (
              <Link
                to="/profile"
                ariaCurrent={pathname === '/profile' ? 'page' : undefined}
                className={`h-10 px-2.5 rounded-xl inline-flex items-center gap-2 text-sm font-medium transition-colors hover:bg-brand-cream whitespace-nowrap shrink-0 ${
                  pathname === '/profile' ? 'text-brand-green bg-brand-green-soft' : 'text-brand-ink'
                }`}
              >
                {profile?.avatar_url && !avatarFailed ? (
                  <img
                    src={profile.avatar_url}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-6 h-6 rounded-full object-cover border border-brand-border shrink-0"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-brand-green-soft text-brand-green inline-flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                )}
                <span className="max-w-[96px] truncate">
                  {firebaseUser.displayName?.split(' ')[0] ||
                    firebaseUser.email?.split('@')[0] ||
                    'Account'}
                </span>
              </Link>
            ) : (
              <Link
                to="/login"
                ariaCurrent={pathname === '/login' ? 'page' : undefined}
                className="h-10 px-3 rounded-xl inline-flex items-center text-sm font-semibold text-brand-ink hover:bg-brand-cream transition-colors whitespace-nowrap shrink-0"
              >
                Sign in
              </Link>
            )}
          </div>

          <Link
            to="/seller/add"
            ariaCurrent={pathname === '/seller/add' ? 'page' : undefined}
            className="hidden md:inline-flex h-10 px-4 rounded-xl bg-brand-green hover:bg-[#086441] dark:hover:bg-[#10B981] text-white dark:text-[#071D15] font-semibold text-sm items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
            <span>Sell</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
